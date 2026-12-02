"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  Download,
  FileText,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Redo2,
  Save,
  Undo2,
  X,
} from "lucide-react";
import { useState, type ChangeEvent, type KeyboardEvent, type PointerEvent } from "react";
import {
  applyCanvasCommand,
  createCanvasHistory,
  createSchoolCanvasDocument,
  exportCanvasDocument,
  type CanvasCommand,
  type CanvasDocument,
  type CanvasElement,
  type CanvasImageElement,
  type SchoolCanvasTemplateInput,
} from "@/lib/graphic-designer/canvas";
import {
  CURATED_SCHOOL_PHOTOS,
  GRAPHIC_DESIGN_CATEGORIES,
  GRAPHIC_DESIGN_STYLES,
  type GraphicDesignCategoryId,
  type GraphicDesignStyleId,
} from "@/lib/graphic-designer/templates";
import type { PersistedAgentMessage } from "@/lib/graphic-designer/agent-memory";
import { GraphicAgentPanel, type AgentPanelApplyResult, type AgentPanelPhoto } from "./GraphicAgentPanel";
import { GraphicCanvasElement } from "./GraphicCanvasElement";
import { GraphicStyleThumbnail } from "./GraphicStyleThumbnail";

type CanvasAsset = { id: string; src: string; alt: string; type?: "image" | "logo" };

type TemplateContext = Omit<SchoolCanvasTemplateInput, "width" | "height" | "templateStyle">;

type StudioDrawerTab = "none" | "templates" | "photos" | "layers" | "brief";

type StudioMeta = {
  title: string;
  schoolName: string;
  deliverableLabel: string;
  status: string;
  brief: string;
  copyText?: string | null;
  communicationTone?: string | null;
  targetParentDemographic?: string | null;
  curriculum?: string | null;
  typography?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  websiteUrl?: string | null;
  location?: string | null;
  facilities?: string | null;
  backHref?: string;
};

type GraphicCanvasProps = {
  projectId: string;
  initialDocument: CanvasDocument;
  initialAgentMessages?: PersistedAgentMessage[];
  assets?: CanvasAsset[];
  templateContext?: TemplateContext;
  onDocumentChange?: (document: CanvasDocument) => void;
  saveAction?: (document: CanvasDocument) => Promise<void>;
  exportAction?: (formData: FormData) => Promise<void>;
  uploadPhotoAction?: (formData: FormData) => Promise<{ id: string; src: string; alt: string }>;
  uploadPhotoEndpoint?: string;
  agentEndpoint?: string;
  studioShell?: boolean;
  studioMeta?: StudioMeta;
  autostartAgent?: boolean;
};

type Drag = { id: string; startX: number; startY: number; lastX: number; lastY: number };

const MAX_UPLOAD_BYTES = 4.5 * 1024 * 1024;
const DIRECT_UPLOAD_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

async function preparePhotoFileForUpload(file: File): Promise<File> {
  const normalizedType = file.type === "image/jpg" ? "image/jpeg" : file.type.toLowerCase();
  if (DIRECT_UPLOAD_TYPES.has(normalizedType) && file.size <= MAX_UPLOAD_BYTES) {
    return file;
  }
  if (
    typeof window === "undefined" ||
    typeof globalThis.URL?.createObjectURL !== "function" ||
    typeof globalThis.document?.createElement !== "function"
  ) {
    return file;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new window.Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Unreadable image"));
      image.src = objectUrl;
    });

    const maxEdge = 1920;
    const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 1080) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 1080) * scale));
    const canvas = globalThis.document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), "image/jpeg", 0.88),
    );
    if (!blob || blob.size === 0 || blob.size >= 5 * 1024 * 1024) {
      return file;
    }
    const baseName = file.name.replace(/\.[^.]+$/, "") || "campus-photo";
    return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new window.Image();
    image.crossOrigin = "anonymous";
    const timer = window.setTimeout(() => {
      reject(new Error("An image took too long to load."));
    }, 3500);
    image.onload = () => {
      window.clearTimeout(timer);
      resolve(image);
    };
    image.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error("An image could not be loaded for export."));
    };
    image.src = src;
  });
}

async function captureCanvasPreviewDataUrl(doc: CanvasDocument): Promise<string | undefined> {
  if (typeof globalThis.document?.createElement !== "function") return undefined;
  let timer: number | undefined;
  try {
    const captureWork = (async (): Promise<string | undefined> => {
      const fullCanvas = globalThis.document.createElement("canvas");
      if (!fullCanvas.getContext("2d")) return undefined;
      await exportCanvasDocument(fullCanvas, doc, loadImage);
      const maxWidth = 720;
      const scale = Math.min(1, maxWidth / Math.max(1, doc.width));
      if (scale >= 1) {
        return fullCanvas.toDataURL("image/jpeg", 0.78);
      }
      const thumbCanvas = globalThis.document.createElement("canvas");
      thumbCanvas.width = Math.max(1, Math.round(doc.width * scale));
      thumbCanvas.height = Math.max(1, Math.round(doc.height * scale));
      const thumbCtx = thumbCanvas.getContext("2d");
      if (!thumbCtx) {
        return fullCanvas.toDataURL("image/jpeg", 0.78);
      }
      thumbCtx.drawImage(fullCanvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
      return thumbCanvas.toDataURL("image/jpeg", 0.78);
    })();
    const timeoutGuard = new Promise<undefined>((resolve) => {
      timer = window.setTimeout(() => resolve(undefined), 2000);
    });
    return await Promise.race([captureWork, timeoutGuard]);
  } catch {
    return undefined;
  } finally {
    if (timer !== undefined) {
      window.clearTimeout(timer);
    }
  }
}

function elementLabel(element: CanvasElement): string {
  if (element.type === "text") return element.text || "Empty text";
  if (element.type === "shape") return `${element.shapeKind.replace("_", " ")} shape`;
  return element.alt;
}

export function GraphicCanvas({
  projectId,
  initialDocument,
  initialAgentMessages,
  assets = [],
  templateContext,
  onDocumentChange,
  saveAction,
  exportAction,
  uploadPhotoAction,
  uploadPhotoEndpoint,
  agentEndpoint,
  studioShell = false,
  studioMeta,
  autostartAgent = false,
}: GraphicCanvasProps) {
  const [history, setHistory] = useState(() => createCanvasHistory(initialDocument));
  const [selectedId, setSelectedId] = useState(initialDocument.elements[0]?.id ?? "");
  const [drag, setDrag] = useState<Drag | null>(null);
  const [message, setMessage] = useState("");
  const [activeCategory, setActiveCategory] = useState<GraphicDesignCategoryId>("all");
  const [activeDrawer, setActiveDrawer] = useState<StudioDrawerTab>("none");
  const [canvasZoom, setCanvasZoom] = useState<number>(100);
  const [customPhotos, setCustomPhotos] = useState<CanvasAsset[]>(() =>
    assets.filter((asset) => asset.type !== "logo" && asset.id.startsWith("ref-")),
  );
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [stylePage, setStylePage] = useState(1);
  const stylesPerPage = 40;
  type DesignPreset = { id: string; name: string; document: CanvasDocument; createdAt: string };
  const [presets, setPresets] = useState<DesignPreset[]>(() => {
    try {
      const saved = localStorage.getItem(`graphic_presets_${projectId}`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [presetNameInput, setPresetNameInput] = useState("");

  const savePreset = () => {
    const name = presetNameInput.trim() || `Preset ${presets.length + 1}`;
    const newPreset: DesignPreset = {
      id: crypto.randomUUID(),
      name,
      document: history.present,
      createdAt: new Date().toLocaleDateString(),
    };
    const updated = [newPreset, ...presets];
    setPresets(updated);
    setPresetNameInput("");
    try {
      localStorage.setItem(`graphic_presets_${projectId}`, JSON.stringify(updated));
    } catch {}
    setMessage(`Saved preset collection "${name}".`);
  };

  const loadPreset = (preset: DesignPreset) => {
    dispatch({ type: "applyDocument", document: preset.document });
    setMessage(`Loaded preset collection "${preset.name}".`);
  };

  const deletePreset = (id: string) => {
    const updated = presets.filter((p) => p.id !== id);
    setPresets(updated);
    try {
      localStorage.setItem(`graphic_presets_${projectId}`, JSON.stringify(updated));
    } catch {}
    setMessage("Deleted preset collection.");
  };

  const dispatch = (command: CanvasCommand) => {
    setHistory((current) => {
      const next = applyCanvasCommand(current, command);
      if (next !== current) {
        onDocumentChange?.(next.present);
      }
      return next;
    });
  };

  const selected = history.present.elements.find(({ id }) => id === selectedId);
  const brandPrimary = templateContext?.primaryColour || "#0d4a3a";
  const brandSecondary = templateContext?.secondaryColour || "#e8a838";
  const paletteSwatches = [brandPrimary, brandSecondary, "#ffffff", "#0f172a", "#f8fafc"];
  const filteredStyles = activeCategory === "all"
    ? GRAPHIC_DESIGN_STYLES
    : GRAPHIC_DESIGN_STYLES.filter((style) => style.category === activeCategory);

  const totalPages = Math.max(1, Math.ceil(filteredStyles.length / stylesPerPage));
  const paginatedStyles = filteredStyles.slice((stylePage - 1) * stylesPerPage, stylePage * stylesPerPage);

  const handleCategoryChange = (cat: GraphicDesignCategoryId) => {
    setActiveCategory(cat);
    setStylePage(1);
  };

  const applyTemplateStyle = (styleId: GraphicDesignStyleId) => {
    if (!templateContext) return;
    const nextDocument = createSchoolCanvasDocument({
      ...templateContext,
      width: history.present.width,
      height: history.present.height,
      templateStyle: styleId,
    });
    dispatch({ type: "applyDocument", document: nextDocument });
    const firstText = nextDocument.elements.find((element) => element.type === "text");
    setSelectedId(firstText?.id ?? nextDocument.elements[0]?.id ?? "");
    const styleName = GRAPHIC_DESIGN_STYLES.find((item) => item.id === styleId)?.name ?? "template";
    setMessage(`Applied ${styleName}. You can customise any layer or undo.`);
  };

  const addText = () => {
    const id = crypto.randomUUID();
    const unit = Math.min(history.present.width, history.present.height);
    dispatch({
      type: "add",
      element: {
        id,
        type: "text",
        text: "Add your message",
        x: Math.round(history.present.width * 0.08),
        y: Math.round(history.present.height * 0.08),
        width: Math.round(history.present.width * 0.55),
        height: Math.round(unit * 0.12),
        color: "#111827",
        fontFamily: templateContext?.typography ?? "Poppins",
        fontSize: Math.round(unit * 0.048),
        fontWeight: 700,
        textAlign: "left",
        lineHeight: 1.2,
        locked: false,
        hidden: false,
      },
    });
    setSelectedId(id);
  };

  const addShape = (shapeKind: "rounded_rect" | "pill" | "circle" | "line") => {
    const id = crypto.randomUUID();
    const unit = Math.min(history.present.width, history.present.height);
    const width = shapeKind === "line"
      ? Math.round(unit * 0.36)
      : shapeKind === "pill"
        ? Math.round(unit * 0.38)
        : Math.round(unit * 0.24);
    const height = shapeKind === "line"
      ? Math.max(4, Math.round(unit * 0.008))
      : shapeKind === "pill"
        ? Math.round(unit * 0.09)
        : Math.round(unit * 0.24);

    dispatch({
      type: "add",
      element: {
        id,
        type: "shape",
        shapeKind,
        x: Math.round(history.present.width * 0.1),
        y: Math.round(history.present.height * 0.1),
        width,
        height,
        fill: brandSecondary,
        radius: shapeKind === "rounded_rect" ? Math.round(unit * 0.03) : undefined,
        opacity: 1,
        locked: false,
        hidden: false,
      },
    });
    setSelectedId(id);
  };

  const addAsset = (asset: CanvasAsset) => {
    const id = crypto.randomUUID();
    dispatch({
      type: "add",
      element: {
        id,
        type: asset.type ?? "image",
        src: asset.src,
        alt: asset.alt,
        x: 40,
        y: 40,
        width: Math.min(480, Math.round(history.present.width * 0.5)),
        height: Math.min(480, Math.round(history.present.height * 0.45)),
        objectFit: asset.type === "logo" ? "contain" : "cover",
        clipShape: asset.type === "logo" ? "none" : "rounded",
        locked: false,
        hidden: false,
      },
    });
    setSelectedId(id);
  };

  const applyPhotoChoice = (src: string, alt: string) => {
    if (selected?.type === "image" && !selected.locked) {
      dispatch({ type: "updateImage", id: selected.id, src, alt });
      setMessage(`Updated photo to ${alt}.`);
      return;
    }
    const existingPhoto = history.present.elements.find((element) => element.type === "image" && !element.locked);
    if (existingPhoto) {
      dispatch({ type: "updateImage", id: existingPhoto.id, src, alt });
      setSelectedId(existingPhoto.id);
      setMessage(`Replaced campus photo with ${alt}.`);
      return;
    }
    addAsset({ id: `photo-${crypto.randomUUID()}`, src, alt, type: "image" });
    setMessage(`Added ${alt} to the canvas.`);
  };

  const uploadPhotoFile = async (file: File): Promise<{ id: string; src: string; alt: string } | null> => {
    if (!uploadPhotoEndpoint && !uploadPhotoAction) return null;
    setUploadError("");
    setUploadingPhoto(true);
    setMessage("Uploading custom photo…");
    try {
      const preparedFile = await preparePhotoFileForUpload(file);
      const formData = new FormData();
      formData.set("file", preparedFile, preparedFile.name || file.name);

      let uploaded: { id: string; src: string; alt: string };
      if (uploadPhotoEndpoint) {
        const response = await fetch(uploadPhotoEndpoint, {
          method: "POST",
          body: formData,
        });
        const payload = (await response.json().catch(() => null)) as
          | { id?: string; src?: string; alt?: string; error?: string }
          | null;
        if (!response.ok || !payload?.id || !payload?.src || !payload?.alt) {
          throw new Error(payload?.error || "The photo could not be uploaded.");
        }
        uploaded = { id: payload.id, src: payload.src, alt: payload.alt };
      } else {
        uploaded = await uploadPhotoAction!(formData);
      }

      setCustomPhotos((current) => [uploaded, ...current.filter((item) => item.src !== uploaded.src)]);
      applyPhotoChoice(uploaded.src, uploaded.alt);
      return uploaded;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "The photo could not be uploaded.";
      setUploadError(errorMessage);
      setMessage(errorMessage);
      return null;
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handlePhotoUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    await uploadPhotoFile(file);
  };

  const handleAgentApplyResult = (result: AgentPanelApplyResult) => {
    dispatch({ type: "applyDocument", document: result.document });
    if (result.generatedAssets.length > 0) {
      setCustomPhotos((current) => {
        const next = [...current];
        for (const asset of result.generatedAssets) {
          const filtered = next.filter((item) => item.src !== asset.src);
          filtered.unshift({ id: asset.id, src: asset.src, alt: asset.alt, type: "image" });
          next.splice(0, next.length, ...filtered);
        }
        return next;
      });
    }
    const stillSelected = result.document.elements.some((el) => el.id === selectedId);
    if (!stillSelected) {
      const fallbackElement =
        result.document.elements.find((el) => el.type === "text" && !el.locked) ??
        result.document.elements[0];
      setSelectedId(fallbackElement?.id ?? "");
    }
    setMessage(
      result.appliedTools.length > 0
        ? `Agent applied: ${result.appliedTools.join(", ")}. You can undo anytime.`
        : result.reply,
    );
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!selected || selected.locked || !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    const distance = event.shiftKey ? 10 : 1;
    dispatch({
      type: "move",
      id: selected.id,
      dx: event.key === "ArrowLeft" ? -distance : event.key === "ArrowRight" ? distance : 0,
      dy: event.key === "ArrowUp" ? -distance : event.key === "ArrowDown" ? distance : 0,
    });
  };

  const startDrag = (event: PointerEvent<HTMLButtonElement>, element: CanvasElement) => {
    setSelectedId(element.id);
    if (element.locked) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({ id: element.id, startX: event.clientX, startY: event.clientY, lastX: event.clientX, lastY: event.clientY });
  };

  const finishDrag = (event: PointerEvent<HTMLButtonElement>) => {
    if (!drag || drag.id !== event.currentTarget.dataset.elementId) return;
    const scale = event.currentTarget.getBoundingClientRect().width / (selected?.width || 1) || 1;
    dispatch({ type: "move", id: drag.id, dx: (drag.lastX - drag.startX) / scale, dy: (drag.lastY - drag.startY) / scale });
    setDrag(null);
  };

  const download = async () => {
    setMessage("Preparing PNG…");
    try {
      await globalThis.document.fonts?.ready;
      const canvas = globalThis.document.createElement("canvas");
      await exportCanvasDocument(canvas, history.present, loadImage);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((result) => result ? resolve(result) : reject(new Error("PNG export failed.")), "image/png"));
      if (exportAction) {
        const formData = new FormData();
        formData.set("file", blob, `anga-design-${projectId}.png`);
        await exportAction(formData);
      }
      const url = URL.createObjectURL(blob);
      const link = globalThis.document.createElement("a");
      link.href = url;
      link.download = `anga-design-${projectId}.png`;
      link.click();
      URL.revokeObjectURL(url);
      setMessage(`${exportAction ? "Saved and exported" : "Exported"} ${history.present.width} × ${history.present.height} PNG.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "PNG export failed.");
    }
  };

  const save = async () => {
    if (!saveAction) return;
    setMessage("Saving composition…");
    try {
      await saveAction(history.present);
      setMessage("Composition saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The composition could not be saved.");
    }
  };

  const canvasBackground = history.present.backgroundGradient
    ? `linear-gradient(${history.present.backgroundGradient.angle ?? 135}deg, ${history.present.backgroundGradient.from}, ${history.present.backgroundGradient.to})`
    : history.present.background;

  const toolbarAssets = assets.filter((asset) => !asset.id.startsWith("ref-"));
  const agentPhotos: AgentPanelPhoto[] = [
    ...customPhotos.map((photo) => ({
      id: photo.id,
      src: photo.src,
      alt: photo.alt,
      source: "uploaded" as const,
    })),
    ...CURATED_SCHOOL_PHOTOS.map((photo) => ({
      id: photo.id,
      src: photo.src,
      alt: photo.label,
      source: "curated" as const,
    })),
  ];
  const selectedPhotoSrc =
    selected?.type === "image"
      ? selected.src
      : customPhotos[0]?.src ??
        history.present.elements.find((element): element is CanvasImageElement => element.type === "image" && !element.hidden)?.src;

  const autostartPrompt =
    autostartAgent && studioMeta && !(initialAgentMessages && initialAgentMessages.length > 0)
      ? `Assess this new campaign brief before generating imagery:\nTitle: ${studioMeta.title}\nFormat: ${studioMeta.deliverableLabel} (${history.present.width}x${history.present.height})\nBrief: ${studioMeta.brief}${studioMeta.copyText ? `\nExact copy: ${studioMeta.copyText}` : ""}\nReview our School DNA and decide if essential poster details (such as dates, fees/amounts, activities, department/role, or photo direction) are missing—ask quick clarifying questions if so, or compose the layout now.`
      : undefined;

  const clearAutostartUrl = () => {
    if (typeof window !== "undefined" && window.location.search.includes("autostart=")) {
      const url = new URL(window.location.href);
      url.searchParams.delete("autostart");
      window.history.replaceState(null, "", url.pathname + url.search);
    }
  };

  const toggleDrawer = (tab: StudioDrawerTab) => {
    setActiveDrawer((current) => (current === tab ? "none" : tab));
  };

  const renderCanvasBoard = (maxWidthPx: number) => (
    <div
      role="application"
      data-testid="graphic-poster-canvas"
      aria-label={`Design canvas, ${history.present.width} by ${history.present.height} pixels`}
      tabIndex={0}
      onKeyDown={onKeyDown}
      style={{
        position: "relative",
        width: "100%",
        maxWidth: maxWidthPx,
        aspectRatio: `${history.present.width} / ${history.present.height}`,
        containerType: "inline-size",
        overflow: "hidden",
        background: canvasBackground,
        border: "1px solid var(--border)",
        borderRadius: 14,
        boxShadow: "0 20px 48px rgba(15, 23, 42, 0.12)",
      }}
    >
      {history.present.elements.map((element) => {
        if (element.hidden) return null;
        const isSelected = selectedId === element.id;
        return (
          <button
            type="button"
            key={element.id}
            data-element-id={element.id}
            aria-label={`${elementLabel(element)}${element.locked ? ", locked" : ""}`}
            aria-pressed={isSelected}
            onPointerDown={(event) => startDrag(event, element)}
            onPointerMove={(event) => setDrag((current) => current?.id === element.id ? { ...current, lastX: event.clientX, lastY: event.clientY } : current)}
            onPointerUp={finishDrag}
            onClick={() => setSelectedId(element.id)}
            style={{
              position: "absolute",
              left: `${(element.x / history.present.width) * 100}%`,
              top: `${(element.y / history.present.height) * 100}%`,
              width: `${(element.width / history.present.width) * 100}%`,
              height: `${(element.height / history.present.height) * 100}%`,
              padding: 0,
              display: "flex",
              flexDirection: "column",
              alignItems: "stretch",
              justifyContent: "flex-start",
              border: isSelected ? "2px solid #2563eb" : 0,
              background: "transparent",
              overflow: element.type === "shape" ? "visible" : "hidden",
              cursor: element.locked ? "default" : "move",
              textAlign: element.type === "text" ? (element.textAlign ?? "left") : "left",
            }}
          >
            <GraphicCanvasElement element={element} documentWidth={history.present.width} />
          </button>
        );
      })}
    </div>
  );

  const renderTemplatesSection = () =>
    templateContext ? (
      <div className="gd-style-section" role="group" aria-label="Creative template styles">
        <div className="gd-style-header">
          <strong>Creative templates</strong>
          <span className="field-help">Tailored to {templateContext.schoolName}’s colours, facilities, and contact bar</span>
        </div>
        <div className="gd-category-tabs" role="tablist" aria-label="Template categories">
          {GRAPHIC_DESIGN_CATEGORIES.map((category) => (
            <button
              key={category.id}
              type="button"
              role="tab"
              aria-selected={activeCategory === category.id}
              className={`gd-category-tab${activeCategory === category.id ? " gd-category-tab-active" : ""}`}
              onClick={() => handleCategoryChange(category.id)}
            >
              {category.label}
            </button>
          ))}
        </div>
        <div className="gd-style-grid">
          {paginatedStyles.map((style) => {
            const active = history.present.templateStyle === style.id;
            return (
              <button
                key={style.id}
                type="button"
                className={`gd-style-card${active ? " gd-style-card-active" : ""}`}
                aria-pressed={active}
                onClick={() => applyTemplateStyle(style.id)}
              >
                <GraphicStyleThumbnail styleId={style.id} primary={brandPrimary} secondary={brandSecondary} templateContext={templateContext} width={history.present.width} height={history.present.height} />
                <span className="gd-style-title">{style.name}</span>
                <span className="gd-style-desc">{style.tagline}</span>
              </button>
            );
          })}
        </div>
        {totalPages > 1 ? (
          <div className="gd-pagination" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, marginTop: 16 }}>
            <button
              type="button"
              className="button button-secondary"
              disabled={stylePage <= 1}
              onClick={() => setStylePage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <span style={{ fontSize: 14, fontWeight: 600, color: "var(--muted)" }}>
              Page {stylePage} of {totalPages}
            </span>
            <button
              type="button"
              className="button button-secondary"
              disabled={stylePage >= totalPages}
              onClick={() => setStylePage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </button>
          </div>
        ) : null}
      </div>
    ) : null;

  const renderPhotosFieldset = () => (
    <fieldset className="form">
      <legend>Campus &amp; student photos</legend>
      <p className="field-help">
        {selected?.type === "image"
          ? "Click any photo below to replace the selected frame."
          : "Click a photo to swap the poster hero photo or add a new layer."}
      </p>
      <div className="gd-photo-grid">
        {customPhotos.map((photo) => (
          <button
            key={photo.id}
            type="button"
            className={`gd-photo-tile${selected?.type === "image" && selected.src === photo.src ? " gd-photo-tile-active" : ""}`}
            aria-label={`Use photo ${photo.alt}`}
            onClick={() => applyPhotoChoice(photo.src, photo.alt)}
          >
            <span className="gd-photo-thumb">
              <Image src={photo.src} alt={photo.alt} fill sizes="100px" unoptimized referrerPolicy="no-referrer" style={{ objectFit: "cover" }} />
            </span>
            <span>{photo.alt}</span>
          </button>
        ))}
        {CURATED_SCHOOL_PHOTOS.map((photo) => (
          <button
            key={photo.id}
            type="button"
            className={`gd-photo-tile${selected?.type === "image" && selected.src === photo.src ? " gd-photo-tile-active" : ""}`}
            aria-label={`Use photo ${photo.label}`}
            onClick={() => applyPhotoChoice(photo.src, photo.label)}
          >
            <span className="gd-photo-thumb">
              <Image src={photo.src} alt={photo.label} fill sizes="100px" unoptimized referrerPolicy="no-referrer" style={{ objectFit: "cover" }} />
            </span>
            <span>{photo.label}</span>
          </button>
        ))}
      </div>
      {uploadPhotoEndpoint || uploadPhotoAction ? (
        <>
          <label className="gd-upload-control">
            <span>{uploadingPhoto ? "Uploading photo…" : "Upload custom school photo"}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
              disabled={uploadingPhoto}
              aria-label="Upload custom school photo"
              onChange={(event) => void handlePhotoUpload(event)}
            />
          </label>
          {uploadError ? (
            <p className="field-help" role="alert" style={{ color: "#b91c1c", fontWeight: 600 }}>
              {uploadError}
            </p>
          ) : null}
        </>
      ) : null}
    </fieldset>
  );

  const renderPresetsAndBackground = () => (
    <>
      <fieldset className="form">
        <legend>Preset Collections (Batch Branding)</legend>
        <p className="field-help">Save groups of current layout configurations and assets to reload across multiple posters.</p>
        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
          <input
            type="text"
            placeholder="Preset collection name..."
            value={presetNameInput}
            onChange={(e) => setPresetNameInput(e.target.value)}
            className="input"
            style={{ flex: 1, padding: "8px 12px", borderRadius: 8, border: "1px solid var(--border)" }}
          />
          <button type="button" className="button" onClick={savePreset}>Save Preset</button>
        </div>
        {presets.length === 0 ? (
          <p className="field-help" style={{ fontStyle: "italic" }}>No saved preset collections yet.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 180, overflowY: "auto" }}>
            {presets.map((preset) => (
              <div key={preset.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 10px", background: "var(--background-subtle, #f1f5f9)", borderRadius: 8, border: "1px solid var(--border)" }}>
                <div>
                  <strong style={{ display: "block", fontSize: 13, color: "var(--foreground)" }}>{preset.name}</strong>
                  <span style={{ fontSize: 11, color: "var(--muted)" }}>{preset.createdAt}</span>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button type="button" className="button button-secondary" style={{ padding: "4px 8px", fontSize: 12 }} onClick={() => loadPreset(preset)}>Load</button>
                  <button type="button" className="button button-secondary" style={{ padding: "4px 8px", fontSize: 12, color: "#dc2626" }} onClick={() => deletePreset(preset.id)}>Delete</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </fieldset>

      <fieldset className="form">
        <legend>Canvas background</legend>
        <div className="gd-swatch-row">
          {paletteSwatches.map((hex) => (
            <button
              key={`bg-${hex}`}
              type="button"
              className="gd-swatch-btn"
              title={`Set background to ${hex}`}
              aria-label={`Set canvas background ${hex}`}
              style={{ background: hex }}
              onClick={() => dispatch({ type: "setBackground", background: hex })}
            />
          ))}
          <input
            type="color"
            aria-label="Custom canvas background colour"
            value={history.present.background}
            onChange={(event) => dispatch({ type: "setBackground", background: event.target.value })}
            className="gd-color-input"
          />
        </div>
      </fieldset>
    </>
  );

  const renderSelectedEditor = () =>
    selected ? (
      <fieldset className="form">
        <legend>Edit selected item</legend>
        {selected.type === "text" ? (
          <>
            <label>
              Text
              <textarea
                rows={2}
                value={selected.text}
                disabled={selected.locked}
                onChange={(event) => dispatch({ type: "updateText", id: selected.id, text: event.target.value })}
              />
            </label>
            <div className="form-grid">
              <label>
                Font size
                <input
                  type="number"
                  min="10"
                  max="400"
                  value={Math.round(selected.fontSize)}
                  disabled={selected.locked}
                  onChange={(event) => dispatch({ type: "updateStyle", id: selected.id, fontSize: Math.max(10, Number(event.target.value) || 12) })}
                />
              </label>
              <div>
                <span className="gd-label-title">Text colour</span>
                <div className="gd-swatch-row">
                  {paletteSwatches.map((hex) => (
                    <button
                      key={`txt-${hex}`}
                      type="button"
                      disabled={selected.locked}
                      className="gd-swatch-btn"
                      aria-label={`Set text colour ${hex}`}
                      style={{ background: hex }}
                      onClick={() => dispatch({ type: "updateStyle", id: selected.id, color: hex })}
                    />
                  ))}
                  <input
                    type="color"
                    aria-label="Custom text colour"
                    value={selected.color}
                    disabled={selected.locked}
                    onChange={(event) => dispatch({ type: "updateStyle", id: selected.id, color: event.target.value })}
                    className="gd-color-input"
                  />
                </div>
              </div>
            </div>
            <div className="action-row">
              <button type="button" className="button button-secondary" disabled={selected.locked} aria-label="Align left" onClick={() => dispatch({ type: "updateStyle", id: selected.id, textAlign: "left" })}>Left</button>
              <button type="button" className="button button-secondary" disabled={selected.locked} aria-label="Align center" onClick={() => dispatch({ type: "updateStyle", id: selected.id, textAlign: "center" })}>Center</button>
              <button type="button" className="button button-secondary" disabled={selected.locked} aria-label="Align right" onClick={() => dispatch({ type: "updateStyle", id: selected.id, textAlign: "right" })}>Right</button>
              <button
                type="button"
                className="button button-secondary"
                disabled={selected.locked}
                aria-label="Toggle bold"
                onClick={() => dispatch({ type: "updateStyle", id: selected.id, fontWeight: (selected.fontWeight ?? 600) >= 700 ? 500 : 800 })}
              >
                Bold
              </button>
              <button
                type="button"
                className="button button-secondary"
                disabled={selected.locked}
                aria-label="Toggle italic"
                onClick={() => dispatch({ type: "updateStyle", id: selected.id, fontStyle: selected.fontStyle === "italic" ? "normal" : "italic" })}
              >
                Italic
              </button>
              <button
                type="button"
                className="button button-secondary"
                disabled={selected.locked}
                aria-label="Toggle text shadow"
                onClick={() => dispatch({ type: "updateStyle", id: selected.id, shadow: !selected.shadow })}
              >
                Shadow
              </button>
            </div>
          </>
        ) : null}

        {selected.type === "shape" ? (
          <div className="form-grid">
            <div>
              <span className="gd-label-title">Shape colour</span>
              <div className="gd-swatch-row">
                {paletteSwatches.map((hex) => (
                  <button
                    key={`fill-${hex}`}
                    type="button"
                    disabled={selected.locked}
                    className="gd-swatch-btn"
                    aria-label={`Set shape colour ${hex}`}
                    style={{ background: hex }}
                    onClick={() => dispatch({ type: "updateStyle", id: selected.id, fill: hex })}
                  />
                ))}
                <input
                  type="color"
                  aria-label="Custom shape colour"
                  value={selected.fill}
                  disabled={selected.locked}
                  onChange={(event) => dispatch({ type: "updateStyle", id: selected.id, fill: event.target.value })}
                  className="gd-color-input"
                />
              </div>
            </div>
            <label>
              Opacity ({Math.round((selected.opacity ?? 1) * 100)}%)
              <input
                type="range"
                min="0.05"
                max="1"
                step="0.05"
                value={selected.opacity ?? 1}
                disabled={selected.locked}
                onChange={(event) => dispatch({ type: "updateStyle", id: selected.id, opacity: Number(event.target.value) })}
              />
            </label>
          </div>
        ) : null}

        {selected.type === "image" || selected.type === "logo" ? (
          <div className="form-grid">
            <label>
              Frame shape
              <select
                value={selected.clipShape ?? "none"}
                disabled={selected.locked}
                onChange={(event) => dispatch({
                  type: "updateImage",
                  id: selected.id,
                  clipShape: event.target.value as "none" | "circle" | "rounded" | "arch" | "wave",
                })}
              >
                <option value="none">Rectangle</option>
                <option value="rounded">Rounded frame</option>
                <option value="circle">Circle badge</option>
                <option value="arch">Archway frame</option>
                <option value="wave">Wave edge</option>
              </select>
            </label>
            <label>
              Image fit
              <select
                value={selected.objectFit ?? "contain"}
                disabled={selected.locked}
                onChange={(event) => dispatch({
                  type: "updateImage",
                  id: selected.id,
                  objectFit: event.target.value as "contain" | "cover",
                })}
              >
                <option value="cover">Fill frame</option>
                <option value="contain">Fit inside</option>
              </select>
            </label>
          </div>
        ) : null}

        <div className="form-grid">
          <label>Width<input type="number" min="1" max={history.present.width} value={Math.round(selected.width)} disabled={selected.locked} onChange={(event) => dispatch({ type: "resize", id: selected.id, width: Number(event.target.value), height: selected.height })} /></label>
          <label>Height<input type="number" min="1" max={history.present.height} value={Math.round(selected.height)} disabled={selected.locked} onChange={(event) => dispatch({ type: "resize", id: selected.id, width: selected.width, height: Number(event.target.value) })} /></label>
        </div>
        <div className="action-row">
          <button type="button" className="button button-secondary" onClick={() => dispatch({ type: "layer", id: selected.id, direction: "front" })}>Bring to front</button>
          <button type="button" className="button button-secondary" onClick={() => dispatch({ type: "layer", id: selected.id, direction: "back" })}>Send to back</button>
          <button type="button" className="button button-secondary" onClick={() => dispatch({ type: "toggleLock", id: selected.id })}>{selected.locked ? "Unlock" : "Lock"}</button>
          <button type="button" className="button button-secondary" onClick={() => dispatch({ type: "toggleHidden", id: selected.id })}>Hide</button>
          <button type="button" className="button button-secondary" disabled={selected.locked} onClick={() => { dispatch({ type: "remove", id: selected.id }); setSelectedId(""); }}>Remove</button>
        </div>
      </fieldset>
    ) : null;

  if (studioShell) {
    const canvasMaxWidth = Math.round((660 * canvasZoom) / 100);
    return (
      <section className="gd-studio-shell" aria-labelledby="graphic-canvas-heading">
        <header className="gd-studio-topbar">
          <div className="gd-studio-title-zone">
            <Link className="gd-studio-back" href={studioMeta?.backHref ?? "/graphic-designer"}>
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Projects</span>
            </Link>
            <div className="gd-studio-title-copy">
              <h1 id="graphic-canvas-heading">{studioMeta?.title ?? "Design studio"}</h1>
              <p className="gd-studio-meta">
                <span>{studioMeta?.schoolName ?? templateContext?.schoolName ?? "School"}</span>
                <span aria-hidden="true">·</span>
                <span>{studioMeta?.deliverableLabel ?? "Poster"}</span>
                <span aria-hidden="true">·</span>
                <span>{history.present.width} × {history.present.height}</span>
              </p>
            </div>
          </div>

          <div className="gd-studio-drawer-tabs" role="toolbar" aria-label="Studio tools">
            <button
              type="button"
              className={`gd-studio-tool-btn${activeDrawer === "templates" ? " gd-studio-tool-btn-active" : ""}`}
              aria-pressed={activeDrawer === "templates"}
              onClick={() => toggleDrawer("templates")}
            >
              <LayoutTemplate size={14} aria-hidden="true" />
              <span>Templates</span>
            </button>
            <button
              type="button"
              className={`gd-studio-tool-btn${activeDrawer === "photos" ? " gd-studio-tool-btn-active" : ""}`}
              aria-pressed={activeDrawer === "photos"}
              onClick={() => toggleDrawer("photos")}
            >
              <ImageIcon size={14} aria-hidden="true" />
              <span>Photos</span>
            </button>
            <button
              type="button"
              className={`gd-studio-tool-btn${activeDrawer === "layers" ? " gd-studio-tool-btn-active" : ""}`}
              aria-pressed={activeDrawer === "layers"}
              onClick={() => toggleDrawer("layers")}
            >
              <Layers size={14} aria-hidden="true" />
              <span>Layers</span>
            </button>
            {studioMeta ? (
              <button
                type="button"
                className={`gd-studio-tool-btn${activeDrawer === "brief" ? " gd-studio-tool-btn-active" : ""}`}
                aria-pressed={activeDrawer === "brief"}
                onClick={() => toggleDrawer("brief")}
              >
                <FileText size={14} aria-hidden="true" />
                <span>Brief &amp; DNA</span>
              </button>
            ) : null}
          </div>

          <div className="gd-studio-actions">
            <button className="gd-studio-tool-btn" type="button" disabled={!history.past.length} onClick={() => dispatch({ type: "undo" })}>
              <Undo2 size={14} aria-hidden="true" />
              <span>Undo</span>
            </button>
            <button className="gd-studio-tool-btn" type="button" disabled={!history.future.length} onClick={() => dispatch({ type: "redo" })}>
              <Redo2 size={14} aria-hidden="true" />
              <span>Redo</span>
            </button>
            {saveAction ? (
              <button className="button button-secondary" type="button" onClick={() => void save()}>
                <Save size={14} aria-hidden="true" />
                <span>Save</span>
              </button>
            ) : null}
            <button className="button" type="button" onClick={() => void download()}>
              <Download size={14} aria-hidden="true" />
              <span>Export PNG</span>
            </button>
          </div>
        </header>

        <div className="gd-studio-stage-wrap">
          <div className="gd-studio-stage">
            <div className="gd-studio-stage-controls">
              <div className="gd-studio-quick-adds" role="toolbar" aria-label="Quick add layers">
                <button className="gd-studio-chip-btn" type="button" onClick={addText}>Add text</button>
                <button className="gd-studio-chip-btn" type="button" onClick={() => addShape("rounded_rect")}>Add card</button>
                <button className="gd-studio-chip-btn" type="button" onClick={() => addShape("circle")}>Add circle</button>
                <button className="gd-studio-chip-btn" type="button" onClick={() => addShape("line")}>Add divider</button>
                {toolbarAssets.map((asset) => (
                  <button className="gd-studio-chip-btn" type="button" key={asset.id} onClick={() => addAsset(asset)}>
                    Add {asset.alt}
                  </button>
                ))}
              </div>
              <div className="gd-studio-zoom" role="group" aria-label="Canvas zoom">
                {[75, 100, 120].map((level) => (
                  <button
                    key={level}
                    type="button"
                    className={`gd-studio-chip-btn${canvasZoom === level ? " gd-studio-tool-btn-active" : ""}`}
                    aria-pressed={canvasZoom === level}
                    onClick={() => setCanvasZoom(level)}
                  >
                    {level}%
                  </button>
                ))}
              </div>
            </div>

            <div className="gd-studio-board-center">
              {renderCanvasBoard(canvasMaxWidth)}
            </div>

            {message ? (
              <p className="gd-studio-status" role="status">{message}</p>
            ) : null}
          </div>

          {activeDrawer !== "none" ? (
            <aside className="gd-studio-drawer" aria-label="Studio inspector drawer">
              <div className="gd-studio-drawer-head">
                <strong>
                  {activeDrawer === "templates"
                    ? "Templates"
                    : activeDrawer === "photos"
                      ? "Photos & uploads"
                      : activeDrawer === "layers"
                        ? "Layers, presets & style"
                        : "Brief & School DNA"}
                </strong>
                <button
                  type="button"
                  className="gd-studio-drawer-close"
                  aria-label="Close drawer"
                  onClick={() => setActiveDrawer("none")}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
              <div className="gd-studio-drawer-body gd-inspector">
                {activeDrawer === "templates" ? renderTemplatesSection() : null}
                {activeDrawer === "photos" ? renderPhotosFieldset() : null}
                {activeDrawer === "layers" ? (
                  <>
                    {renderSelectedEditor()}
                    {renderPresetsAndBackground()}
                  </>
                ) : null}
                {activeDrawer === "brief" && studioMeta ? (
                  <div className="gd-dna-summary">
                    <div>
                      <strong>Campaign brief</strong>
                      <p>{studioMeta.brief}</p>
                    </div>
                    {studioMeta.copyText ? (
                      <div>
                        <strong>Exact copy</strong>
                        <p>{studioMeta.copyText}</p>
                      </div>
                    ) : null}
                    <div>
                      <strong>School voice &amp; DNA</strong>
                      <p>{studioMeta.communicationTone ?? "Warm, trustworthy, inspiring school communication"}</p>
                      {studioMeta.targetParentDemographic ? (
                        <p className="muted">{studioMeta.targetParentDemographic}</p>
                      ) : null}
                      <dl className="detail-grid">
                        <dt>Curriculum</dt>
                        <dd>{studioMeta.curriculum ?? "Not recorded"}</dd>
                        <dt>Typography</dt>
                        <dd>{studioMeta.typography ?? "Poppins"}</dd>
                        <dt>Phone</dt>
                        <dd>{studioMeta.contactPhone ?? "Not recorded"}</dd>
                        <dt>Email</dt>
                        <dd>{studioMeta.contactEmail ?? "Not recorded"}</dd>
                        <dt>Website</dt>
                        <dd>{studioMeta.websiteUrl ?? "Not recorded"}</dd>
                        <dt>Location</dt>
                        <dd>{studioMeta.location ?? "Not recorded"}</dd>
                        {studioMeta.facilities ? (
                          <>
                            <dt>Facilities</dt>
                            <dd>{studioMeta.facilities}</dd>
                          </>
                        ) : null}
                        <dt>Brand palette</dt>
                        <dd>
                          <div className="swatches">
                            {[brandPrimary, brandSecondary].map((colour) => (
                              <span className="swatch" title={colour} key={colour} style={{ background: colour }} />
                            ))}
                          </div>
                        </dd>
                      </dl>
                    </div>
                  </div>
                ) : null}
              </div>
            </aside>
          ) : null}
        </div>

        {agentEndpoint ? (
          <div className="gd-studio-bottom-dock">
            <GraphicAgentPanel
              projectId={projectId}
              initialMessages={initialAgentMessages}
              variant="dock"
              defaultExpanded={true}
              autostartPrompt={autostartPrompt}
              onAutostartConsumed={clearAutostartUrl}
              agentEndpoint={agentEndpoint}
              document={history.present}
              photos={agentPhotos}
              selectedPhotoSrc={selectedPhotoSrc}
              uploadingPhoto={uploadingPhoto}
              canUploadPhoto={Boolean(uploadPhotoEndpoint || uploadPhotoAction)}
              onUploadPhotoFile={uploadPhotoFile}
              onCaptureCanvasPreview={() => captureCanvasPreviewDataUrl(history.present)}
              onApplyAgentResult={handleAgentApplyResult}
            />
          </div>
        ) : null}
      </section>
    );
  }

  return <section className="card" aria-labelledby="graphic-canvas-heading">
    <p className="eyebrow">Composition canvas</p>
    <h2 id="graphic-canvas-heading">Arrange and export</h2>
    <p className="field-help">Pick a creative layout below, click any layer to edit its copy, photo, or colour, drag to position, or use arrow keys (Shift for 10px steps).</p>

    {renderTemplatesSection()}

    <div className="action-row" role="toolbar" aria-label="Canvas actions">
      <button className="button button-secondary" type="button" onClick={addText}>Add text</button>
      <button className="button button-secondary" type="button" onClick={() => addShape("rounded_rect")}>Add card</button>
      <button className="button button-secondary" type="button" onClick={() => addShape("circle")}>Add circle</button>
      <button className="button button-secondary" type="button" onClick={() => addShape("line")}>Add divider</button>
      {toolbarAssets.map((asset) => <button className="button button-secondary" type="button" key={asset.id} onClick={() => addAsset(asset)}>Add {asset.alt}</button>)}
      <button className="button button-secondary" type="button" disabled={!history.past.length} onClick={() => dispatch({ type: "undo" })}>Undo</button>
      <button className="button button-secondary" type="button" disabled={!history.future.length} onClick={() => dispatch({ type: "redo" })}>Redo</button>
      <button className="button" type="button" onClick={() => void download()}>Export PNG</button>
      {saveAction ? <button className="button button-secondary" type="button" onClick={() => void save()}>Save composition</button> : null}
    </div>

    <div className={`gd-workspace${agentEndpoint ? " gd-workspace-with-agent" : ""}`}>
      {renderCanvasBoard(740)}

      <div className="gd-inspector">
        {renderPresetsAndBackground()}
        {renderPhotosFieldset()}
        {renderSelectedEditor()}
      </div>

      {agentEndpoint ? (
        <GraphicAgentPanel
          projectId={projectId}
          initialMessages={initialAgentMessages}
          variant="panel"
          defaultExpanded={true}
          agentEndpoint={agentEndpoint}
          document={history.present}
          photos={agentPhotos}
          selectedPhotoSrc={selectedPhotoSrc}
          uploadingPhoto={uploadingPhoto}
          canUploadPhoto={Boolean(uploadPhotoEndpoint || uploadPhotoAction)}
          onUploadPhotoFile={uploadPhotoFile}
          onCaptureCanvasPreview={() => captureCanvasPreviewDataUrl(history.present)}
          onApplyAgentResult={handleAgentApplyResult}
        />
      ) : null}
    </div>
    {message ? <p role="status">{message}</p> : null}
  </section>;
}

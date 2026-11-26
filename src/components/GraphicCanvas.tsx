"use client";

import Image from "next/image";
import { useState, type KeyboardEvent, type PointerEvent } from "react";
import {
  applyCanvasCommand,
  createCanvasHistory,
  exportCanvasDocument,
  type CanvasCommand,
  type CanvasDocument,
  type CanvasElement,
} from "@/lib/graphic-designer/canvas";

type CanvasAsset = { id: string; src: string; alt: string; type?: "image" | "logo" };

type GraphicCanvasProps = {
  projectId: string;
  initialDocument: CanvasDocument;
  assets?: CanvasAsset[];
  onDocumentChange?: (document: CanvasDocument) => void;
  saveAction?: (document: CanvasDocument) => Promise<void>;
  exportAction?: (formData: FormData) => Promise<void>;
};

type Drag = { id: string; startX: number; startY: number; lastX: number; lastY: number };

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new window.Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("An image could not be loaded for export."));
    image.src = src;
  });
}

export function GraphicCanvas({ projectId, initialDocument, assets = [], onDocumentChange, saveAction, exportAction }: GraphicCanvasProps) {
  const [history, setHistory] = useState(() => createCanvasHistory(initialDocument));
  const [selectedId, setSelectedId] = useState(initialDocument.elements[0]?.id ?? "");
  const [drag, setDrag] = useState<Drag | null>(null);
  const [message, setMessage] = useState("");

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

  const addText = () => {
    const id = crypto.randomUUID();
    dispatch({
      type: "add",
      element: { id, type: "text", text: "Add your message", x: 40, y: 40, width: 500, height: 100, color: "#111827", fontFamily: "Arial", fontSize: 48, locked: false, hidden: false },
    });
    setSelectedId(id);
  };

  const addAsset = (asset: CanvasAsset) => {
    const id = crypto.randomUUID();
    dispatch({
      type: "add",
      element: { id, type: asset.type ?? "image", src: asset.src, alt: asset.alt, x: 40, y: 40, width: 400, height: 400, locked: false, hidden: false },
    });
    setSelectedId(id);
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

  return <section className="card" aria-labelledby="graphic-canvas-heading">
    <p className="eyebrow">Composition canvas</p>
    <h2 id="graphic-canvas-heading">Arrange and export</h2>
    <p className="field-help">Select an item, drag it or use the arrow keys. Hold Shift with an arrow key to move 10 pixels.</p>
    <div className="action-row" role="toolbar" aria-label="Canvas actions">
      <button className="button button-secondary" type="button" onClick={addText}>Add text</button>
      {assets.map((asset) => <button className="button button-secondary" type="button" key={asset.id} onClick={() => addAsset(asset)}>Add {asset.alt}</button>)}
      <button className="button button-secondary" type="button" disabled={!history.past.length} onClick={() => dispatch({ type: "undo" })}>Undo</button>
      <button className="button button-secondary" type="button" disabled={!history.future.length} onClick={() => dispatch({ type: "redo" })}>Redo</button>
      <button className="button" type="button" onClick={() => void download()}>Export PNG</button>
      {saveAction ? <button className="button button-secondary" type="button" onClick={() => void save()}>Save composition</button> : null}
    </div>

    <div
      role="application"
      aria-label={`Design canvas, ${history.present.width} by ${history.present.height} pixels`}
      tabIndex={0}
      onKeyDown={onKeyDown}
      style={{ position: "relative", width: "100%", maxWidth: 720, aspectRatio: `${history.present.width} / ${history.present.height}`, overflow: "hidden", background: history.present.background, border: "1px solid var(--border)", marginBlock: "1rem" }}
    >
      {history.present.elements.map((element) => element.hidden ? null : <button
        type="button"
        key={element.id}
        data-element-id={element.id}
        aria-label={`${element.type === "text" ? element.text : element.alt}${element.locked ? ", locked" : ""}`}
        aria-pressed={selectedId === element.id}
        onPointerDown={(event) => startDrag(event, element)}
        onPointerMove={(event) => setDrag((current) => current?.id === element.id ? { ...current, lastX: event.clientX, lastY: event.clientY } : current)}
        onPointerUp={finishDrag}
        onClick={() => setSelectedId(element.id)}
        style={{ position: "absolute", left: `${element.x / history.present.width * 100}%`, top: `${element.y / history.present.height * 100}%`, width: `${element.width / history.present.width * 100}%`, height: `${element.height / history.present.height * 100}%`, padding: 0, border: selectedId === element.id ? "2px solid #2563eb" : 0, background: "transparent", overflow: "hidden", cursor: element.locked ? "default" : "move" }}
      >
        {element.type === "text"
          ? <span style={{ display: "block", color: element.color, fontFamily: element.fontFamily, fontSize: `${element.fontSize / history.present.width * 100}cqw`, textAlign: "left" }}>{element.text}</span>
          : <Image src={element.src} alt={element.alt} fill sizes="720px" unoptimized style={{ objectFit: "contain" }} />}
      </button>)}
    </div>

    {selected ? <fieldset className="form">
      <legend>Edit selected item</legend>
      {selected.type === "text" ? <label>Text<input value={selected.text} disabled={selected.locked} onChange={(event) => dispatch({ type: "updateText", id: selected.id, text: event.target.value })} /></label> : null}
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
    </fieldset> : null}
    {message ? <p role="status">{message}</p> : null}
  </section>;
}

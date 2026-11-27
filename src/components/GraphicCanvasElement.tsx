import { useId } from "react";
import Image from "next/image";
import { resolveFontStack, type CanvasElement, type CanvasImageElement } from "@/lib/graphic-designer/canvas";

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return `rgba(15, 23, 42, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}



function imageClipStyle(element: CanvasImageElement, docWidth: number, clipId: string): React.CSSProperties {
  if (element.clipShape === "circle") return { clipPath: "circle(closest-side)" };
  if (element.clipShape === "arch") return { clipPath: `url(#${clipId})` };
  if (element.clipShape === "wave") return { clipPath: "polygon(0 0, 100% 0, 100% 88%, 72% 96%, 32% 100%, 0 92%)" };
  if (element.clipShape === "rounded" || element.radius) {
    return { borderRadius: `${((element.radius ?? 24) / docWidth) * 100}cqw` };
  }
  return {};
}

export function GraphicCanvasElement({ element, documentWidth }: { element: CanvasElement; documentWidth: number }) {
  const clipId = useId();
  const archTop = Math.min(element.width / 2, element.height * .45) / element.height;
  const archPath = `M 0 1 L 0 ${archTop} Q 0 0 .5 0 Q 1 0 1 ${archTop} L 1 1 Z`;
  const shapeFill = element.type === "shape" && element.gradientStops && element.gradientStops.length >= 2 ? `url(#${clipId})` : element.type === "shape" ? element.fill : undefined;
  return (element.type === "text" ? (
                <span
                  style={{
                    display: "block",
                    width: "100%",
                    color: element.color,
                    fontFamily: resolveFontStack(element.fontFamily),
                    fontSize: `${(element.fontSize / documentWidth) * 100}cqw`,
                    fontWeight: element.fontWeight ?? 600,
                    fontStyle: element.fontStyle ?? "normal",
                    lineHeight: element.lineHeight ?? 1.2,
                    letterSpacing: element.letterSpacing ? `${(element.letterSpacing / documentWidth) * 100}cqw` : undefined,
                    textTransform: element.textTransform ?? "none",
                    textAlign: element.textAlign ?? "left",
                    textShadow: element.shadow ? `0 ${200 / documentWidth}cqw ${1000 / documentWidth}cqw rgba(8, 12, 24, 0.36)` : undefined,
                    whiteSpace: "pre-wrap",
                    overflowWrap: "break-word",
                  }}
                >
                  {element.text}
                </span>
              ) : element.type === "shape" ? (
                ["wave", "circle", "arch"].includes(element.shapeKind ?? "") ? (
                  <svg
                    viewBox={`0 0 ${element.width} ${element.height}`}
                    preserveAspectRatio="none"
                    aria-hidden="true"
                    style={{
                      display: "block",
                      width: "100%",
                      height: "100%",
                      opacity: element.opacity ?? 1,
                      transform: element.rotation ? `rotate(${element.rotation}deg)` : undefined,
                    }}
                  >
                    {element.gradientStops && element.gradientStops.length >= 2 && (
                      <defs><linearGradient id={clipId}>{element.gradientStops.map((stop, index) => <stop key={index} offset={index / (element.gradientStops!.length - 1)} stopColor={stop} />)}</linearGradient></defs>
                    )}
                    {element.shapeKind === "circle" ? (
                      <circle cx={element.width / 2} cy={element.height / 2} r={Math.min(element.width, element.height) / 2} fill={shapeFill} stroke={element.stroke} strokeWidth={element.strokeWidth} />
                    ) : (
                      <path d={element.shapeKind === "arch"
                        ? `M 0 ${element.height} L 0 ${archTop * element.height} Q 0 0 ${element.width / 2} 0 Q ${element.width} 0 ${element.width} ${archTop * element.height} L ${element.width} ${element.height} Z`
                        : `M 0 0 L ${element.width} 0 C ${element.width * .96} ${element.height * .36}, ${element.width * .68} ${element.height * .56}, ${element.width * .72} ${element.height} L 0 ${element.height} Z`}
                        fill={shapeFill} stroke={element.stroke} strokeWidth={element.strokeWidth} />
                    )}
                  </svg>
                ) : (
                  <span
                    aria-hidden="true"
                    style={{
                      display: "block",
                      width: "100%",
                      height: "100%",
                      background: element.gradientStops && element.gradientStops.length >= 2
                        ? `linear-gradient(90deg, ${element.gradientStops.join(", ")})`
                        : element.fill,
                      opacity: element.opacity ?? 1,
                      transform: element.rotation ? `rotate(${element.rotation}deg)` : undefined,
                      boxShadow: element.shapeKind === "step" ? "0 6px 14px rgba(0, 0, 0, 0.28)" : undefined,
                      border: element.stroke && element.strokeWidth
                        ? `${element.strokeWidth / documentWidth * 100}cqw solid ${element.stroke}`
                        : undefined,
                      borderRadius: element.shapeKind === "circle" || element.shapeKind === "pill"
                        ? "9999px"
                        : element.shapeKind === "arch"
                          ? "50% 50% 0 0 / 45% 45% 0 0"
                          : element.shapeKind === "step"
                            ? 4
                            : element.shapeKind === "rounded_rect"
                              ? `${((element.radius ?? 16) / documentWidth) * 100}cqw`
                              : 0,
                    }}
                  />
                )
              ) : (
                <span
                  style={{
                    position: "relative",
                    display: "block",
                    flex: "1 1 0%",
                    minHeight: 0,
                    width: "100%",
                    height: "100%",
                    overflow: "hidden",
                    opacity: element.opacity ?? 1,
                    ...imageClipStyle(element, documentWidth, clipId),
                  }}
                >
                  {element.clipShape === "arch" && (
                    <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute" }}>
                      <defs><clipPath id={clipId} clipPathUnits="objectBoundingBox"><path d={archPath} /></clipPath></defs>
                    </svg>
                  )}
                  <Image
                    src={element.src}
                    alt={element.alt}
                    fill
                    sizes="720px"
                    unoptimized
                    referrerPolicy="no-referrer"
                    style={{
                      objectFit: element.objectFit ?? "contain",
                    }}
                  />
                  {element.scrim ? (
                    <span
                      aria-hidden="true"
                      style={{
                        position: "absolute",
                        inset: 0,
                        pointerEvents: "none",
                        background: element.scrim.direction === "top"
                          ? `linear-gradient(to bottom, ${hexToRgba(element.scrim.color, element.scrim.opacity ?? 0.72)} 0%, transparent 68%)`
                          : `linear-gradient(to top, ${hexToRgba(element.scrim.color, element.scrim.opacity ?? 0.72)} 0%, transparent 65%)`,
                      }}
                    />
                  ) : null}
                </span>
              ));
}

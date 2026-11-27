"use client";

import { memo, useMemo } from "react";
import { createSchoolCanvasDocument, type SchoolCanvasTemplateInput } from "@/lib/graphic-designer/canvas";
import { GRAPHIC_DESIGN_STYLES, type GraphicDesignStyleId } from "@/lib/graphic-designer/templates";
import { GraphicCanvasElement } from "./GraphicCanvasElement";

const SAMPLE_COPY = {
  admissions: "A bright beginning\nSpace to discover. Confidence to grow.\nJoin our school",
  prospectus: "Room to flourish\nAn inspiring campus. A world of possibility.\nDiscover our campus",
  features: "Their future starts here\nCuriosity, creativity and care in every classroom.\nDiscover the difference",
  events: "Celebrate every possibility\nA day of talent, friendship and discovery.\nJoin the celebration",
  fun_day: "Let curiosity run wild\nBig ideas. New friends. Unforgettable adventures.\nCome and explore",
  hiring: "Inspire the next generation\nBring your passion to a community of educators.\nExplore careers",
  announcements: "Our next chapter\nThe latest from our learning community.\nStay connected",
} as const;

export const GraphicStyleThumbnail = memo(function GraphicStyleThumbnail({ styleId, primary, secondary, templateContext, width = 1080, height = 1350 }: {
  templateContext?: Omit<SchoolCanvasTemplateInput, "width" | "height" | "templateStyle">;
  width?: number;
  height?: number;
  styleId: GraphicDesignStyleId;
  primary: string;
  secondary: string;
}) {
  const document = useMemo(() => {
    const style = GRAPHIC_DESIGN_STYLES.find(({ id }) => id === styleId)!;
    return createSchoolCanvasDocument({
      width,
      height,
      templateStyle: styleId,
      primaryColour: primary,
      secondaryColour: secondary,
      schoolName: "Greenfield Academy",
      title: style.name,
      copyText: SAMPLE_COPY[style.category],
      uniqueSellingPoints: "Inspired learning, Individual attention, Confident futures",
      curriculum: "Learning without limits",
      ageGroups: "Early years to senior school",
      facilities: "Science studios, Creative spaces, Sports grounds",
      location: "Nairobi",
      websiteUrl: "greenfield.example",
      ...templateContext,
    });
  }, [styleId, primary, secondary, templateContext, width, height]);

  return (
    <span
      className="gd-thumb"
      aria-hidden="true"
      data-template-preview={styleId}
      style={{
        display: "block",
        aspectRatio: `${document.width} / ${document.height}`,
        containerType: "inline-size",
        isolation: "isolate",
        background: document.backgroundGradient
          ? `linear-gradient(${document.backgroundGradient.angle ?? 135}deg, ${document.backgroundGradient.from}, ${document.backgroundGradient.to})`
          : document.background,
      }}
    >
      {document.elements.filter((element) => !element.hidden).map((element) => (
        <span key={element.id} data-element-id={element.id} style={{
          position: "absolute",
          left: `${element.x / document.width * 100}%`,
          top: `${element.y / document.height * 100}%`,
          width: `${element.width / document.width * 100}%`,
          height: `${element.height / document.height * 100}%`,
          display: "flex",
          flexDirection: "column",
          alignItems: "stretch",
          overflow: element.type === "shape" ? "visible" : "hidden",
        }}>
          <GraphicCanvasElement element={element} documentWidth={document.width} />
        </span>
      ))}
    </span>
  );
});

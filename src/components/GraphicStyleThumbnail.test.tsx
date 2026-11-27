import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { GRAPHIC_DESIGN_STYLES } from "@/lib/graphic-designer/templates";
import { createSchoolCanvasDocument } from "@/lib/graphic-designer/canvas";
import { GraphicStyleThumbnail } from "./GraphicStyleThumbnail";

afterEach(cleanup);

describe("GraphicStyleThumbnail", () => {
  it.each(GRAPHIC_DESIGN_STYLES)("renders the actual $id composition instead of placeholder blocks", ({ id }) => {
    const { container } = render(<GraphicStyleThumbnail styleId={id} primary="#184d47" secondary="#efb84b" />);
    const document = createSchoolCanvasDocument({ width: 1080, height: 1350, schoolName: "Greenfield Academy", title: "Preview", copyText: "Preview", templateStyle: id });
    const expectedIds = document.elements.filter((element) => !element.hidden).map(({ id }) => id);
    const actualIds = Array.from(container.querySelectorAll("[data-element-id]")).map((element) => element.getAttribute("data-element-id"));
    expect(actualIds).toEqual(expectedIds);
    expect(container.textContent).toContain("Greenfield");
    expect(container.querySelector("[data-template-preview]")).toHaveStyle({ aspectRatio: "1080 / 1350" });
  });

  it("updates school colours when branding changes", () => {
    const { container, rerender } = render(<GraphicStyleThumbnail styleId="bold_admissions" primary="#184d47" secondary="#efb84b" />);
    const before = container.innerHTML;
    rerender(<GraphicStyleThumbnail styleId="bold_admissions" primary="#512da8" secondary="#ffce00" />);
    expect(container.innerHTML).not.toEqual(before);
  });
  it("uses the current school, copy, and format when supplied", () => {
    const { container } = render(<GraphicStyleThumbnail styleId="bold_admissions" primary="#184d47" secondary="#efb84b" width={1200} height={628} templateContext={{ schoolName: "River School", title: "Welcome", copyText: "Discover River School" }} />);
    expect(container.textContent).toContain("River School");
    expect(container.textContent).not.toContain("Greenfield");
    expect(container.querySelector("[data-template-preview]")).toHaveStyle({ aspectRatio: "1200 / 628" });
  });

});

describe("shaped artwork", () => {
  it("keeps non-square circular photo crops circular", () => {
    const { container } = render(<GraphicStyleThumbnail styleId="events_cultural_day" primary="#174990" secondary="#f2c94c" width={1200} height={628} />);
    const image = container.querySelector('[data-element-id^="photo-"] > span');
    expect(image).toHaveStyle({ clipPath: "circle(closest-side)" });
  });
  it("uses the export arch geometry for the student portrait", () => {
    const { container } = render(<GraphicStyleThumbnail styleId="admissions_split_arch" primary="#174990" secondary="#f2c94c" />);
    const clip = container.querySelector('clipPath');
    expect(clip).toHaveAttribute('clipPathUnits', 'objectBoundingBox');
    expect(clip?.querySelector('path')?.getAttribute('d')).toContain('Q 0 0 .5 0');
  });
});

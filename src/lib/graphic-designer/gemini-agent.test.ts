import { describe, expect, it, vi } from "vitest";
import type { SchoolDesignDNA } from "@/lib/domain/graphic-design";
import { createSchoolCanvasDocument, type CanvasDocument } from "./canvas";
import {
  buildPastCampaignMemory,
  mergeDesignPlanWithConversation,
  readAgentConversationFromPlan,
} from "./agent-memory";
import {
  createGeminiDesignPlan,
  GeminiAgentError,
  resolveGeminiApiKey,
  runGraphicDesignerAgentTurn,
  type GeminiModelClient,
} from "./gemini-agent";

const sampleDna: SchoolDesignDNA = {
  schemaVersion: 1,
  schoolId: "00000000-0000-4000-8000-000000000010",
  schoolName: "Anga Academy",
  logoStoragePath: "schools/anga/logo.png",
  visualStyle: {
    primaryColour: "#0d4a3a",
    secondaryColour: "#e8a838",
    typography: "Poppins",
  },
  audience: {
    targetParentDemographic: "Parents seeking holistic STEM & arts education",
    communicationTone: "Warm, confident, and community-rooted",
    contentPreferences: null,
  },
  education: {
    curriculum: "CBC & Cambridge",
    philosophy: null,
    ageGroups: null,
    facilities: null,
    extracurriculars: null,
  },
  claims: {
    description: null,
    uniqueSellingPoints: "Small classes, science labs, robotics club",
    admissionsInformation: "Admissions open for 2027 intake",
    location: "Nairobi, Kenya",
  },
  sourceUpdatedAt: "2026-11-01T10:00:00.000Z",
};

function makeSeedDocument(): CanvasDocument {
  return createSchoolCanvasDocument({
    schoolName: "Anga Academy",
    title: "Open Day 2027",
    copyText: "Applications open for January 2027.",
    primaryColour: "#0d4a3a",
    secondaryColour: "#e8a838",
    typography: "Poppins",
    logoUrl: "/api/schools/00000000-0000-4000-8000-000000000010/logo",
    width: 1080,
    height: 1080,
    templateStyle: "campus_prospectus",
  });
}

describe("gemini-agent", () => {
  it("creates a structured creative design plan via gemini-4-hydrogen", async () => {
    const generateContent = vi.fn().mockResolvedValue({
      text: JSON.stringify({
        title: "Admissions 2027 Editorial Plan",
        recommendedStyle: "kinetic_poster",
        headline: "Discover Tomorrow at Anga",
        subcopy: "Tour our robotics studio and meet faculty on Saturday morning.",
        cta: "Book a Visit",
        imagePrompt: "Bright East African school robotics lab with students collaborating",
        notes: ["Strong contrast headline", "Keep logo clear of hero trim"],
        steps: [
          { id: "brief", label: "Review uploaded campus photo", tool: "vision_review" },
          { id: "compose", label: "Compose Kinetic Poster layout", tool: "compose_poster" },
        ],
      }),
    });

    const client = { models: { generateContent } } as unknown as GeminiModelClient;
    const plan = await createGeminiDesignPlan(
      {
        title: "Open Day 2027",
        deliverable: "instagram_square",
        brief: "Warm open day poster for Nairobi parents",
        copyText: "Applications open",
        schoolDnaSnapshot: sampleDna,
      },
      client,
    );

    expect(generateContent).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "gemini-4-hydrogen",
      }),
    );
    expect(plan.totalCredits).toBe(0);
    expect(plan.creativeDirection?.templateStyle).toBe("kinetic_poster");
    expect(plan.creativeDirection?.headline).toBe("Discover Tomorrow at Anga");
    expect(plan.nodes).toHaveLength(2);
    expect(plan.notes[0]).toContain("Kinetic Poster");
  });

  it("composes around an uploaded photo, preserves school logo, and forwards multimodal attachments", async () => {
    const uploadedSrc = "/api/graphic-designer/photos/00000000-0000-4000-8000-000000000022";
    const generateContent = vi
      .fn()
      .mockResolvedValueOnce({
        candidates: [
          {
            content: {
              role: "model",
              parts: [
                {
                  functionCall: {
                    id: "call-1",
                    name: "compose_poster_from_template",
                    args: {
                      templateStyle: "campus_prospectus",
                      headline: "Science Week 2027",
                      subcopy: "Hands-on labs and robotics demonstrations all week.",
                      cta: "Register Now",
                      photoSrc: uploadedSrc,
                    },
                  },
                },
              ],
            },
          },
        ],
        functionCalls: [
          {
            id: "call-1",
            name: "compose_poster_from_template",
            args: {
              templateStyle: "campus_prospectus",
              headline: "Science Week 2027",
              subcopy: "Hands-on labs and robotics demonstrations all week.",
              cta: "Register Now",
              photoSrc: uploadedSrc,
            },
          },
        ],
      })
      .mockResolvedValueOnce({
        text: "Built a clean Campus Prospectus composition around your uploaded science photo.",
        candidates: [{ content: { role: "model", parts: [{ text: "Done." }] } }],
      });

    const client = { models: { generateContent } } as unknown as GeminiModelClient;
    const generateAndStoreImage = vi.fn();

    const result = await runGraphicDesignerAgentTurn(
      {
        prompt: "Build the poster around my uploaded photo.",
        history: [],
        document: makeSeedDocument(),
        templateContext: {
          schoolName: "Anga Academy",
          title: "Open Day 2027",
          copyText: "Applications open",
          primaryColour: "#0d4a3a",
          secondaryColour: "#e8a838",
          typography: "Poppins",
          logoUrl: "/api/schools/00000000-0000-4000-8000-000000000010/logo",
        },
        availablePhotos: [{ src: uploadedSrc, alt: "Science fair students", source: "uploaded" }],
        visualAttachments: [
          { kind: "canvas_preview", label: "Current canvas preview", mimeType: "image/jpeg", base64: "abc123" },
          { kind: "photo", label: "Science fair students", src: uploadedSrc, mimeType: "image/png", base64: "def456" },
        ],
      },
      { client, generateAndStoreImage },
    );

    expect(generateAndStoreImage).not.toHaveBeenCalled();
    expect(result.appliedTools).toContain("Composed Campus Prospectus");
    expect(result.document.elements.some((el) => el.type === "image" && el.src === uploadedSrc)).toBe(true);
    expect(
      result.document.elements.some(
        (el) => el.type === "logo" && el.src === "/api/schools/00000000-0000-4000-8000-000000000010/logo",
      ),
    ).toBe(true);

    const firstCallArgs = generateContent.mock.calls[0]?.[0] as { contents: Array<{ parts: Array<{ inlineData?: unknown }> }> };
    const inlineParts = firstCallArgs.contents[0].parts.filter((part) => Boolean(part.inlineData));
    expect(inlineParts).toHaveLength(2);
  });

  it("updates canvas elements within bounds, sets background, and protects locked logos from removal", async () => {
    const seed = makeSeedDocument();
    const lockedLogo = seed.elements.find((el) => el.type === "logo")!;
    const firstText = seed.elements.find((el) => el.type === "text" && !el.locked)!;

    const generateContent = vi
      .fn()
      .mockResolvedValueOnce({
        candidates: [
          {
            content: {
              role: "model",
              parts: [
                {
                  functionCall: {
                    id: "call-bg",
                    name: "set_canvas_background",
                    args: { background: "#092a21", gradientFrom: "#092a21", gradientTo: "#176b52", gradientAngle: 145 },
                  },
                },
                {
                  functionCall: {
                    id: "call-edit",
                    name: "update_canvas_elements",
                    args: {
                      updates: [{ id: firstText.id, text: "Enrol Today", x: 9999, y: -40 }],
                      removeIds: [lockedLogo.id],
                    },
                  },
                },
              ],
            },
          },
        ],
        functionCalls: [
          {
            id: "call-bg",
            name: "set_canvas_background",
            args: { background: "#092a21", gradientFrom: "#092a21", gradientTo: "#176b52", gradientAngle: 145 },
          },
          {
            id: "call-edit",
            name: "update_canvas_elements",
            args: {
              updates: [{ id: firstText.id, text: "Enrol Today", x: 9999, y: -40 }],
              removeIds: [lockedLogo.id],
            },
          },
        ],
      })
      .mockResolvedValueOnce({
        text: "Updated the backdrop gradient and headline alignment.",
        candidates: [{ content: { role: "model", parts: [{ text: "Updated." }] } }],
      });

    const result = await runGraphicDesignerAgentTurn(
      {
        prompt: "Deepen the green background and change the headline to Enrol Today.",
        history: [],
        document: seed,
        templateContext: {
          schoolName: "Anga Academy",
          title: "Open Day",
          copyText: "",
          logoUrl: "/api/schools/00000000-0000-4000-8000-000000000010/logo",
        },
      },
      { client: { models: { generateContent } } as unknown as GeminiModelClient, generateAndStoreImage: vi.fn() },
    );

    expect(result.document.background).toBe("#092a21");
    expect(result.document.backgroundGradient).toEqual({ from: "#092a21", to: "#176b52", angle: 145 });
    const updatedText = result.document.elements.find((el) => el.id === firstText.id);
    expect(updatedText).toMatchObject({ text: "Enrol Today", y: 0 });
    expect((updatedText?.x ?? 0) + (updatedText?.width ?? 0)).toBeLessThanOrEqual(result.document.width);
    expect(result.document.elements.some((el) => el.id === lockedLogo.id)).toBe(true);
  });

  it("places generated AI images on canvas and handles free-tier image quota errors gracefully", async () => {
    const generatedUrl = "/api/graphic-designer/photos/00000000-0000-4000-8000-000000000055";
    const generateAndStoreImage = vi.fn().mockResolvedValue({
      id: "ref-00000000-0000-4000-8000-000000000055",
      src: generatedUrl,
      alt: "Robotics studio visual",
      type: "image" as const,
    });

    const generateContent = vi
      .fn()
      .mockResolvedValueOnce({
        candidates: [{ content: { role: "model", parts: [{ functionCall: { id: "c1", name: "generate_custom_image", args: { prompt: "Warm editorial illustration of students building robots", label: "Robotics studio visual", aspectRatio: "4:3", placement: "replace_hero" } } }] } }],
        functionCalls: [
          {
            id: "c1",
            name: "generate_custom_image",
            args: {
              prompt: "Warm editorial illustration of students building robots",
              label: "Robotics studio visual",
              aspectRatio: "4:3",
              placement: "replace_hero",
            },
          },
        ],
      })
      .mockResolvedValueOnce({
        text: "Generated a custom robotics studio illustration and placed it in the hero frame.",
        candidates: [{ content: { role: "model", parts: [{ text: "Done." }] } }],
      });

    const successResult = await runGraphicDesignerAgentTurn(
      {
        prompt: "Generate a custom robotics studio illustration",
        history: [],
        document: makeSeedDocument(),
        templateContext: {
          schoolName: "Anga Academy",
          title: "STEM Day",
          copyText: "",
          logoUrl: "/api/schools/00000000-0000-4000-8000-000000000010/logo",
        },
      },
      { client: { models: { generateContent } } as unknown as GeminiModelClient, generateAndStoreImage },
    );

    expect(generateAndStoreImage).toHaveBeenCalledOnce();
    expect(successResult.generatedAssets).toHaveLength(1);
    expect(successResult.document.elements.some((el) => el.type === "image" && el.src === generatedUrl)).toBe(true);
    expect(successResult.appliedTools).toContain('Generated "Robotics studio visual"');

    // Now simulate free-tier quota error on image model: agent should still finish gracefully.
    const quotaClient = {
      models: {
        generateContent: vi
          .fn()
          .mockResolvedValueOnce({
            candidates: [{ content: { role: "model", parts: [{ functionCall: { id: "c2", name: "generate_custom_image", args: { prompt: "Illustration", label: "Visual", aspectRatio: "4:3", placement: "add_layer" } } }] } }],
            functionCalls: [
              {
                id: "c2",
                name: "generate_custom_image",
                args: { prompt: "Illustration", label: "Visual", aspectRatio: "4:3", placement: "add_layer" },
              },
            ],
          })
          .mockResolvedValueOnce({
            text: "Image generation requires billing on this API key; upload a photo instead and I will compose around it.",
            candidates: [{ content: { role: "model", parts: [{ text: "Fallback note." }] } }],
          }),
      },
    } as unknown as GeminiModelClient;

    const quotaResult = await runGraphicDesignerAgentTurn(
      {
        prompt: "Generate an illustration",
        history: [],
        document: makeSeedDocument(),
      },
      {
        client: quotaClient,
        generateAndStoreImage: vi.fn().mockRejectedValue(new GeminiAgentError("Quota exceeded", 429, "IMAGE_QUOTA_EXCEEDED")),
      },
    );

    expect(quotaResult.generatedAssets).toHaveLength(0);
    expect(quotaResult.reply).toContain("billing");
  });

  it("ignores MY_GEMINI_API_KEY placeholder in process.env when resolving the API key", () => {
    const previous = process.env.GEMINI_API_KEY;
    try {
      process.env.GEMINI_API_KEY = "MY_GEMINI_API_KEY";
      const resolved = resolveGeminiApiKey();
      expect(resolved).not.toBe("MY_GEMINI_API_KEY");
    } finally {
      if (previous === undefined) {
        delete process.env.GEMINI_API_KEY;
      } else {
        process.env.GEMINI_API_KEY = previous;
      }
    }
  });

  it("retries and falls back to gemini-3.1-flash-lite when gemini-4-hydrogen returns transient 503 overload", async () => {
    const overloadError = Object.assign(new Error("This model is currently experiencing high demand."), { status: 503 });
    const generateContent = vi
      .fn()
      .mockRejectedValueOnce(overloadError)
      .mockRejectedValueOnce(overloadError)
      .mockResolvedValueOnce({
        text: JSON.stringify({
          title: "Fallback Plan",
          recommendedStyle: "campus_prospectus",
          headline: "Open Day 2027",
          subcopy: "Visit Anga Academy.",
          cta: "Book Tour",
          notes: ["Balanced composition"],
          steps: [{ id: "step_1", label: "Compose poster", tool: "compose_poster" }],
        }),
      });

    const client = { models: { generateContent } } as unknown as GeminiModelClient;
    const plan = await createGeminiDesignPlan(
      {
        title: "Open Day 2027",
        deliverable: "instagram_square",
        brief: "Warm open day poster",
        copyText: "Applications open",
        schoolDnaSnapshot: sampleDna,
      },
      client,
    );

    expect(generateContent).toHaveBeenCalledTimes(3);
    expect(generateContent.mock.calls[0]?.[0]).toMatchObject({ model: "gemini-4-hydrogen" });
    expect(generateContent.mock.calls[1]?.[0]).toMatchObject({ model: "gemini-4-hydrogen" });
    expect(generateContent.mock.calls[2]?.[0]).toMatchObject({ model: "gemini-3.1-flash-lite" });
    expect(plan.title).toBe("Fallback Plan");
  });

  it("emits step-by-step thought bubbles and pauses with clarifying quick-fill chips without premature image generation", async () => {
    const progressEvents: Array<{ type: string; step?: unknown; label?: string }> = [];
    const generateAndStoreImage = vi.fn();

    const generateContent = vi.fn().mockResolvedValueOnce({
      candidates: [
        {
          content: {
            role: "model",
            parts: [
              {
                functionCall: {
                  id: "thought-1",
                  name: "record_design_thinking",
                  args: {
                    category: "brand",
                    title: "Aligning with Anga voice",
                    detail: "Checking primary #0d4a3a palette, logo placement, and Nairobi parent voice.",
                  },
                },
              },
              {
                functionCall: {
                  id: "thought-2",
                  name: "record_design_thinking",
                  args: {
                    category: "completeness",
                    title: "Auditing trip poster details",
                    detail: "Trip date, fee amount, and student activities are missing from the brief.",
                  },
                },
              },
              {
                functionCall: {
                  id: "clarify-1",
                  name: "request_missing_details",
                  args: {
                    summary: "I can make this school trip poster shine—share the trip date, fee, and photo preference below.",
                    groups: [
                      {
                        id: "trip-date",
                        label: "Trip date",
                        required: true,
                        options: ["Fri 14 Nov 2027", "Sat 22 Nov 2027"],
                      },
                      {
                        id: "trip-fee",
                        label: "Participation fee",
                        required: true,
                        options: ["KES 2,500", "Included in term fees"],
                      },
                    ],
                  },
                },
              },
            ],
          },
        },
      ],
      functionCalls: [
        {
          id: "thought-1",
          name: "record_design_thinking",
          args: {
            category: "brand",
            title: "Aligning with Anga voice",
            detail: "Checking primary #0d4a3a palette, logo placement, and Nairobi parent voice.",
          },
        },
        {
          id: "thought-2",
          name: "record_design_thinking",
          args: {
            category: "completeness",
            title: "Auditing trip poster details",
            detail: "Trip date, fee amount, and student activities are missing from the brief.",
          },
        },
        {
          id: "clarify-1",
          name: "request_missing_details",
          args: {
            summary: "I can make this school trip poster shine—share the trip date, fee, and photo preference below.",
            groups: [
              {
                id: "trip-date",
                label: "Trip date",
                required: true,
                options: ["Fri 14 Nov 2027", "Sat 22 Nov 2027"],
              },
              {
                id: "trip-fee",
                label: "Participation fee",
                required: true,
                options: ["KES 2,500", "Included in term fees"],
              },
            ],
          },
        },
      ],
    });

    const result = await runGraphicDesignerAgentTurn(
      {
        prompt: "Create a Nairobi National Park school trip poster.",
        history: [],
        document: makeSeedDocument(),
        templateContext: {
          schoolName: "Anga Academy",
          title: "National Park Trip",
          copyText: "",
          communicationTone: "Warm, confident, and community-rooted",
          facilities: "Bus fleet and outdoor science kits",
          philosophy: "Hands-on experiential learning",
          logoUrl: "/api/schools/00000000-0000-4000-8000-000000000010/logo",
        },
      },
      {
        client: { models: { generateContent } } as unknown as GeminiModelClient,
        generateAndStoreImage,
        onProgress: (event) => {
          progressEvents.push(event);
        },
      },
    );

    expect(generateAndStoreImage).not.toHaveBeenCalled();
    expect(result.documentChanged).toBe(false);
    expect(result.thoughtSteps).toHaveLength(2);
    expect(result.thoughtSteps[0]).toMatchObject({
      stepNumber: 1,
      category: "brand",
      title: "Aligning with Anga voice",
    });
    expect(result.thoughtSteps[1]).toMatchObject({
      stepNumber: 2,
      category: "completeness",
      title: "Auditing trip poster details",
    });
    expect(result.clarifyingPrompt?.groups).toHaveLength(2);
    expect(result.reply).toContain("trip date");
    expect(progressEvents.map((e) => e.type)).toEqual(["thought", "thought", "clarifying"]);

    const promptPayload = (generateContent.mock.calls[0]?.[0] as { contents: Array<{ parts: Array<{ text?: string }> }> }).contents[0].parts[0].text;
    expect(promptPayload).toContain("Warm, confident, and community-rooted");
    expect(promptPayload).toContain("Hands-on experiential learning");
    expect(promptPayload).toContain("Bus fleet and outdoor science kits");
  });

  it("injects current date and full School DNA contacts, filters past date suggestions, and enforces recorded school contacts", async () => {
    const fixedNow = new Date("2026-12-02T08:30:00.000Z");
    const generateContent = vi.fn().mockResolvedValueOnce({
      candidates: [
        {
          content: {
            role: "model",
            parts: [
              {
                functionCall: {
                  id: "thought-dna",
                  name: "record_design_thinking",
                  args: {
                    category: "completeness",
                    title: "Checking trip dates and school contacts",
                    detail: "Ensuring proposed trip dates are after 2026-12-02 and using verified phone/email.",
                  },
                },
              },
              {
                functionCall: {
                  id: "clarify-dates",
                  name: "request_missing_details",
                  args: {
                    summary: "Let us lock in the trip date and which school contacts to highlight.",
                    groups: [
                      {
                        id: "trip-date",
                        label: "Trip date",
                        required: true,
                        options: ["Fri 14 Nov 2025", "2026-12-02", "Sat 16 Jan 2027"],
                      },
                      {
                        id: "deadline-date",
                        label: "Booking deadline",
                        required: true,
                        options: ["2024-05-10", "Fri 15 Nov 2026"],
                      },
                      {
                        id: "contact-cta",
                        label: "Contact channel to highlight",
                        options: [
                          "Call +254 700 000 000",
                          "Email fake@example.com",
                          "Visit www.hallucinated.ac.ke",
                        ],
                      },
                    ],
                  },
                },
              },
            ],
          },
        },
      ],
      functionCalls: [
        {
          id: "thought-dna",
          name: "record_design_thinking",
          args: {
            category: "completeness",
            title: "Checking trip dates and school contacts",
            detail: "Ensuring proposed trip dates are after 2026-12-02 and using verified phone/email.",
          },
        },
        {
          id: "clarify-dates",
          name: "request_missing_details",
          args: {
            summary: "Let us lock in the trip date and which school contacts to highlight.",
            groups: [
              {
                id: "trip-date",
                label: "Trip date",
                required: true,
                options: ["Fri 14 Nov 2025", "2026-12-02", "Sat 16 Jan 2027"],
              },
              {
                id: "deadline-date",
                label: "Booking deadline",
                required: true,
                options: ["2024-05-10", "Fri 15 Nov 2026"],
              },
              {
                id: "contact-cta",
                label: "Contact channel to highlight",
                options: [
                  "Call +254 700 000 000",
                  "Email fake@example.com",
                  "Visit www.hallucinated.ac.ke",
                ],
              },
            ],
          },
        },
      ],
    });

    const result = await runGraphicDesignerAgentTurn(
      {
        prompt: "Create a Mombasa marine park trip poster.",
        history: [],
        document: makeSeedDocument(),
        templateContext: {
          schoolName: "Anga Academy",
          title: "Mombasa Marine Park Trip",
          copyText: "",
          schoolDescription: "A STEM and arts day school in Karen, Nairobi.",
          contentPreferences: "Feature joyful student collaboration and parent clarity.",
          contactPhone: "+254 712 998 877",
          contactEmail: "admissions@angaacademy.ac.ke",
          websiteUrl: "https://angaacademy.ac.ke",
          location: "Karen, Nairobi",
        },
      },
      {
        client: { models: { generateContent } } as unknown as GeminiModelClient,
        now: fixedNow,
        generateAndStoreImage: vi.fn(),
      },
    );

    const promptPayload = (generateContent.mock.calls[0]?.[0] as { contents: Array<{ parts: Array<{ text?: string }> }> }).contents[0].parts[0].text;
    expect(promptPayload).toContain("2026-12-02");
    expect(promptPayload).toContain("A STEM and arts day school in Karen, Nairobi.");
    expect(promptPayload).toContain("Feature joyful student collaboration and parent clarity.");
    expect(promptPayload).toContain("+254 712 998 877");
    expect(promptPayload).toContain("admissions@angaacademy.ac.ke");
    expect(promptPayload).toContain("https://angaacademy.ac.ke");

    const tripGroup = result.clarifyingPrompt?.groups.find((g) => g.id === "trip-date");
    expect(tripGroup?.options).toEqual(["Sat 16 Jan 2027"]);

    const deadlineGroup = result.clarifyingPrompt?.groups.find((g) => g.id === "deadline-date");
    expect(deadlineGroup?.options.length).toBeGreaterThan(0);
    expect(deadlineGroup?.options.every((opt) => /2026|2027/.test(opt) && !opt.includes("2024") && !opt.includes("15 Nov 2026"))).toBe(true);

    const contactGroup = result.clarifyingPrompt?.groups.find((g) => g.id === "contact-cta");
    expect(contactGroup?.options).toEqual([
      "Call +254 712 998 877",
      "Email admissions@angaacademy.ac.ke",
      "Visit https://angaacademy.ac.ke",
    ]);
  });

  it("extracts and persists past campaign memory within Postgres size bounds and restores conversations cleanly", () => {
    const pastMemory = buildPastCampaignMemory([
      {
        id: "proj-hiring-1",
        title: "Mathematics Teacher Hiring",
        deliverable: "hiring_poster",
        brief: "Recruit a passionate secondary Mathematics educator",
        copy_text: "Apply by 30 Jan 2027 via careers@angaacademy.ac.ke",
        canvas_state: {
          templateStyle: "hiring_we_want_you",
          elements: [
            {
              id: "headline",
              type: "text",
              text: "We Are Hiring: Mathematics Teacher",
              x: 0,
              y: 0,
              width: 400,
              height: 80,
              color: "#ffffff",
              fontFamily: "Poppins",
              fontSize: 40,
              locked: false,
              hidden: false,
            },
            {
              id: "hero",
              type: "image",
              src: "/api/graphic-designer/photos/00000000-0000-4000-8000-000000000088",
              alt: "Faculty photo",
              x: 0,
              y: 0,
              width: 300,
              height: 300,
              locked: false,
              hidden: false,
            },
          ],
        },
        design_plan: {
          agentMemory: ["Hiring department: STEM & Mathematics", "Contract: Full-time"],
          agentConversation: [
            {
              id: "u1",
              role: "user",
              text: "Here are the campaign details to complete the poster:\nInterview perks: Housing allowance included",
            },
          ],
        },
        updated_at: "2026-12-01T10:00:00.000Z",
      },
    ]);

    expect(pastMemory).toHaveLength(1);
    expect(pastMemory[0]).toMatchObject({
      title: "Mathematics Teacher Hiring",
      templateStyle: "hiring_we_want_you",
      canvasHighlights: ["We Are Hiring: Mathematics Teacher"],
      photoSources: ["/api/graphic-designer/photos/00000000-0000-4000-8000-000000000088"],
    });
    expect(pastMemory[0].learnedDetails).toContain("Hiring department: STEM & Mathematics");
    expect(pastMemory[0].learnedDetails).toContain("Interview perks: Housing allowance included");

    const hugeConversation = Array.from({ length: 35 }, (_, idx) => ({
      id: `m-${idx}`,
      role: idx % 2 === 0 ? ("user" as const) : ("assistant" as const),
      text: `Message ${idx} `.repeat(120),
      thoughtSteps: [
        {
          id: `t-${idx}`,
          stepNumber: 1,
          category: "brand" as const,
          title: "Brand alignment check",
          detail: "Detail ".repeat(40),
        },
      ],
    }));

    const mergedPlan = mergeDesignPlanWithConversation(
      { title: "Test plan", totalCredits: 0, nodes: [], notes: ["keep me"] },
      hugeConversation,
      ["Department: Sciences"],
    );

    expect(Buffer.byteLength(JSON.stringify(mergedPlan), "utf8")).toBeLessThanOrEqual(26_000);
    const restored = readAgentConversationFromPlan(mergedPlan);
    expect(restored.length).toBeGreaterThanOrEqual(2);
    expect(restored[restored.length - 1].id).toBe("m-34");
  });

  it("strips thinkingConfig when falling back to gemini-3.1-flash-lite and injects past campaign memory into the prompt", async () => {
    const overloadError = Object.assign(new Error("This model is currently experiencing high demand."), { status: 503 });
    const generateContent = vi
      .fn()
      .mockRejectedValueOnce(overloadError)
      .mockRejectedValueOnce(overloadError)
      .mockResolvedValueOnce({
        text: "Reused the hiring details from Mathematics Teacher Hiring.",
        functionCalls: [],
      });

    const result = await runGraphicDesignerAgentTurn(
      {
        prompt: "Remix our hiring poster for a Chemistry teacher.",
        history: [],
        document: makeSeedDocument(),
        templateContext: {
          schoolName: "Anga Academy",
          title: "Chemistry Teacher Hiring",
          copyText: "",
        },
        pastCampaignMemory: [
          {
            projectId: "proj-hiring-1",
            title: "Mathematics Teacher Hiring",
            deliverable: "hiring poster",
            updatedAt: "2026-12-01T10:00:00.000Z",
            templateStyle: "hiring_we_want_you",
            brief: "Hiring full-time Maths educator",
            canvasHighlights: ["We Are Hiring: Mathematics Teacher", "Apply via careers@angaacademy.ac.ke"],
            learnedDetails: ["Hiring department: STEM", "Requirements: TSC registered, B.Ed"],
            photoSources: [],
          },
        ],
      },
      {
        client: { models: { generateContent } } as unknown as GeminiModelClient,
        generateAndStoreImage: vi.fn(),
      },
    );

    expect(generateContent).toHaveBeenCalledTimes(3);
    expect(generateContent.mock.calls[0]?.[0]).toMatchObject({
      model: "gemini-4-hydrogen",
      config: expect.objectContaining({ thinkingConfig: expect.anything() }),
    });
    const flashLiteCall = generateContent.mock.calls[2]?.[0] as { model: string; config?: Record<string, unknown>; contents: Array<{ parts: Array<{ text?: string }> }> };
    expect(flashLiteCall.model).toBe("gemini-3.1-flash-lite");
    expect(flashLiteCall.config?.thinkingConfig).toBeUndefined();
    expect(flashLiteCall.contents[0].parts[0].text).toContain("Mathematics Teacher Hiring");
    expect(flashLiteCall.contents[0].parts[0].text).toContain("Requirements: TSC registered, B.Ed");
    expect(result.reply).toContain("Reused the hiring details");
  });

  it("maps persistent 503 high-demand overload to SERVICE_UNAVAILABLE instead of generic upstream error", async () => {
    const overloadError = Object.assign(new Error("This model is currently experiencing high demand."), { status: 503 });
    const generateContent = vi.fn().mockRejectedValue(overloadError);

    await expect(
      runGraphicDesignerAgentTurn(
        {
          prompt: "Assess my brief",
          history: [],
          document: makeSeedDocument(),
          templateContext: {
            schoolName: "Anga Academy",
            title: "Open Day",
            copyText: "",
          },
        },
        {
          client: { models: { generateContent } } as unknown as GeminiModelClient,
          generateAndStoreImage: vi.fn(),
        },
      ),
    ).rejects.toMatchObject({
      status: 503,
      code: "SERVICE_UNAVAILABLE",
      message: expect.stringContaining("Retry"),
    });
  });
});



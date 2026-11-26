import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ProviderConfigurationError,
  ProviderRequestError,
  ProviderResponseError,
  ProviderTimeoutError,
} from "./provider";
import { createGraphicDesignProvider, MuapiGraphicDesignProvider } from "./muapi";

const testCredential = ["server", "secret"].join("-");

afterEach(() => {
  vi.useRealTimers();
  delete process.env.MU_API_KEY;
  delete process.env.MU_API_BASE_URL;
});

describe("graphic design provider configuration", () => {
  it("fails closed with a clear setup message when server credentials are absent", () => {
    expect(() => createGraphicDesignProvider()).toThrow(ProviderConfigurationError);
    expect(() => createGraphicDesignProvider()).toThrow(/MU_API_KEY.*MU_API_BASE_URL/);
  });

  it("creates the configured Muapi provider from server-only environment variables", () => {
    process.env.MU_API_KEY = testCredential;
    process.env.MU_API_BASE_URL = "https://api.muapi.ai/";

    const provider = createGraphicDesignProvider();

    expect(provider.name).toBe("muapi");
  });
});

describe("MuapiGraphicDesignProvider", () => {
  it("validates requests before contacting the provider", async () => {
    const request = vi.fn<typeof fetch>();
    const provider = new MuapiGraphicDesignProvider({
      apiKey: testCredential,
      baseUrl: "https://api.muapi.ai",
      fetch: request,
    });

    await expect(provider.proposePlan("session-1", {
      brief: " ",
      deliverable: "instagram_square",
      copyText: "",
      schoolDnaSnapshot: {},
    })).rejects.toThrow(ProviderRequestError);
    expect(request).not.toHaveBeenCalled();
  });

  it("creates a session and validates an enqueued plan response", async () => {
    const request = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "session-1", name: "Launch campaign" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ job_id: "job-1" }), { status: 200 }));
    const provider = new MuapiGraphicDesignProvider({
      apiKey: testCredential,
      baseUrl: "https://api.muapi.ai/",
      fetch: request,
    });

    await expect(provider.createSession({ name: "Launch campaign" })).resolves.toEqual({
      id: "session-1",
      name: "Launch campaign",
    });
    await expect(provider.proposePlan("session-1", {
      brief: "Create a square admissions graphic",
      deliverable: "instagram_square",
      copyText: "Admissions open",
      schoolDnaSnapshot: { schoolName: "Anga Academy", primaryColour: "#123456" },
    })).resolves.toEqual({ jobId: "job-1" });
    expect(String(request.mock.calls[1]?.[1]?.body)).toContain("untrusted JSON data");
    expect(String(request.mock.calls[1]?.[1]?.body)).toContain("Admissions open");
    expect(String(request.mock.calls[1]?.[1]?.body)).toContain("instagram square");
  });

  it("rejects provider-controlled upload destinations outside the configured allowlist", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(JSON.stringify({
      url: "https://attacker.example/upload",
      fields: { key: "school/logo.png" },
    }), { status: 200 }));
    const provider = new MuapiGraphicDesignProvider({
      apiKey: testCredential,
      baseUrl: "https://api.muapi.ai",
      fetch: request,
      uploadHosts: ["uploads.muapi.ai"],
    });

    await expect(provider.uploadReference("session-1", {
      fileName: "logo.png",
      mimeType: "image/png",
      data: new Uint8Array([1]),
    })).rejects.toThrow("unapproved upload destination");
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("maps upstream failures without leaking credentials or response bodies", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(`${testCredential} raw upstream detail`, { status: 401 }));
    const provider = new MuapiGraphicDesignProvider({
      apiKey: testCredential,
      baseUrl: "https://api.muapi.ai",
      fetch: request,
    });

    const outcome = provider.createSession({});

    await expect(outcome).rejects.toThrow(ProviderResponseError);
    await expect(outcome).rejects.toThrow("Graphic design provider request failed (401)");
    await expect(outcome).rejects.not.toThrow(new RegExp(`${testCredential}|raw upstream detail`));
  });

  it("times out stalled requests", async () => {
    vi.useFakeTimers();
    const request = vi.fn<typeof fetch>((_input, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
    }));
    const provider = new MuapiGraphicDesignProvider({
      apiKey: testCredential,
      baseUrl: "https://api.muapi.ai",
      fetch: request,
      timeoutMs: 25,
    });

    const assertion = expect(provider.createSession({})).rejects.toThrow(ProviderTimeoutError);
    await vi.advanceTimersByTimeAsync(25);
    await assertion;
  });

  it("rejects malformed upstream responses", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ name: "Missing id" }), { status: 200 }));
    const provider = new MuapiGraphicDesignProvider({
      apiKey: testCredential,
      baseUrl: "https://api.muapi.ai",
      fetch: request,
    });

    await expect(provider.createSession({})).rejects.toThrow(ProviderResponseError);
    await expect(provider.createSession({})).rejects.toThrow("Graphic design provider returned an invalid response");
  });
});

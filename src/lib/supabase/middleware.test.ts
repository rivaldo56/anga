import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

let mockConfigured = false;
const mockGetUser = vi.fn();
const mockGetSession = vi.fn();
let capturedCookieAdapter: {
  getAll: () => Array<{ name: string; value: string }>;
  setAll: (items: Array<{ name: string; value: string; options?: Record<string, unknown> }>) => void;
} | null = null;

vi.mock("./config", () => ({
  isSupabaseConfigured: () => mockConfigured,
  getSupabaseConfig: () => ({ url: "https://example.supabase.co", publishableKey: "test-key" }),
}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: (
    _url: string,
    _key: string,
    options: {
      cookies: {
        getAll: () => Array<{ name: string; value: string }>;
        setAll: (items: Array<{ name: string; value: string; options?: Record<string, unknown> }>) => void;
      };
    },
  ) => {
    capturedCookieAdapter = options.cookies;
    return {
      auth: {
        getUser: () => mockGetUser(),
        getSession: () => mockGetSession(),
      },
    };
  },
}));

import { __resetRefreshSessionCachesForTests, refreshSession } from "./middleware";

describe("refreshSession", () => {
  beforeEach(() => {
    mockConfigured = false;
    capturedCookieAdapter = null;
    mockGetUser.mockReset();
    mockGetSession.mockReset();
    __resetRefreshSessionCachesForTests();
  });

  it("redirects unauthenticated page navigation to /login", async () => {
    const request = new NextRequest("http://localhost:3000/graphic-designer", {
      method: "GET",
    });

    const response = await refreshSession(request);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3000/login");
  });

  it("allows unauthenticated Next-Action POSTs through so the action returns an RSC redirect", async () => {
    const request = new NextRequest("http://localhost:3000/graphic-designer", {
      method: "POST",
      headers: {
        "next-action": "test-action-id",
      },
    });

    const response = await refreshSession(request);

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it("allows Next-Action POSTs on /login without issuing an HTTP 307 redirect", async () => {
    const request = new NextRequest("http://localhost:3000/login", {
      method: "POST",
      headers: {
        "next-action": "test-action-id",
        cookie: "anga-mock-user=user-1",
      },
    });

    const response = await refreshSession(request);

    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
  });

  it("coalesces concurrent refreshes carrying the same auth cookie to prevent Invalid Refresh Token Already Used races", async () => {
    mockConfigured = true;
    mockGetUser.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 15));
      capturedCookieAdapter?.setAll([
        {
          name: "sb-example-auth-token",
          value: "rotated-session-token",
          options: { path: "/", maxAge: 3600 },
        },
      ]);
      return {
        data: { user: { id: "user-123" } },
        error: null,
      };
    });

    const req1 = new NextRequest("https://app.run.app/graphic-designer/proj-1", {
      method: "GET",
      headers: {
        cookie: "sb-example-auth-token=stale-token-r1",
      },
    });
    const req2 = new NextRequest("https://app.run.app/api/schools/s1/logo", {
      method: "GET",
      headers: {
        cookie: "sb-example-auth-token=stale-token-r1",
      },
    });

    const [res1, res2] = await Promise.all([refreshSession(req1), refreshSession(req2)]);

    expect(mockGetUser).toHaveBeenCalledTimes(1);
    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    expect(res1.cookies.get("sb-example-auth-token")?.value).toBe("rotated-session-token");
    expect(res2.cookies.get("sb-example-auth-token")?.value).toBe("rotated-session-token");
    expect(req2.cookies.get("sb-example-auth-token")?.value).toBe("rotated-session-token");
  });

  it("clears stale auth cookies on the /login redirect when refresh token was already used", async () => {
    mockConfigured = true;
    mockGetUser.mockResolvedValue({
      data: { user: null },
      error: {
        name: "AuthApiError",
        message: "Invalid Refresh Token: Already Used",
        code: "refresh_token_already_used",
        status: 400,
        __isAuthError: true,
      },
    });

    const request = new NextRequest("https://app.run.app/graphic-designer", {
      method: "GET",
      headers: {
        cookie: "sb-example-auth-token.0=dead-chunk-0; sb-example-auth-token.1=dead-chunk-1",
      },
    });

    const response = await refreshSession(request);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://app.run.app/login?error=Your+session+expired.+Please+sign+in+again.",
    );
    expect(response.cookies.get("sb-example-auth-token.0")?.value).toBe("");
    expect(response.cookies.get("sb-example-auth-token.0")?.maxAge).toBe(0);
    expect(response.cookies.get("sb-example-auth-token.1")?.value).toBe("");
    expect(response.cookies.get("sb-example-auth-token.1")?.maxAge).toBe(0);
    expect(request.cookies.get("sb-example-auth-token.0")).toBeUndefined();
    expect(request.cookies.get("sb-example-auth-token.1")).toBeUndefined();
  });
});

import { createServerClient, type CookieOptions } from "@supabase/ssr";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig, isSupabaseConfigured } from "./config";
import { createMockSupabaseClient } from "./mock";

type CookieMutation = {
  name: string;
  value: string;
  options?: CookieOptions;
};

type RefreshOutcome = {
  user: User | null;
  errorMessage: string | null;
  errorCode: string | null;
  errorStatus: number | null;
  deadSession: boolean;
  cookieMutations: CookieMutation[];
};

type CachedOutcome = {
  outcome: RefreshOutcome;
  expiresAt: number;
};

const AUTH_COOKIE_PATTERN = /^sb-.*-auth-token(\.\d+)?$/;
const ROTATION_CACHE_TTL_MS = 4_000;
const DEAD_SESSION_CACHE_TTL_MS = 2_000;
const MAX_CACHE_ENTRIES = 200;

const inFlightRefreshes = new Map<string, Promise<RefreshOutcome>>();
const recentRefreshOutcomes = new Map<string, CachedOutcome>();

export function __resetRefreshSessionCachesForTests() {
  inFlightRefreshes.clear();
  recentRefreshOutcomes.clear();
}

function isDeadRefreshTokenError(error: { message?: string; code?: string; status?: number } | null | undefined): boolean {
  if (!error) return false;
  const code = (error.code ?? "").toLowerCase();
  if (
    code === "refresh_token_already_used" ||
    code === "refresh_token_not_found" ||
    code === "session_not_found" ||
    code === "session_expired"
  ) {
    return true;
  }
  const msg = (error.message ?? "").toLowerCase();
  return (
    msg.includes("invalid refresh token") ||
    msg.includes("already used") ||
    msg.includes("refresh token not found") ||
    msg.includes("session from session_id claim in jwt does not exist")
  );
}

function pruneRecentCache(now: number) {
  for (const [key, entry] of recentRefreshOutcomes.entries()) {
    if (entry.expiresAt <= now) {
      recentRefreshOutcomes.delete(key);
    }
  }
  while (recentRefreshOutcomes.size > MAX_CACHE_ENTRIES) {
    const oldestKey = recentRefreshOutcomes.keys().next().value;
    if (!oldestKey) break;
    recentRefreshOutcomes.delete(oldestKey);
  }
}

function getAuthCookieFingerprint(request: NextRequest, url: string): string | null {
  const authCookies = request.cookies
    .getAll()
    .filter((cookie) => AUTH_COOKIE_PATTERN.test(cookie.name) && cookie.value.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
  if (authCookies.length === 0) return null;
  return `${url}::${authCookies.map((c) => `${c.name}=${c.value}`).join("&")}`;
}

function applyCookieMutations(
  request: NextRequest,
  mutations: CookieMutation[],
  isHttps: boolean,
): NextResponse {
  for (const { name, value, options } of mutations) {
    if (!value || options?.maxAge === 0) {
      request.cookies.delete(name);
    } else {
      request.cookies.set(name, value);
    }
  }

  const response = NextResponse.next({ request });
  for (const { name, value, options } of mutations) {
    const isDelete = !value || options?.maxAge === 0;
    response.cookies.set(name, value, {
      ...options,
      ...(isDelete ? { path: options?.path ?? "/", maxAge: 0 } : {}),
      ...(isHttps ? { sameSite: "none" as const, secure: true, partitioned: true } : {}),
    });
  }
  return response;
}

function redirectWithCookies(targetUrl: URL, sourceResponse: NextResponse): NextResponse {
  const redirectResponse = NextResponse.redirect(targetUrl);
  for (const cookie of sourceResponse.cookies.getAll()) {
    redirectResponse.cookies.set(cookie);
  }
  return redirectResponse;
}

export async function refreshSession(request: NextRequest) {
  const proto = request.headers.get("x-forwarded-proto") ?? "";
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "";
  const isHttps = proto.includes("https") || request.nextUrl.protocol === "https:" || host.endsWith(".run.app");
  const pathname = request.nextUrl.pathname;
  const isPublic = pathname.startsWith("/login") || pathname.startsWith("/auth");
  const isServerAction = request.headers.has("next-action");

  let response = NextResponse.next({ request });
  let user: User | null = null;
  let deadSession = false;

  if (!isSupabaseConfigured()) {
    const supabase = createMockSupabaseClient({
      get: (name) => request.cookies.get(name)?.value,
      set: (name, value, options) => {
        if (!value) {
          request.cookies.delete(name);
        } else {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        response.cookies.set(name, value, {
          ...options,
          ...(isHttps ? { sameSite: "none" as const, secure: true, partitioned: true } : {}),
        });
      },
      remove: (name) => {
        request.cookies.delete(name);
        response = NextResponse.next({ request });
        response.cookies.delete(name);
      },
    }) as unknown as SupabaseClient;

    const { data, error } = await supabase.auth.getUser();
    user = data.user;
    if (!user && error && error.status === 0) {
      const { data: sessionData } = await supabase.auth.getSession();
      user = sessionData.session?.user ?? null;
    }
  } else {
    const { url, publishableKey } = getSupabaseConfig();
    const canCoalesce = !pathname.startsWith("/login") && !pathname.startsWith("/auth");
    const cookieKey = canCoalesce ? getAuthCookieFingerprint(request, url) : null;

    const executeRefresh = async (): Promise<RefreshOutcome> => {
      const capturedMutations = new Map<string, CookieMutation>();
      const supabase = createServerClient(url, publishableKey, {
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll: (items) => {
            for (const item of items) {
              capturedMutations.set(item.name, item);
            }
          },
        },
      });

      const { data, error } = await supabase.auth.getUser();
      let resolvedUser = data.user;
      if (!resolvedUser && error && error.status === 0) {
        const { data: sessionData } = await supabase.auth.getSession();
        resolvedUser = sessionData.session?.user ?? null;
      }

      const dead = !resolvedUser && isDeadRefreshTokenError(error);
      if (dead) {
        // Ensure all Supabase auth token cookies (including chunks) are cleared
        // so the browser and downstream Server Components never replay a dead refresh token.
        for (const cookie of request.cookies.getAll()) {
          if (AUTH_COOKIE_PATTERN.test(cookie.name) && !capturedMutations.has(cookie.name)) {
            capturedMutations.set(cookie.name, {
              name: cookie.name,
              value: "",
              options: { path: "/", maxAge: 0 },
            });
          }
        }
      }

      return {
        user: resolvedUser,
        errorMessage: error?.message ?? null,
        errorCode: error?.code ?? null,
        errorStatus: error?.status ?? null,
        deadSession: dead,
        cookieMutations: Array.from(capturedMutations.values()),
      };
    };

    let outcome: RefreshOutcome;
    const now = Date.now();
    pruneRecentCache(now);

    const cached = cookieKey ? recentRefreshOutcomes.get(cookieKey) : undefined;
    if (cached && cached.expiresAt > now) {
      outcome = cached.outcome;
    } else if (cookieKey) {
      let pending = inFlightRefreshes.get(cookieKey);
      if (!pending) {
        pending = executeRefresh()
          .then((result) => {
            if (result.user && result.cookieMutations.length > 0) {
              recentRefreshOutcomes.set(cookieKey, {
                outcome: result,
                expiresAt: Date.now() + ROTATION_CACHE_TTL_MS,
              });
            } else if (result.deadSession) {
              recentRefreshOutcomes.set(cookieKey, {
                outcome: result,
                expiresAt: Date.now() + DEAD_SESSION_CACHE_TTL_MS,
              });
            }
            return result;
          })
          .finally(() => {
            inFlightRefreshes.delete(cookieKey);
          });
        inFlightRefreshes.set(cookieKey, pending);
      }
      outcome = await pending;
    } else {
      outcome = await executeRefresh();
    }

    user = outcome.user;
    deadSession = outcome.deadSession;
    if (outcome.cookieMutations.length > 0) {
      response = applyCookieMutations(request, outcome.cookieMutations, isHttps);
    }
  }

  if (!user && !isPublic && !isServerAction) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = deadSession
      ? "?error=Your+session+expired.+Please+sign+in+again."
      : "";
    return redirectWithCookies(loginUrl, response);
  }
  if (user && pathname === "/login" && !isServerAction) {
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = "/";
    homeUrl.search = "";
    return redirectWithCookies(homeUrl, response);
  }
  return response;
}

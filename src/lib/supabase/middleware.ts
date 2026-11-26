import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig, isSupabaseConfigured } from "./config";
import { createMockSupabaseClient } from "./mock";

export async function refreshSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const proto = request.headers.get("x-forwarded-proto") ?? "";
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "";
  const isHttps = proto.includes("https") || request.nextUrl.protocol === "https:" || host.endsWith(".run.app");

  const supabase: SupabaseClient = isSupabaseConfigured()
    ? (() => {
        const { url, publishableKey } = getSupabaseConfig();
        return createServerClient(url, publishableKey, {
          cookies: {
            getAll: () => request.cookies.getAll(),
            setAll: (items) => {
              items.forEach(({ name, value }) => request.cookies.set(name, value));
              response = NextResponse.next({ request });
              items.forEach(({ name, value, options }) =>
                response.cookies.set(name, value, {
                  ...options,
                  ...(isHttps ? { sameSite: "none" as const, secure: true, partitioned: true } : {}),
                }),
              );
            },
          },
        });
      })()
    : (createMockSupabaseClient({
        get: (name) => request.cookies.get(name)?.value,
        set: (name, value, options) => {
          request.cookies.set(name, value);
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
      }) as unknown as SupabaseClient);

  const { data, error } = await supabase.auth.getUser();
  let user = data.user;
  if (!user && error && error.status === 0) {
    const { data: sessionData } = await supabase.auth.getSession();
    user = sessionData.session?.user ?? null;
  }

  const pathname = request.nextUrl.pathname;
  const isPublic = pathname.startsWith("/login") || pathname.startsWith("/auth");
  if (!user && !isPublic) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    return NextResponse.redirect(loginUrl);
  }
  if (user && pathname === "/login") {
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = "/";
    homeUrl.search = "";
    return NextResponse.redirect(homeUrl);
  }
  return response;
}

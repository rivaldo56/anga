import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig, isSupabaseConfigured } from "./config";
import { createMockSupabaseClient } from "./mock";

export async function refreshSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase: SupabaseClient = isSupabaseConfigured()
    ? (() => {
        const { url, publishableKey } = getSupabaseConfig();
        return createServerClient(url, publishableKey, {
          cookies: {
            getAll: () => request.cookies.getAll(),
            setAll: (items) => {
              items.forEach(({ name, value }) => request.cookies.set(name, value));
              response = NextResponse.next({ request });
              items.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
            },
          },
        });
      })()
    : (createMockSupabaseClient({
        get: (name) => request.cookies.get(name)?.value,
        set: (name, value, options) => {
          request.cookies.set(name, value);
          response = NextResponse.next({ request });
          response.cookies.set(name, value, options);
        },
        remove: (name) => {
          request.cookies.delete(name);
          response = NextResponse.next({ request });
          response.cookies.delete(name);
        },
      }) as unknown as SupabaseClient);

  const { data } = await supabase.auth.getUser();
  const isPublic = request.nextUrl.pathname.startsWith("/login") || request.nextUrl.pathname.startsWith("/auth");
  if (!data.user && !isPublic) return NextResponse.redirect(new URL("/login", request.url));
  if (data.user && request.nextUrl.pathname === "/login") return NextResponse.redirect(new URL("/", request.url));
  return response;
}

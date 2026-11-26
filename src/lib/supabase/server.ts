import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import { getSupabaseConfig, isSupabaseConfigured } from "./config";
import { createMockSupabaseClient } from "./mock";

export async function createSupabaseServerClient(): Promise<SupabaseClient> {
  const cookieStore = await cookies();
  const headerStore = await headers();
  const proto = headerStore.get("x-forwarded-proto") ?? "";
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host") ?? "";
  const isHttps = proto.includes("https") || host.endsWith(".run.app");

  if (!isSupabaseConfigured()) {
    return createMockSupabaseClient({
      get: (name) => cookieStore.get(name)?.value,
      set: (name, value, options) => {
        try {
          cookieStore.set(name, value, {
            ...options,
            ...(isHttps ? { sameSite: "none" as const, secure: true, partitioned: true } : {}),
          });
        } catch { /* Server Components cannot set cookies. */ }
      },
      remove: (name) => {
        try { cookieStore.delete(name); } catch { /* Server Components cannot delete cookies. */ }
      },
    }) as unknown as SupabaseClient;
  }
  const { url, publishableKey } = getSupabaseConfig();
  return createServerClient(url, publishableKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (items) => {
        try {
          items.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, {
              ...options,
              ...(isHttps ? { sameSite: "none" as const, secure: true, partitioned: true } : {}),
            }),
          );
        } catch { /* Server Components cannot set cookies. */ }
      },
    },
  });
}

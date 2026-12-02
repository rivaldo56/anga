import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseConfig, isSupabaseConfigured } from "./config";

export function createSupabaseBrowserClient() {
  const isHttps = typeof window !== "undefined" && window.location.protocol === "https:";
  const cookieOptions = isHttps
    ? { sameSite: "none" as const, secure: true, partitioned: true }
    : undefined;

  if (!isSupabaseConfigured()) {
    return createBrowserClient("http://localhost:3000", "mock-anon-key", {
      cookieOptions,
    });
  }
  const { url, publishableKey } = getSupabaseConfig();
  return createBrowserClient(url, publishableKey, {
    cookieOptions,
  });
}

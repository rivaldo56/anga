import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isPlaceholderEnvValue, isSupabaseConfigured } from "./config";
import { createMockSupabaseClient } from "./mock";

export function createSupabaseAdminClient(): SupabaseClient {
  if (!isSupabaseConfigured()) {
    return createMockSupabaseClient({
      get: () => undefined,
      set: () => {},
      remove: () => {},
    }) as unknown as SupabaseClient;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (isPlaceholderEnvValue(url) || isPlaceholderEnvValue(serviceRoleKey)) {
    throw new Error("Server-side Supabase administration is not configured");
  }
  return createClient(url as string, serviceRoleKey as string, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

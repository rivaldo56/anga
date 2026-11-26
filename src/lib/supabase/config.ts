const PLACEHOLDER_VALUES = new Set([
  "https://your-project.supabase.co",
  "your-publishable-key",
  "server-only-service-role-key",
]);

export function isPlaceholderEnvValue(value: string | undefined): boolean {
  return !value || PLACEHOLDER_VALUES.has(value.trim());
}

export function isSupabaseConfigured(): boolean {
  return !isPlaceholderEnvValue(process.env.NEXT_PUBLIC_SUPABASE_URL)
    && !isPlaceholderEnvValue(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}

export function isSupabaseAdminConfigured(): boolean {
  if (!isSupabaseConfigured()) return true;
  return !isPlaceholderEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (isPlaceholderEnvValue(url) || isPlaceholderEnvValue(publishableKey)) {
    throw new Error("Supabase is not configured. Copy .env.example to .env.local and add project credentials.");
  }
  return { url: url as string, publishableKey: publishableKey as string };
}

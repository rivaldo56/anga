import type { NextConfig } from "next";
import fs from "node:fs";
import path from "node:path";

const PLACEHOLDERS = new Set([
  "https://your-project.supabase.co",
  "your-publishable-key",
  "server-only-service-role-key",
  "MY_GEMINI_API_KEY",
  "YOUR_GEMINI_API_KEY",
]);

for (const key of [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "GEMINI_API_KEY",
]) {
  if (process.env[key] && PLACEHOLDERS.has(process.env[key] as string)) {
    delete process.env[key];
  }
}

const envLocalPath = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envLocalPath)) {
  for (const line of fs.readFileSync(envLocalPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (val && !process.env[key]) {
      process.env[key] = val;
    }
  }
}

const nextConfig: NextConfig = {
  output: "standalone",
  allowedDevOrigins: ["*.us-east1.run.app"],
  env: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
  },
  experimental: {
    typedEnv: true,
    serverActions: {
      bodySizeLimit: "6mb",
      allowedOrigins: ["*.us-east1.run.app", "*.run.app", "localhost:3000"],
    },
  },
  async headers() {
    return [{ source: "/(.*)", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https:; connect-src 'self' https://*.supabase.co; base-uri 'self'; form-action 'self'" },
    ] }];
  },
};

export default nextConfig;

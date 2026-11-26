"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

async function resolveOrigin() {
  const headerStore = await headers();
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host");
  const proto = headerStore.get("x-forwarded-proto") ?? (host?.endsWith(".run.app") ? "https" : "http");
  if (host) return `${proto.split(",")[0].trim()}://${host}`;
  return process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
}

export async function signIn(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    console.error("Authentication failed", { name: error.name, message: error.message, code: error.code, status: error.status });
    const message = error.status === 0
      ? `Unable to reach authentication service (${error.message || "network error"})`
      : error.code === "email_not_confirmed"
        ? "Please confirm your email address before signing in"
        : "Email or password is incorrect";
    redirect(`/login?error=${encodeURIComponent(message)}`);
  }
  redirect("/");
}

export async function signUp(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const fullName = String(formData.get("fullName") ?? "");
  const { error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName } } });
  if (error) {
    console.error("Account registration failed", { code: error.code, status: error.status });
    redirect("/login?error=Account+creation+could+not+be+completed");
  }
  redirect("/login?message=Check your email to confirm your account");
}

export async function requestPasswordReset(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  const email = String(formData.get("email") ?? "").trim();
  if (!email) {
    redirect("/login?error=Enter+your+email+address+to+reset+your+password");
  }
  const origin = await resolveOrigin();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });
  if (error) {
    console.error("Password reset request failed", { code: error.code, status: error.status });
    redirect("/login?error=Could+not+send+password+reset+email");
  }
  redirect("/login?message=If+an+account+exists+for+that+email%2C+a+password+reset+link+has+been+sent");
}

export async function updatePassword(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    redirect("/login?error=Open+the+reset+link+from+your+email+first");
  }
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  if (password.length < 8) {
    redirect("/reset-password?error=Password+must+be+at+least+8+characters");
  }
  if (password !== confirmPassword) {
    redirect("/reset-password?error=Passwords+do+not+match");
  }
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    console.error("Password update failed", { code: error.code, status: error.status });
    redirect("/reset-password?error=Could+not+update+password");
  }
  redirect("/");
}

export async function signOut() { const supabase = await createSupabaseServerClient(); await supabase.auth.signOut(); redirect("/login"); }

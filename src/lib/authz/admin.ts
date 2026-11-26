import type { SupabaseClient } from "@supabase/supabase-js";
import { canUpdateSchool, type SchoolRole } from "./schools";

export interface AdminAccess {
  isAdmin: boolean;
  isGlobalOperator: boolean;
  adminSchoolIds: string[];
}

export function evaluateAdminAccess(
  globalRole: string | null | undefined,
  memberships: Array<{ school_id: string; role: string }>,
): AdminAccess {
  const isGlobalOperator = globalRole === "operator" || globalRole === "school_admin";
  const adminSchoolIds = memberships
    .filter((member) => canUpdateSchool(member.role as SchoolRole))
    .map((member) => member.school_id);
  return {
    isAdmin: isGlobalOperator || adminSchoolIds.length > 0,
    isGlobalOperator,
    adminSchoolIds,
  };
}

export async function getAdminAccess(supabase: SupabaseClient, userId: string): Promise<AdminAccess> {
  const [{ data: profile }, { data: memberships }] = await Promise.all([
    supabase.from("profiles").select("global_role").eq("id", userId).maybeSingle(),
    supabase.from("school_members").select("school_id,role").eq("user_id", userId),
  ]);
  return evaluateAdminAccess(
    (profile as { global_role?: string } | null)?.global_role,
    (memberships as Array<{ school_id: string; role: string }> | null) ?? [],
  );
}

export type SchoolRole = "operator" | "school_admin" | "viewer";

export function canCreateSchool(globalRole: string | null): boolean {
  return globalRole === "operator";
}

export function canViewSchool(role: SchoolRole | null): boolean {
  return role !== null;
}

export function canUpdateSchool(role: SchoolRole | null): boolean {
  return role === "operator" || role === "school_admin";
}

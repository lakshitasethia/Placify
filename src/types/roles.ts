export const ROLES = [
  "univ_admin",
  "college_admin",
  "dept_coord",
  "officer",
  "student",
  "recruiter",
] as const;

export type Role = (typeof ROLES)[number];

/** Roles that use the /officer workspace. dept_coord = Department HOD: sees and decides only their own department's students (RLS). */
export const STAFF_ROLES: readonly string[] = ["officer", "college_admin", "dept_coord"];

export const isRole = (v: unknown): v is Role =>
  typeof v === "string" && (ROLES as readonly string[]).includes(v);

/** College-wide placement work: approvals, drives, companies, recruiter access. HODs decide only about their own department's students. */
export const canDecide = (role: string) => role === "officer" || role === "college_admin";

/** Whose logins each role creates, re-invites and switches off. */
export const MANAGES: Partial<Record<Role, readonly Role[]>> = {
  univ_admin: ["college_admin"],
  college_admin: ["officer", "dept_coord"],
  officer: ["dept_coord"],
};

export const ROLE_LABEL: Record<Role, string> = {
  univ_admin: "University admin",
  college_admin: "College admin",
  officer: "T&P officer",
  dept_coord: "Department HOD",
  student: "Student",
  recruiter: "Recruiter",
};
export const roleLabel = (role: string) => (isRole(role) ? ROLE_LABEL[role] : role);

/** Where each role lands after signing in. */
export const homeOf = (role: string) =>
  role === "student" ? "/student" : role === "recruiter" ? "/recruiter" : role === "univ_admin" ? "/university" : "/officer";

/** Branch codes accepted on student profiles (and in eligibility rules). */
export const BRANCHES = ["CSE", "IT", "DS", "AIML", "EXTC", "EEE", "MECH", "CIVIL", "CHEM"] as const;
export type Branch = (typeof BRANCHES)[number];

// The logins a role manages (MANAGES in src/types/roles.ts): the T&P officer's HODs, a college admin's officers and HODs,
// the university's college admins. profiles has no client write policy, so everything here goes through the service role
// after memberFor() has checked the caller's scope.
import { AppError, type AuthContext } from "@/lib/api";
import { linkMail, sendMail } from "@/lib/mail";
import { createAdminClient } from "@/lib/supabase/admin";
import { MANAGES, ROLE_LABEL, STAFF_ROLES, type Role } from "@/types/roles";

export type MemberStatus = "active" | "invited" | "off";
export type Member = { id: string; full_name: string | null; email: string | null; role: Role; dept: string | null; college: string | null; status: MemberStatus; manageable: boolean };
type Row = { id: string; full_name: string | null; email: string | null; role: Role; dept: string | null; college_id: string };

/** The colleges the caller's team belongs to: their own, or every college of their university. */
async function scope(ctx: AuthContext) {
  const q = createAdminClient().from("colleges").select("id, name").order("name");
  const { data, error } = ctx.role === "univ_admin" ? await q.eq("university_id", ctx.universityId!) : await q.eq("id", ctx.collegeId!);
  if (error) throw new AppError(500, "Could not load colleges", error.message);
  return new Map(data.map((c) => [c.id as string, c.name as string]));
}

async function statusOf(id: string): Promise<MemberStatus> {
  const { data, error } = await createAdminClient().auth.admin.getUserById(id);
  if (error || !data.user) throw new AppError(502, "Could not check an account", error?.message);
  const until = (data.user as { banned_until?: string }).banned_until;
  if (until && Date.parse(until) > Date.now()) return "off";
  return data.user.last_sign_in_at ? "active" : "invited";
}

export async function listTeam(ctx: AuthContext) {
  const colleges = await scope(ctx);
  const manages = MANAGES[ctx.role] ?? [];
  const { data, error } = await createAdminClient().from("profiles").select("id, full_name, email, role, dept, college_id")
    .in("college_id", [...colleges.keys()]).not("role", "in", "(student,recruiter)").order("full_name").returns<Row[]>();
  if (error) throw new AppError(500, "Could not load the team", error.message);
  // ponytail: one Auth lookup per person; fine for a placement cell, page this list if a university has hundreds of colleges.
  const shown: readonly string[] = ctx.role === "univ_admin" ? manages : STAFF_ROLES;
  const members: Member[] = await Promise.all(data.filter((m) => shown.includes(m.role)).map(async ({ college_id, ...m }) => ({ ...m, college: colleges.get(college_id) ?? null,
    status: await statusOf(m.id), manageable: m.id !== ctx.userId && manages.includes(m.role) })));
  return { members, canInvite: manages, colleges: ctx.role === "univ_admin" ? [...colleges].map(([id, name]) => ({ id, name })) : [] };
}

/** Someone the caller manages, or 404 (outside their colleges, or a role they don't manage). */
export async function memberFor(ctx: AuthContext, id: string) {
  const { data } = await createAdminClient().from("profiles").select("id, full_name, email, role, dept, college_id").eq("id", id).maybeSingle<Row>();
  const colleges = await scope(ctx);
  if (!data || !colleges.has(data.college_id) || !(MANAGES[ctx.role] ?? []).includes(data.role)) throw new AppError(404, "Team member not found");
  return { ...data, college: colleges.get(data.college_id)!, status: await statusOf(id) };
}

/** Switch a login off or on again. Dropping the role from app_metadata makes getAuthContext refuse their open session at once. */
export async function setActive(m: { id: string; role: Role }, active: boolean) {
  const { error } = await createAdminClient().auth.admin.updateUserById(m.id, active
    ? { ban_duration: "none", app_metadata: { role: m.role } }
    : { ban_duration: "876000h", app_metadata: { role: null } });
  if (error) throw new AppError(502, "Could not change this login", error.message);
}

export const jobTitle = (role: Role, dept: string | null | undefined) => (role === "dept_coord" && dept ? `${ROLE_LABEL[role]}, ${dept}` : ROLE_LABEL[role]);

/** The invite mail, with the link createAccount made. */
export async function mailInvite(ctx: AuthContext, m: { email: string; full_name: string | null; role: Role; dept?: string | null; collegeId: string; college: string }, link: string) {
  const as = jobTitle(m.role, m.dept);
  return sendMail({ to: m.email, collegeId: m.collegeId, subject: `You're invited to Placify as ${as} (${m.college})`,
    html: linkMail([`Hi ${m.full_name ?? "there"},`, `${ctx.profile.full_name ?? "Your administrator"} invited you to join ${m.college} on Placify as ${as}.`],
      "Accept the invite and set a password", link) });
}

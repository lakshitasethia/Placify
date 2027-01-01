import { AppError, getAuthContext, ok, requireRole, withHandler } from "@/lib/api";
import { createAccount } from "@/lib/accounts";
import { auditUser } from "@/lib/audit";
import { mailInvite, memberFor } from "@/lib/team";

/** Mail a new invite link to someone who hasn't accepted yet (the old one stops working). */
export const POST = withHandler(async (_req: Request, { params }: RouteContext<"/api/admin/users/[id]/invite">) => {
  const ctx = await getAuthContext();
  requireRole(ctx, "officer", "college_admin", "univ_admin");
  const m = await memberFor(ctx, (await params).id);
  if (m.status !== "invited" || !m.email) throw new AppError(409, "This person has already set up their login");
  const { link } = await createAccount({ email: m.email, role: m.role, collegeId: m.college_id, universityId: ctx.universityId, fullName: m.full_name ?? m.email, dept: m.dept });
  const mail = await mailInvite(ctx, { ...m, email: m.email, collegeId: m.college_id }, link);
  await auditUser({ ...ctx, collegeId: m.college_id }, "user_reinvited", "profiles", m.id, { role: m.role, dept: m.dept });
  return ok({ id: m.id, mail });
});

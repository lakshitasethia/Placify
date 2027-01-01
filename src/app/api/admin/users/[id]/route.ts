import { z } from "zod";
import { getAuthContext, ok, parseBody, requireRole, withHandler } from "@/lib/api";
import { auditUser } from "@/lib/audit";
import { memberFor, setActive } from "@/lib/team";

const Body = z.object({ active: z.boolean() }).strict();

/** Switch a team member's login off (they are signed out and can't log in) or on again. Only roles I manage; audited. */
export const PATCH = withHandler(async (req: Request, { params }: RouteContext<"/api/admin/users/[id]">) => {
  const ctx = await getAuthContext();
  requireRole(ctx, "officer", "college_admin", "univ_admin");
  const { active } = await parseBody(req, Body);
  const m = await memberFor(ctx, (await params).id);
  await setActive(m, active);
  await auditUser({ ...ctx, collegeId: m.college_id }, active ? "user_enabled" : "user_disabled", "profiles", m.id, { role: m.role, dept: m.dept });
  return ok({ id: m.id, active });
});

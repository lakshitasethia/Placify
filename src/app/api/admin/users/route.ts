import { getAuthContext, ok, requireRole, withHandler } from "@/lib/api";
import { listTeam } from "@/lib/team";

/** The team I manage: officer / college_admin → placement staff of my college; univ_admin → college admins of my colleges. Each with status active | invited | off. */
export const GET = withHandler(async () => {
  const ctx = await getAuthContext();
  requireRole(ctx, "officer", "college_admin", "univ_admin");
  return ok(await listTeam(ctx));
});

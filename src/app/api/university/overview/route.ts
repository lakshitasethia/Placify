import { z } from "zod";
import { getAuthContext, ok, requireRole, withHandler } from "@/lib/api";
import { universityDashboard } from "@/lib/university";

const Query = z.object({ batch: z.coerce.number().int().min(2000).max(2100).optional() }).strict();

/** One batch across my university: totals, each college, each branch, and the skills JDs ask for that students haven't proved. Counts only. */
export const GET = withHandler(async (req: Request) => {
  const ctx = await getAuthContext();
  requireRole(ctx, "univ_admin");
  const { batch } = Query.parse(Object.fromEntries(new URL(req.url).searchParams));
  return ok(await universityDashboard(ctx, batch));
});

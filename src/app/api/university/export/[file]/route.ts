import { z } from "zod";
import { AppError, getAuthContext, requireRole, withHandler } from "@/lib/api";
import { rollupXlsx } from "@/lib/exports";
import { limitBucket } from "@/lib/accounts";

const Query = z.object({ batch: z.coerce.number().int().min(2000).max(2100).optional() });

/** rollup.xlsx?batch=: colleges, branches and skill gaps for one batch of the caller's university (no student rows). univ_admin only; audited. */
export const GET = withHandler(async (req: Request, { params }: RouteContext<"/api/university/export/[file]">) => {
  if ((await params).file !== "rollup.xlsx") throw new AppError(404, "Unknown export; rollup.xlsx");
  const ctx = await getAuthContext();
  await limitBucket("export", ctx.userId);
  requireRole(ctx, "univ_admin");
  const { batch } = Query.parse(Object.fromEntries(new URL(req.url).searchParams));
  return new Response(new Uint8Array(await rollupXlsx(ctx, batch)), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="university-rollup-${batch ? `${batch}-` : ""}${new Date().toISOString().slice(0, 10)}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
});

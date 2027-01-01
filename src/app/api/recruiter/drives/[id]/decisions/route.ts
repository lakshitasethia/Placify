import { z } from "zod";
import { AppError, ok, parseBody, withHandler } from "@/lib/api";
import { DECISIONS } from "@/lib/engines/decisions";
import { getRecruiterContext } from "@/lib/recruiter";
import { sendDecision } from "@/lib/recruiter-decisions";

const Body = z.object({ decision: z.enum(DECISIONS), student_ids: z.array(z.uuid()).min(1).max(200), ctc_lpa: z.number().positive().max(200).optional(),
  note: z.string().trim().max(1000).optional() }).strict();

/** The recruiter decides: shortlist, next round, not selected, or offers. Students hear once the placement office releases it. */
export const POST = withHandler(async (req: Request, { params }: RouteContext<"/api/recruiter/drives/[id]/decisions">) => {
  const ctx = await getRecruiterContext();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) throw new AppError(404, "Drive not found");
  return ok(await sendDecision(ctx, id, await parseBody(req, Body)), 201);
});

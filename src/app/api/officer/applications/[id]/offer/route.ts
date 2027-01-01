import { z } from "zod";
import { AppError, getCollegeContext, ok, parseBody, withHandler } from "@/lib/api";
import { officeDecides, recordOffers } from "@/lib/applications";

const Body = z.object({ ctc_lpa: z.number().positive().max(200) });

/** Record a company's offer for it, when it has no recruiter login (else 409): offers row + application stage 'offer' + notify the student. */
export const POST = withHandler(async (req: Request, { params }: RouteContext<"/api/officer/applications/[id]/offer">) => {
  const ctx = await getCollegeContext("officer", "college_admin");
  const { ctc_lpa } = await parseBody(req, Body);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) throw new AppError(404, "Application not found");
  const { data: app } = await ctx.db.from("applications").select("id, stage, student_id, drive_id, drives(title)").eq("id", id).maybeSingle();
  if (!app) throw new AppError(404, "Application not found");
  await officeDecides(app.drive_id as string);
  const drive = { id: app.drive_id as string, title: (app.drives as unknown as { title: string | null } | null)?.title ?? null };
  const { offers, fairness } = await recordOffers(ctx, drive, [app.student_id as string], ctc_lpa, ["applied", "shortlisted", "test", "interview"]);
  if (!offers.length) throw new AppError(409, `Application is ${app.stage}`);
  const { id: offerId, created_at } = offers[0];
  return ok({ id: offerId, ctc_lpa, created_at, fairness }, 201);
});

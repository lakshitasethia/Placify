import { z } from "zod";
import { AppError, getCollegeContext, ok, parseBody, withHandler } from "@/lib/api";
import { moveStage, officeDecides } from "@/lib/applications";
import { auditUser } from "@/lib/audit";
import { loadDrive } from "@/lib/drives";

const Body = z.object({ application_ids: z.array(z.uuid()).min(1).max(1000), stage: z.enum(["test", "interview", "rejected"]) });

/** Record a company's round results for it, when it has no recruiter login (else 409). Withdrawn applications and offers are reported as skipped. */
export const POST = withHandler(async (req: Request, { params }: RouteContext<"/api/officer/drives/[id]/stage">) => {
  const ctx = await getCollegeContext("officer", "college_admin");
  const { application_ids, stage } = await parseBody(req, Body);
  const drive = await loadDrive(ctx, (await params).id);
  if (drive.status === "completed") throw new AppError(409, "Drive is completed");
  await officeDecides(drive.id);
  const { applications } = await moveStage(ctx, drive, { column: "id", ids: application_ids }, stage);
  await auditUser(ctx, "applications_staged", "drives", drive.id, { stage, updated: applications.length, skipped: application_ids.length - applications.length, on_behalf_of_company: true });
  return ok({ stage, updated: applications.length, skipped: application_ids.filter((id) => !applications.includes(id)) });
});

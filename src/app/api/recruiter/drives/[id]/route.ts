import { ok, withHandler } from "@/lib/api";
import { getRecruiterContext, recruiterDrive } from "@/lib/recruiter";

/**
 * One of my drives: JD, funnel, the applicants who share their profile with my company (match, verified skills, stage, my
 * ratings), how many haven't agreed to share, and the shortlists I sent. No gender, category, age or contact details.
 */
export const GET = withHandler(async (_req: Request, { params }: RouteContext<"/api/recruiter/drives/[id]">) =>
  ok(await recruiterDrive(await getRecruiterContext(), (await params).id)));

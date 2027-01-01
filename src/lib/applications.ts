// Moving applications through a drive. Used when the placement office releases a company's decision, and when it records
// results itself for a company that has no recruiter login.
import { AppError, type AuthContext } from "@/lib/api";
import { auditUser } from "@/lib/audit";
import { fairnessCheck } from "@/lib/fairness";
import { notify } from "@/lib/notify";
import { createAdminClient } from "@/lib/supabase/admin";

type Drive = { id: string; title: string | null };
const MESSAGE = { test: "You've moved to the test round", interview: "You've moved to the interview round", rejected: "Update on your application" };

/** Recruiters with access to a drive who have signed in at least once. While there is one, the company decides, not the office. */
export async function activeRecruiters(driveId: string): Promise<string[]> {
  const db = createAdminClient();
  const { data, error } = await db.from("recruiter_access").select("recruiter_id").eq("drive_id", driveId).not("approved_at", "is", null);
  if (error) throw new AppError(500, "Could not check recruiter access", error.message);
  const ids = [...new Set(data.map((r) => r.recruiter_id as string))];
  if (!ids.length) return [];
  const joined = (await Promise.all(ids.map(async (id) => ((await db.auth.admin.getUserById(id)).data.user?.last_sign_in_at ? id : null)))).filter((x): x is string => !!x);
  if (!joined.length) return [];
  const { data: people, error: pErr } = await db.from("profiles").select("full_name").in("id", joined);
  if (pErr) throw new AppError(500, "Could not load recruiters", pErr.message);
  return people.map((p) => (p.full_name as string | null) ?? "The recruiter");
}

/** 409 when the drive's recruiter should be deciding. */
export async function officeDecides(driveId: string) {
  const [name] = await activeRecruiters(driveId);
  if (name) throw new AppError(409, `${name} decides this drive for the company. Their lists come to Approvals for you to release.`);
}

/** Round moves and "not selected". Withdrawn applications and offers are never touched; `from` narrows it further. */
export async function moveStage(ctx: AuthContext, drive: Drive, who: { column: "id" | "student_id"; ids: string[] }, stage: keyof typeof MESSAGE, from?: readonly string[]) {
  let q = ctx.db.from("applications").update({ stage }).eq("drive_id", drive.id).in(who.column, who.ids).not("stage", "in", "(withdrawn,offer)");
  if (from) q = q.in("stage", [...from]);
  const { data, error } = await q.select("id, student_id");
  if (error) throw new AppError(500, "Could not update stages", error.message);
  const students = data.map((a) => a.student_id as string);
  await notify(students, { title: MESSAGE[stage],
    body: stage === "rejected" ? `You were not selected to continue in ${drive.title}. Keep building proof; more drives are coming.` : `${drive.title}: check the schedule.`,
    link: "/drives", email: stage === "rejected" ? undefined : { template: "reminder", drive: drive.title ?? "your drive" } }); // rejections stay in-app
  return { applications: data.map((a) => a.id as string), students };
}

/** Offers for students of one drive: stage 'offer' + an offers row each + notify. Students not in `from` are skipped. */
export async function recordOffers(ctx: AuthContext & { collegeId: string }, drive: Drive, studentIds: string[], ctcLpa: number, from: readonly string[]) {
  const { data: before, error } = await ctx.db.from("applications").select("id, stage").eq("drive_id", drive.id).in("student_id", studentIds).in("stage", [...from]);
  if (error) throw new AppError(500, "Could not load applications", error.message);
  if (!before.length) return { offers: [], students: [], fairness: null };
  // The stage update comes first and only takes rows still in `from`, so two releases can't both make an offer.
  const { data: moved, error: mErr } = await ctx.db.from("applications").update({ stage: "offer" }).in("id", before.map((a) => a.id)).in("stage", [...from]).select("id, student_id");
  if (mErr) throw new AppError(500, "Could not update stages", mErr.message);
  const { data: offers, error: oErr } = await ctx.db.from("offers").insert(moved.map((a) => ({ college_id: ctx.collegeId, application_id: a.id, ctc_lpa: ctcLpa })))
    .select("id, application_id, ctc_lpa, created_at");
  if (oErr) {
    const was = new Map(before.map((a) => [a.id as string, a.stage as string]));
    for (const a of moved) await ctx.db.from("applications").update({ stage: was.get(a.id as string) }).eq("id", a.id);
    throw new AppError(500, "Could not record offers", oErr.message);
  }
  const students = moved.map((a) => a.student_id as string);
  await notify(students, { title: "You have an offer!", body: `${drive.title ?? "A company"} has offered ₹${ctcLpa} LPA. Accept or decline from your drives page.`,
    link: "/drives", email: { template: "offer", drive: drive.title ?? "a company" } });
  for (const o of offers) await auditUser(ctx, "offer_made", "applications", o.application_id as string, { offer_id: o.id, ctc_lpa: ctcLpa });
  const fairness = await fairnessCheck(drive.id).catch((e) => (console.error("[fairness] check failed", e), null));
  return { offers, students, fairness };
}

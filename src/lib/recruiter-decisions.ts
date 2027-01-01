// The company decides who is shortlisted, moved on, turned down or offered a job. Each decision goes to the placement office as a
// pending approval; releasing it there runs the executor below and tells the students, sending it back tells the recruiter why.
import { AppError, type AuthContext } from "@/lib/api";
import { moveStage, recordOffers } from "@/lib/applications";
import { proposeAction, type Approval } from "@/lib/approvals";
import { audit, auditUser } from "@/lib/audit";
import { canMove, decisionOf, DECISION_LABEL, FROM, TYPE_OF, type Decision } from "@/lib/engines/decisions";
import { env } from "@/lib/env";
import { linkMail, sendMail } from "@/lib/mail";
import { fetchAll } from "@/lib/placement";
import { recruiterDrive, type RecruiterCtx } from "@/lib/recruiter";
import { createAdminClient } from "@/lib/supabase/admin";

export async function sendDecision(ctx: RecruiterCtx, driveId: string, b: { decision: Decision; student_ids: string[]; ctc_lpa?: number; note?: string }) {
  if (b.decision === "offer" && !b.ctc_lpa) throw new AppError(400, "Add the package for these offers");
  const drive = await recruiterDrive(ctx, driveId); // 404 without access; only students who share with this company
  if (drive.status === "completed") throw new AppError(409, "This drive is closed");
  const ids = new Set(b.student_ids);
  const chosen = drive.applicants.filter((a) => ids.has(a.student_id) && !a.waiting && canMove(b.decision, a.stage));
  if (!chosen.length) throw new AppError(400, "None of these students can be moved to that step. They may already be in a list waiting with the college.");
  const studentIds = chosen.map((a) => a.student_id);
  const approval = await proposeAction({ collegeId: drive.college_id, type: TYPE_OF[b.decision], proposedBy: `recruiter:${ctx.userId}`, actorId: ctx.userId,
    notice: { title: `${drive.company} sent a decision`, body: `${DECISION_LABEL[b.decision]}: ${chosen.length} student${chosen.length === 1 ? "" : "s"} for ${drive.title}. Release it, or send it back.` },
    payload: { decision: b.decision, drive_id: drive.id, drive: drive.title, company: drive.company, method: "selected by the recruiter", note: b.note ?? null, ctc_lpa: b.decision === "offer" ? b.ctc_lpa : null,
      students: chosen.map((a) => ({ id: a.student_id, name: a.name, score: a.match?.score, reasons: a.match ? [a.match.why] : [] })),
      checks: await officeChecks(drive.id, studentIds) } });
  await audit({ collegeId: drive.college_id, actorId: ctx.userId, actorType: "user", action: "recruiter_decision_sent", entity: "drives", entityId: drive.id,
    payload: { approval_id: approval.id, decision: b.decision, proposed: chosen.length, skipped: ids.size - chosen.length } });
  return { approval_id: approval.id, status: approval.status, proposed: studentIds, skipped: [...ids].filter((x) => !studentIds.includes(x)) };
}

/** What the office looks at before releasing: students the current rule no longer allows, and students who already took another offer. */
async function officeChecks(driveId: string, studentIds: string[]) {
  const db = createAdminClient();
  const [decisions, offers] = await Promise.all([
    fetchAll<{ student_id: string; eligible: boolean }>((a, b) => db.from("eligibility_decisions").select("student_id, eligible").eq("drive_id", driveId).in("student_id", studentIds)
      .order("created_at", { ascending: false }).order("id").range(a, b)),
    fetchAll<{ applications: { student_id: string } }>((a, b) => db.from("offers").select("applications!inner(student_id)").eq("accepted", true).in("applications.student_id", studentIds)
      .order("id").range(a, b).returns<{ applications: { student_id: string } }[]>()),
  ]);
  const latest = new Map<string, boolean>();
  for (const d of decisions) if (!latest.has(d.student_id)) latest.set(d.student_id, d.eligible);
  return { notEligible: studentIds.filter((id) => latest.get(id) === false), alreadyPlaced: [...new Set(offers.map((o) => o.applications.student_id))] };
}

/** Executor for released 'round_result' and 'offers' ('shortlist' has its own in agents/shortlist.ts). */
export async function executeRecruiterDecision(approval: Approval, ctx: AuthContext) {
  const p = approval.payload as { drive_id: string; drive: string | null; ctc_lpa: number | null; students: { id: string }[] };
  const decision = decisionOf(approval.payload);
  const drive = { id: p.drive_id, title: p.drive };
  const ids = p.students.map((s) => s.id);
  let moved: string[];
  if (decision === "offer") moved = (await recordOffers({ ...ctx, collegeId: approval.college_id }, drive, ids, Number(p.ctc_lpa), FROM.offer)).students;
  else if (decision === "shortlist") throw new AppError(500, "A shortlist has its own executor");
  else moved = (await moveStage(ctx, drive, { column: "student_id", ids }, decision === "reject" ? "rejected" : decision, FROM[decision])).students;
  await auditUser(ctx, "recruiter_decision_released", "drives", p.drive_id, { approval_id: approval.id, decision, moved: moved.length, skipped: ids.length - moved.length });
  return { moved: moved.length, skipped: ids.length - moved.length };
}

/** Recruiters have no in-app notifications (those belong to a college), so a returned list is emailed. Fail-soft: it also shows on their drive page. */
export async function mailSentBack(approval: Approval) {
  const { data } = await createAdminClient().from("profiles").select("email, full_name").eq("id", approval.proposed_by.slice("recruiter:".length)).maybeSingle();
  if (!data?.email) return;
  const p = approval.payload as { drive_id: string; drive: string | null };
  await sendMail({ to: data.email as string, collegeId: approval.college_id, subject: `The college sent your list back: ${p.drive ?? "campus drive"}`,
    html: linkMail([`Hi ${(data.full_name as string | null) ?? "there"},`, `The placement office sent back your list for ${p.drive ?? "the drive"}. No student was told.`, `Their reason: ${approval.note ?? ""}`],
      "Open the drive", `${env.APP_URL.replace(/\/$/, "")}/recruiter/drives/${p.drive_id}`) }).catch((e) => console.error("[recruiter] mail failed", e));
}

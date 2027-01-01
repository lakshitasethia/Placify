import { getCollegeContext, ok, withHandler } from "@/lib/api";
import { approvalTitle } from "@/components/officer/approval-text";
import { outcomeStats, type OutcomeRow } from "@/lib/engines/reports";
import { nextDrives } from "@/lib/officer-views";
import { fetchAll } from "@/lib/placement";
import { finalBatch as currentBatch } from "@/lib/reports";
import { canDecide } from "@/types/roles";

type QueueItem = { kind: "approvals" | "appeals" | "evidence" | "edits" | "drafts"; count: number; detail: string[] };
const WEEK = 7 * 86_400_000;

/**
 * Everything on the placement office's Home: the season so far, what is waiting for the caller, and the next three drives.
 * RLS scopes it all (dept_coord sees only their dept's students); the queue only lists what the caller's role can settle.
 */
export const GET = withHandler(async () => {
  const ctx = await getCollegeContext("officer", "college_admin", "dept_coord");
  const { db } = ctx;
  const now = new Date();
  const finalBatch = currentBatch(now);
  const head = { count: "exact" as const, head: true };
  const rows = { count: "exact" as const };
  const upcoming = () => db.from("drives").select("id", head).gte("drive_date", now.toISOString()).in("status", ["published", "open", "scheduled"]);

  const [results, cohort, next] = await Promise.all([
    Promise.all([
      db.from("students").select("id", head),
      db.from("students").select("id", head).gte("batch", finalBatch),
      db.from("student_skills").select("id", head).eq("state", "verified"),
      db.from("approvals").select("type, payload, proposed_by", rows).eq("status", "pending").neq("type", "profile_edit").order("created_at", { ascending: false }).limit(3),
      db.from("appeals").select("students(full_name), eligibility_decisions(drives(title))", rows).eq("status", "pending").order("created_at").limit(3),
      upcoming(),
      db.from("colleges").select("name, code").eq("id", ctx.collegeId).single(),
      db.from("evidence").select("title, students(full_name)", rows).eq("type", "upload").eq("status", "pending_attestation").order("created_at").limit(3),
      db.from("approvals").select("payload", rows).eq("status", "pending").eq("type", "profile_edit").limit(3),
      db.from("drives").select("title", rows).eq("status", "draft").order("drive_date").limit(3),
      upcoming().lt("drive_date", new Date(now.getTime() + WEEK).toISOString()),
      db.from("offers").select("id, applications!inner(students!inner(batch))", head).eq("applications.students.batch", finalBatch),
    ]),
    fetchAll<OutcomeRow>((a, b) => db.from("students").select("batch, branch, outcome, ctc_lpa").eq("batch", finalBatch).order("id").range(a, b)),
    nextDrives(ctx, 3),
  ]);
  const failed = results.find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  const [students, current, verified, approvals, appeals, drives, college, evidence, edits, drafts, week, offers] = results;

  const who = (x: unknown) => (x as { full_name: string } | null)?.full_name ?? "A student";
  const editIds = (edits.data ?? []).map((e) => (e.payload as { student_id: string }).student_id);
  const editNames = editIds.length ? (await db.from("students").select("full_name").in("id", editIds)).data ?? [] : [];
  const office = canDecide(ctx.role); // HODs decide appeals, evidence and edit requests, for their own department (RLS)
  const queue: QueueItem[] = [
    ...(office ? [{ kind: "approvals" as const, count: approvals.count ?? 0, detail: (approvals.data ?? []).map((a) => approvalTitle(a, null)) }] : []),
    { kind: "appeals", count: appeals.count ?? 0, detail: (appeals.data ?? []).map((a) =>
      `${who(a.students)}, ${(a.eligibility_decisions as unknown as { drives: { title: string } | null } | null)?.drives?.title ?? "a drive"}`) },
    { kind: "evidence", count: evidence.count ?? 0, detail: (evidence.data ?? []).map((e) => `${who(e.students)}: ${e.title}`) },
    { kind: "edits", count: edits.count ?? 0, detail: editNames.map(who) },
    ...(office ? [{ kind: "drafts" as const, count: drafts.count ?? 0, detail: (drafts.data ?? []).map((d) => d.title ?? "Untitled drive") }] : []),
  ];
  const { outgoing, placed, placedPct, medianCtc, maxCtc } = outcomeStats(cohort);

  return ok({
    college: college.data,
    scope: ctx.role === "dept_coord" ? { dept: ctx.profile.dept } : { dept: null },
    finalBatch,
    season: { students: outgoing, placed, placedPct, medianCtc, maxCtc, offers: offers.count ?? 0, drivesThisWeek: week.count ?? 0 },
    queue: queue.filter((q) => q.count > 0),
    nextDrives: next,
    counts: {
      students: students.count, currentStudents: current.count, verifiedSkills: verified.count,
      pendingApprovals: approvals.count, pendingAppeals: appeals.count, upcomingDrives: drives.count,
    },
  });
});

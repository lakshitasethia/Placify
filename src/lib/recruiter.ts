// Recruiter reads. Student data is read with the recruiter's RLS client: recruiter_can_see() only passes students who
// granted share consent to the recruiter's company AND whose college gave the recruiter access to a drive.
// Gender, category, date of birth and contact details are never selected.
import { AppError, getAuthContext, requireRole, type AuthContext } from "@/lib/api";
import { audit } from "@/lib/audit";
import { decisionOf, type Decision } from "@/lib/engines/decisions";
import { match, requirementFromJd, type StudentSkill } from "@/lib/engines/matching";
import { pipeline, type PipelineApp } from "@/lib/engines/pipeline";
import { PUBLIC_EVIDENCE, rankSearch, SORT_EXPLANATION, type SearchSkill } from "@/lib/engines/search";
import type { Explanation } from "@/lib/engines/verification";
import { fetchAll } from "@/lib/placement";
import { skillIdMap } from "@/lib/skills";
import { getStaticData } from "@/lib/static-data";
import { createAdminClient } from "@/lib/supabase/admin";

export async function getRecruiterContext() {
  const ctx = await getAuthContext();
  requireRole(ctx, "recruiter");
  const { data: rec } = await ctx.db.from("recruiters").select("company_id").eq("id", ctx.userId).maybeSingle();
  if (!rec) throw new AppError(403, "No recruiter record for this account");
  return { ...ctx, companyId: rec.company_id as string };
}
export type RecruiterCtx = Awaited<ReturnType<typeof getRecruiterContext>>;

/** A drive the recruiter has access to (RLS on drives), else 404. */
export async function accessibleDrive(ctx: AuthContext, id: string) {
  const { data } = await ctx.db.from("drives").select("id, college_id, company_id, title, status, active_rule_id, drive_date").eq("id", id).maybeSingle();
  if (!data) throw new AppError(404, "Drive not found");
  return data as { id: string; college_id: string; company_id: string; title: string | null; status: string | null; active_rule_id: string | null; drive_date: string | null };
}

type Jd = { role: string | null; ctc_lpa: number | null; extracted: unknown };
type Sent = { id: string; status: string; created_at: string; decided_at: string | null; note: string | null; proposed_by: string; payload: { drive_id: string; students?: { id: string }[]; ctc_lpa?: number | null } };

/** Lists the company's recruiters sent for these drives. The office's note is only passed on when it sent a list back. */
async function sentLists(ctx: RecruiterCtx, driveIds: string[]) {
  const { data, error } = await createAdminClient().from("approvals").select("id, status, created_at, decided_at, note, proposed_by, payload").in("type", ["shortlist", "round_result", "offers"])
    .like("proposed_by", "recruiter:%").in("payload->>drive_id", driveIds).order("created_at", { ascending: false }).returns<Sent[]>();
  if (error) throw new AppError(500, "Could not load the lists you sent", error.message);
  return data.map((a) => ({ id: a.id, drive_id: a.payload.drive_id, decision: decisionOf(a.payload), ctc_lpa: a.payload.ctc_lpa ?? null, status: a.status, student_ids: (a.payload.students ?? []).map((s) => s.id),
    mine: a.proposed_by === `recruiter:${ctx.userId}`, reason: a.status === "rejected" ? a.note : null, created_at: a.created_at, decided_at: a.decided_at }));
}

export async function recruiterDrives(ctx: RecruiterCtx) {
  const { data, error } = await ctx.db.from("drives").select("id, college_id, jd_id, title, status, drive_date, rounds").order("drive_date");
  if (error) throw new AppError(500, "Could not load drives", error.message);
  const ids = data.map((d) => d.id as string);
  if (!ids.length) return [];
  const admin = createAdminClient();
  const [colleges, jds, apps, offers, sent] = await Promise.all([
    admin.from("colleges").select("id, name").in("id", [...new Set(data.map((d) => d.college_id as string))]),
    admin.from("jds").select("id, role, ctc_lpa").in("id", data.map((d) => d.jd_id as string | null).filter((x): x is string => !!x)),
    fetchAll<PipelineApp & { drive_id: string }>((a, b) => admin.from("applications").select("drive_id, stage, stage_history").in("drive_id", ids).neq("stage", "withdrawn").order("id").range(a, b)),
    fetchAll<{ applications: { drive_id: string } }>((a, b) => admin.from("offers").select("applications!inner(drive_id)").eq("accepted", true).in("applications.drive_id", ids)
      .order("id").range(a, b).returns<{ applications: { drive_id: string } }[]>()),
    sentLists(ctx, ids),
  ]);
  if (colleges.error || jds.error) throw new AppError(500, "Could not load drives", (colleges.error ?? jds.error)!.message);
  const collegeName = new Map(colleges.data.map((c) => [c.id as string, c.name as string]));
  const jdOf = new Map(jds.data.map((j) => [j.id as string, j]));
  return data.map(({ jd_id, ...d }) => {
    const funnel = pipeline(apps.filter((a) => a.drive_id === d.id));
    const jd = jdOf.get(jd_id as string);
    return { ...d, college: collegeName.get(d.college_id as string) ?? null, role: (jd?.role as string | null) ?? null, ctc_lpa: (jd?.ctc_lpa as number | null) ?? null,
      applicants: funnel.applied, funnel, accepted: offers.filter((o) => o.applications.drive_id === d.id).length,
      pendingLists: sent.filter((s) => s.drive_id === d.id && s.status === "pending").length };
  });
}

/** One drive with its applicants, best match first. Names, skills and CGPA come through RLS, so only from students who share with this company. */
export async function recruiterDrive(ctx: RecruiterCtx, id: string) {
  const { college_id, company_id } = await accessibleDrive(ctx, id);
  const admin = createAdminClient();
  const [drive, college, company, apps, sent] = await Promise.all([
    ctx.db.from("drives").select("id, title, status, drive_date, rounds, jd_id").eq("id", id).single(),
    admin.from("colleges").select("name").eq("id", college_id).single(),
    admin.from("companies").select("name").eq("id", company_id).single(),
    fetchAll<PipelineApp & { id: string; student_id: string; created_at: string }>((a, b) =>
      admin.from("applications").select("id, student_id, stage, stage_history, created_at").eq("drive_id", id).neq("stage", "withdrawn").order("id").range(a, b)),
    sentLists(ctx, [id]),
  ]);
  if (drive.error || college.error || company.error) throw new AppError(500, "Could not load the drive", (drive.error ?? college.error ?? company.error)!.message);
  const { jd_id, ...facts } = drive.data;
  const jd = jd_id ? (await admin.from("jds").select("role, ctc_lpa, extracted").eq("id", jd_id).maybeSingle<Jd>()).data : null;
  const req = jd ? requirementFromJd(jd) : null;

  type Visible = { id: string; full_name: string; branch: string | null; batch: number | null; cgpa: number | string | null };
  const students = new Map<string, Visible>();
  const skills = new Map<string, StudentSkill[]>();
  for (let i = 0; i < apps.length; i += 150) {
    const ids = apps.slice(i, i + 150).map((a) => a.student_id);
    const [people, rows] = await Promise.all([
      fetchAll<Visible>((a, b) => ctx.db.from("students").select("id, full_name, branch, batch, cgpa").in("id", ids).order("id").range(a, b)),
      fetchAll<SkillRow>((a, b) => ctx.db.from("student_skills").select("student_id, state, confidence, explanation, skills(slug, name)").in("student_id", ids).order("id").range(a, b).returns<SkillRow[]>()),
    ]);
    for (const p of people) students.set(p.id, p);
    for (const r of rows) skills.set(r.student_id, [...(skills.get(r.student_id) ?? []),
      { slug: r.skills.slug, state: r.state, confidence: r.confidence === null ? null : Number(r.confidence), explanation: r.explanation }]);
  }
  // RLS: only this recruiter's own ratings.
  const { data: feedback, error: fErr } = await ctx.db.from("recruiter_feedback").select("application_id, round, rating, comment, created_at")
    .order("created_at", { ascending: false });
  if (fErr) throw new AppError(500, "Could not load your ratings", fErr.message);

  const waiting = new Map<string, Decision>();
  for (const l of sent) if (l.status === "pending") for (const sid of l.student_ids) waiting.set(sid, l.decision);
  const { data: offers, error: oErr } = await admin.from("offers").select("application_id, ctc_lpa, accepted, applications!inner(drive_id)").eq("applications.drive_id", id);
  if (oErr) throw new AppError(500, "Could not load offers", oErr.message);
  const offerOf = new Map(offers.map((o) => [o.application_id as string, { ctc_lpa: o.ctc_lpa === null ? null : Number(o.ctc_lpa), accepted: o.accepted as boolean | null }]));

  const applicants = apps.filter((a) => students.has(a.student_id)).map((a) => {
    const s = students.get(a.student_id)!;
    const m = req ? match(skills.get(s.id) ?? [], req) : null;
    return {
      application_id: a.id, student_id: s.id, name: s.full_name, branch: s.branch, batch: s.batch, cgpa: s.cgpa === null ? null : Number(s.cgpa),
      stage: a.stage, applied_at: a.created_at, offer: offerOf.get(a.id) ?? null,
      /** In a list the college hasn't released yet. */ waiting: waiting.get(s.id) ?? null,
      match: m && { score: m.score, why: m.explanation, verified: m.matched.map((k) => k.name) },
      feedback: (feedback ?? []).filter((f) => f.application_id === a.id).map(({ round, rating, comment, created_at }) => ({ round, rating, comment, created_at })),
    };
  });
  applicants.sort((a, b) => (b.match?.score ?? 0) - (a.match?.score ?? 0) || a.name.localeCompare(b.name));
  return { ...facts, title: facts.title as string | null, status: facts.status as string | null, id, college_id, college: college.data.name as string, company: company.data.name as string, role: jd?.role ?? null, ctc_lpa: jd?.ctc_lpa ?? null,
    skills: req?.skills.map((k) => ({ slug: k.slug, name: k.name, required: k.required })) ?? [],
    funnel: pipeline(apps), applicants, notShared: apps.length - applicants.length, sent: sent.map(({ student_ids, ...l }) => ({ ...l, students: student_ids.length })) };
}

type SkillRow = { student_id: string; state: SearchSkill["state"]; confidence: number | string | null; explanation: Explanation | null; skills: { slug: string; name: string } };

export async function searchCandidates(ctx: RecruiterCtx, q: { skills: string[]; minConfidence: number; branch?: string; batch?: number; drive_id?: string; limit: number }) {
  const names = new Map(getStaticData().skills.map((s) => [s.slug, s.name]));
  const unknown = q.skills.filter((s) => !names.has(s));
  if (unknown.length) throw new AppError(400, `Unknown skill slugs: ${unknown.join(", ")}`, { unknown });
  const ids = await skillIdMap();
  const drive = q.drive_id ? await accessibleDrive(ctx, q.drive_id) : null;

  const students = await fetchAll<{ id: string; full_name: string; branch: string | null; batch: number | null; cgpa: number | string | null }>((a, b) => {
    let s = ctx.db.from("students").select("id, full_name, branch, batch, cgpa").order("id");
    if (q.branch) s = s.eq("branch", q.branch);
    if (q.batch) s = s.eq("batch", q.batch);
    if (drive) s = s.eq("college_id", drive.college_id);
    return s.range(a, b);
  });
  let pool = students;
  if (drive) {
    // Only students whose latest decision for this drive is "eligible" under its active rule version.
    const decisions = await fetchAll<{ student_id: string; eligible: boolean; rule_id: string }>((a, b) =>
      createAdminClient().from("eligibility_decisions").select("student_id, eligible, rule_id").eq("drive_id", drive.id).order("created_at", { ascending: false }).order("id").range(a, b));
    const latest = new Map<string, { eligible: boolean; rule_id: string }>();
    for (const d of decisions) if (!latest.has(d.student_id)) latest.set(d.student_id, d);
    pool = students.filter((s) => { const d = latest.get(s.id); return d?.eligible && d.rule_id === drive.active_rule_id; });
  }
  const skillRows: SkillRow[] = [];
  const poolIds = pool.map((s) => s.id);
  for (let i = 0; i < poolIds.length; i += 150) {
    skillRows.push(...await fetchAll<SkillRow>((a, b) => ctx.db.from("student_skills").select("student_id, state, confidence, explanation, skills(slug, name)")
      .in("student_id", poolIds.slice(i, i + 150)).in("skill_id", q.skills.map((s) => ids.get(s)!)).order("id").range(a, b).returns<SkillRow[]>()));
  }
  const bySt = new Map<string, SearchSkill[]>();
  for (const r of skillRows) bySt.set(r.student_id, [...(bySt.get(r.student_id) ?? []), { slug: r.skills.slug, name: r.skills.name, state: r.state,
    confidence: r.confidence === null ? null : Number(r.confidence), evidence: r.explanation?.evidence ?? [] }]);
  const ranked = rankSearch(pool.map((s) => ({ ...s, cgpa: s.cgpa === null ? null : Number(s.cgpa), skills: bySt.get(s.id) ?? [] })),
    q.skills.map((slug) => ({ slug, name: names.get(slug)! })), q.minConfidence);
  await audit({ collegeId: drive?.college_id ?? null, actorId: ctx.userId, actorType: "user", action: "recruiter_search", entity: "students", entityId: null,
    payload: { skills: q.skills, minConfidence: q.minConfidence, branch: q.branch ?? null, batch: q.batch ?? null, drive_id: drive?.id ?? null, visible: students.length, results: ranked.length } });
  return {
    skills: q.skills, minConfidence: q.minConfidence, drive: drive ? { id: drive.id, title: drive.title, eligibleOnly: true } : null,
    total: ranked.length, results: ranked.slice(0, q.limit), sortExplanation: SORT_EXPLANATION,
    privacy: "Only students who agreed to share their profile with your company, at colleges that gave you drive access. Gender, category, age and contact details are never shown or used.",
  };
}

/** One student's profile for a recruiter: verified skills with explanations, public evidence links. Logs a profile view. */
export async function studentProfile(ctx: RecruiterCtx, id: string) {
  const { data: s } = await ctx.db.from("students").select("id, college_id, full_name, branch, batch, cgpa, target_role").eq("id", id).maybeSingle();
  if (!s) throw new AppError(404, "Student not found"); // not consented / no access looks the same as missing
  const [skills, evidence] = await Promise.all([
    ctx.db.from("student_skills").select("state, confidence, verified_at, explanation, skills(slug, name, category)").eq("student_id", id).eq("state", "verified"),
    ctx.db.from("evidence").select("type, title, url, observed_at").eq("student_id", id).in("type", [...PUBLIC_EVIDENCE]).not("url", "is", null).order("observed_at", { ascending: false }).limit(50),
  ]);
  if (skills.error || evidence.error) throw new AppError(500, "Could not load the profile", (skills.error ?? evidence.error)!.message);
  const { error } = await ctx.db.from("profile_views").insert({ college_id: s.college_id, recruiter_id: ctx.userId, student_id: id });
  if (error) throw new AppError(500, "Could not record the profile view", error.message);
  await audit({ collegeId: s.college_id as string, actorId: ctx.userId, actorType: "user", action: "profile_viewed", entity: "students", entityId: id, payload: { company_id: ctx.companyId } });
  return {
    student: { id: s.id, full_name: s.full_name, branch: s.branch, batch: s.batch, target_role: s.target_role, cgpa: s.cgpa === null ? null : Number(s.cgpa) },
    verifiedSkills: skills.data
      .map((k) => {
        const sk = k.skills as unknown as { slug: string; name: string; category: string };
        const ex = k.explanation as Explanation | null;
        return { slug: sk.slug, name: sk.name, category: sk.category, confidence: k.confidence === null ? null : Number(k.confidence), verified_at: k.verified_at,
          summary: ex?.summary ?? null, reasons: ex?.reasons ?? [], evidence: (ex?.evidence ?? []).filter((e) => PUBLIC_EVIDENCE.has(e.type) && e.url).map((e) => ({ type: e.type, title: e.title, url: e.url })) };
      })
      .sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0) || a.name.localeCompare(b.name)),
    evidence: evidence.data,
  };
}

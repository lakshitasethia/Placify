// DB side of the university dashboard. univ_admin can't read students (RLS), so this uses the service role limited to the
// university's own colleges and returns counts only.
import { AppError, type AuthContext } from "@/lib/api";
import { requirementFromJd } from "@/lib/engines/matching";
import { skillGaps, universityOverview, type UniCollege, type UniStudent } from "@/lib/engines/university";
import { fetchAll } from "@/lib/placement";
import { finalBatch } from "@/lib/reports";
import { skillIdMap } from "@/lib/skills";
import { getStaticData } from "@/lib/static-data";
import { createAdminClient } from "@/lib/supabase/admin";

const JD_DAYS = 180;

export async function universityDashboard(ctx: AuthContext, batch = finalBatch()) {
  if (ctx.role !== "univ_admin" || !ctx.universityId) throw new AppError(403, "No university on this account");
  const db = createAdminClient();
  const { data: colleges, error } = await db.from("colleges").select("id, name, code").eq("university_id", ctx.universityId).order("name").returns<UniCollege[]>();
  if (error) throw new AppError(500, "Could not load colleges", error.message);
  const ids = colleges.map((c) => c.id);
  const since = new Date(Date.now() - JD_DAYS * 86_400_000).toISOString();

  const [students, skills, drives, offers, jds, skillIds] = await Promise.all([
    fetchAll<UniStudent>((a, b) => db.from("students").select("id, college_id, batch, branch, outcome, ctc_lpa").in("college_id", ids).order("id").range(a, b)),
    fetchAll<{ student_id: string; skill_id: string }>((a, b) => db.from("student_skills").select("student_id, skill_id, students!inner(batch)")
      .in("college_id", ids).eq("state", "verified").eq("students.batch", batch).order("id").range(a, b)),
    fetchAll<{ college_id: string }>((a, b) => db.from("drives").select("college_id").in("college_id", ids).in("status", ["published", "open"]).order("id").range(a, b)),
    fetchAll<{ college_id: string }>((a, b) => db.from("offers").select("college_id, applications!inner(students!inner(batch))")
      .in("college_id", ids).eq("applications.students.batch", batch).order("id").range(a, b)),
    fetchAll<{ role: string | null; extracted: unknown }>((a, b) => db.from("jds").select("role, extracted").in("college_id", ids).gte("created_at", since).order("id").range(a, b)),
    skillIdMap(),
  ]).catch((e: Error) => {
    throw new AppError(500, "Could not load the university's numbers", e.message);
  });

  const count = (rows: { college_id: string }[]) => rows.reduce((m, r) => m.set(r.college_id, (m.get(r.college_id) ?? 0) + 1), new Map<string, number>());
  const slugOf = new Map([...skillIds].map(([slug, id]) => [id, slug]));
  const verifiedCount = new Map<string, number>();
  for (const r of skills) {
    const slug = slugOf.get(r.skill_id);
    if (slug) verifiedCount.set(slug, (verifiedCount.get(slug) ?? 0) + 1);
  }
  const overview = universityOverview({ batch, colleges, students, verified: new Set(skills.map((s) => s.student_id)), activeDrives: count(drives), offers: count(offers) });
  return {
    ...overview,
    finalBatch: finalBatch(),
    skillGaps: skillGaps({ jdSkills: jds.map((j) => requirementFromJd(j).skills.map((s) => s.slug)), verifiedCount, students: overview.totals.students,
      names: new Map(getStaticData().skills.map((s) => [s.slug, s.name])) }),
    jds: jds.length,
  };
}
export type UniversityDashboard = Awaited<ReturnType<typeof universityDashboard>>;

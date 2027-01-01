// University dashboard: colleges and branches side by side for one graduating batch. Counts only. Packages are left out
// for groups with fewer than MIN_GROUP placed students, where a median would come close to naming someone's salary.
import { outcomeStats, type OutcomeRow } from "@/lib/engines/reports";

export const MIN_GROUP = 5;

export type UniStudent = OutcomeRow & { id: string; college_id: string };
export type UniCollege = { id: string; name: string; code: string };
export type GroupStats = {
  students: number; placed: number; placedPct: number; medianCtc: number | null; maxCtc: number | null;
  /** True when packages exist but too few students are placed to show them. */
  ctcHidden: boolean;
  /** Students with at least one verified skill, %. */
  verifiedPct: number;
};

const pct = (n: number, d: number) => (d ? Math.round((1000 * n) / d) / 10 : 0);
const round1 = (n: number) => Math.round(n * 10) / 10;

function groupStats(rows: UniStudent[], verified: Set<string>): GroupStats {
  const o = outcomeStats(rows);
  const hide = o.placed < MIN_GROUP;
  return { students: o.outgoing, placed: o.placed, placedPct: o.placedPct, medianCtc: hide ? null : o.medianCtc, maxCtc: hide ? null : o.maxCtc,
    ctcHidden: hide && o.medianCtc !== null, verifiedPct: pct(rows.filter((r) => verified.has(r.id)).length, rows.length) };
}

/** `verified` = ids of students with a verified skill; `activeDrives` and `offers` are counts per college id. */
export function universityOverview(input: {
  batch: number; colleges: UniCollege[]; students: UniStudent[]; verified: Set<string>; activeDrives: Map<string, number>; offers: Map<string, number>;
}) {
  const inBatch = input.students.filter((s) => s.batch === input.batch);
  const before = input.students.filter((s) => s.batch === input.batch - 1);
  const change = (now: UniStudent[], prev: UniStudent[]) => (now.length && prev.length ? round1(outcomeStats(now).placedPct - outcomeStats(prev).placedPct) : null);
  const branches = [...new Set(inBatch.map((s) => s.branch).filter((b): b is string => !!b))].sort();
  return {
    batch: input.batch,
    batches: [...new Set(input.students.map((s) => s.batch).filter((b): b is number => !!b))].sort((a, b) => b - a),
    totals: { colleges: input.colleges.length, offers: input.colleges.reduce((n, c) => n + (input.offers.get(c.id) ?? 0), 0),
      ...groupStats(inBatch, input.verified), changePts: change(inBatch, before) },
    colleges: input.colleges.map((c) => {
      const mine = inBatch.filter((s) => s.college_id === c.id);
      return { ...c, ...groupStats(mine, input.verified), offers: input.offers.get(c.id) ?? 0, activeDrives: input.activeDrives.get(c.id) ?? 0,
        changePts: change(mine, before.filter((s) => s.college_id === c.id)) };
    }),
    branches: branches.map((branch) => ({ branch, ...groupStats(inBatch.filter((s) => s.branch === branch), input.verified),
      byCollege: input.colleges.map((c) => {
        const rows = inBatch.filter((s) => s.college_id === c.id && s.branch === branch);
        return { code: c.code, students: rows.length, placedPct: rows.length >= MIN_GROUP ? outcomeStats(rows).placedPct : null };
      }) })),
  };
}

export type SkillGap = { slug: string; name: string; demandPct: number; verifiedPct: number; gap: number };

/** Skills recent JDs ask for most, against the share of students who have proved them; biggest gap first. */
export function skillGaps(input: { jdSkills: string[][]; verifiedCount: Map<string, number>; students: number; names: Map<string, string> }, top = 8): SkillGap[] {
  const asked = new Map<string, number>();
  for (const jd of input.jdSkills) for (const s of new Set(jd)) asked.set(s, (asked.get(s) ?? 0) + 1);
  return [...asked]
    .filter(([slug]) => input.names.has(slug))
    .map(([slug, n]) => {
      const demandPct = pct(n, input.jdSkills.length);
      const verifiedPct = pct(input.verifiedCount.get(slug) ?? 0, input.students);
      return { slug, name: input.names.get(slug)!, demandPct, verifiedPct, gap: round1(demandPct - verifiedPct) };
    })
    .filter((g) => g.gap > 0)
    .sort((a, b) => b.gap - a.gap || a.slug.localeCompare(b.slug))
    .slice(0, top);
}

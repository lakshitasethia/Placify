// How far a drive's applicants got: applied → shortlisted → interviewed → offered. "Reached" counts a stage the student
// has moved past, so someone turned down after the interview still counts as interviewed.
const ORDER = ["applied", "shortlisted", "test", "interview", "offer"];
const LABEL_STAGES = { shortlisted: "shortlisted", interviewed: "interview", offered: "offer" } as const;

export type PipelineApp = { stage: string; stage_history: { stage: string }[] | null };
export type Pipeline = { applied: number; shortlisted: number; interviewed: number; offered: number };

const depth = (a: PipelineApp) => Math.max(0, ORDER.indexOf(a.stage), ...(a.stage_history ?? []).map((h) => ORDER.indexOf(h.stage)));

export function pipeline(apps: PipelineApp[]): Pipeline {
  const live = apps.filter((a) => a.stage !== "withdrawn").map(depth);
  const reached = (k: keyof typeof LABEL_STAGES) => live.filter((d) => d >= ORDER.indexOf(LABEL_STAGES[k])).length;
  return { applied: live.length, shortlisted: reached("shortlisted"), interviewed: reached("interviewed"), offered: reached("offered") };
}

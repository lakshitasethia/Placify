// What a company may decide about its applicants, and from which stage. Pure, so the API, the executors and the screens agree.
export const DECISIONS = ["shortlist", "test", "interview", "reject", "offer"] as const;
export type Decision = (typeof DECISIONS)[number];

/** The stages a student can be in for each decision. Offers only go to students who got past the shortlist. */
export const FROM: Record<Decision, readonly string[]> = {
  shortlist: ["applied"],
  test: ["shortlisted"],
  interview: ["shortlisted", "test"],
  reject: ["applied", "shortlisted", "test", "interview"],
  offer: ["shortlisted", "test", "interview"],
};
export const DECISION_LABEL: Record<Decision, string> = {
  shortlist: "Shortlist", test: "Move to test", interview: "Move to interview", reject: "Not selected", offer: "Offers",
};
/** Approval type each decision travels as. */
export const TYPE_OF = { shortlist: "shortlist", test: "round_result", interview: "round_result", reject: "round_result", offer: "offers" } as const satisfies Record<Decision, string>;

export const canMove = (d: Decision, stage: string) => FROM[d].includes(stage);
/** Shortlists sent before `decision` was stored have none. */
export const decisionOf = (payload: Record<string, unknown> | null | undefined): Decision =>
  (DECISIONS as readonly unknown[]).includes(payload?.decision) ? (payload!.decision as Decision) : "shortlist";
export const fromRecruiter = (proposedBy: string) => proposedBy.startsWith("recruiter:");

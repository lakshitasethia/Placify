import { describe, expect, it } from "vitest";
import { pipeline } from "@/lib/engines/pipeline";
import { skillGaps, universityOverview, type UniStudent } from "@/lib/engines/university";
import { canMove, decisionOf, DECISIONS, fromRecruiter } from "@/lib/engines/decisions";
import { canDecide, homeOf, MANAGES } from "@/types/roles";

describe("pipeline", () => {
  it("counts stages reached, not just the current one, and ignores withdrawn", () => {
    expect(pipeline([
      { stage: "applied", stage_history: null },
      { stage: "rejected", stage_history: [{ stage: "applied" }, { stage: "shortlisted" }, { stage: "interview" }] },
      { stage: "offer", stage_history: [] },
      { stage: "withdrawn", stage_history: [{ stage: "shortlisted" }] },
    ])).toEqual({ applied: 3, shortlisted: 2, interviewed: 2, offered: 1 });
  });
  it("handles a drive nobody applied to", () => expect(pipeline([])).toEqual({ applied: 0, shortlisted: 0, interviewed: 0, offered: 0 }));
});

const student = (id: string, college_id: string, batch: number, placed: boolean, ctc: number | null = null): UniStudent =>
  ({ id, college_id, batch, branch: "CSE", outcome: placed ? "placed" : null, ctc_lpa: ctc });
const many = (n: number, f: (i: number) => UniStudent) => Array.from({ length: n }, (_, i) => f(i));

describe("universityOverview", () => {
  const colleges = [{ id: "a", name: "A", code: "A" }, { id: "b", name: "B", code: "B" }];
  const o = universityOverview({
    batch: 2027, colleges,
    students: [
      ...many(10, (i) => student(`a${i}`, "a", 2027, i < 6, i < 6 ? 5 + i : null)), // 60%
      ...many(10, (i) => student(`p${i}`, "a", 2026, i < 5, 4)), // 50% the year before
      ...many(4, (i) => student(`b${i}`, "b", 2027, i < 2, 20)), // 2 placed: too few to show packages
    ],
    verified: new Set(["a0", "a1", "p0"]), activeDrives: new Map([["a", 3]]), offers: new Map([["a", 7], ["b", 2]]),
  });

  it("only counts the chosen batch", () => {
    expect(o.totals.students).toBe(14);
    expect(o.colleges[0]).toMatchObject({ students: 10, placed: 6, placedPct: 60, verifiedPct: 20, activeDrives: 3, offers: 7 });
    expect(o.batches).toEqual([2027, 2026]);
  });
  it("compares with the batch before, or says nothing when there isn't one", () => {
    expect(o.colleges[0].changePts).toBe(10);
    expect(o.colleges[1].changePts).toBeNull();
  });
  it("hides packages and branch rates of small groups", () => {
    expect(o.colleges[0]).toMatchObject({ medianCtc: 7.5, ctcHidden: false });
    expect(o.colleges[1]).toMatchObject({ medianCtc: null, maxCtc: null, ctcHidden: true });
    expect(o.branches[0].byCollege).toEqual([{ code: "A", students: 10, placedPct: 60 }, { code: "B", students: 4, placedPct: null }]);
  });
});

describe("skillGaps", () => {
  it("ranks demand minus proof, drops covered and unknown skills", () => {
    const gaps = skillGaps({ jdSkills: [["sql", "sql", "docker"], ["sql", "git"], ["sql", "nope"], ["docker"]], students: 10,
      verifiedCount: new Map([["sql", 2], ["git", 9]]), names: new Map([["sql", "SQL"], ["docker", "Docker"], ["git", "Git"]]) });
    expect(gaps.map((g) => [g.slug, g.gap])).toEqual([["sql", 55], ["docker", 50]]);
  });
});

describe("roles", () => {
  it("college-wide decisions stay with officers and admins", () => expect(["officer", "college_admin", "dept_coord", "recruiter"].map(canDecide)).toEqual([true, true, false, false]));
  it("an officer manages HODs, not other officers", () => expect(MANAGES.officer).toEqual(["dept_coord"]));
  it("every role has a home", () => expect(["student", "recruiter", "univ_admin", "officer", "dept_coord"].map(homeOf)).toEqual(["/student", "/recruiter", "/university", "/officer", "/officer"]));
});

describe("company decisions", () => {
  it("only move students forward from the right stage", () => {
    expect(DECISIONS.filter((d) => canMove(d, "applied"))).toEqual(["shortlist", "reject"]);
    expect(DECISIONS.filter((d) => canMove(d, "test"))).toEqual(["interview", "reject", "offer"]);
  });
  it("never touch students who withdrew, were rejected or have an offer", () =>
    expect(["withdrawn", "rejected", "offer"].flatMap((s) => DECISIONS.filter((d) => canMove(d, s)))).toEqual([]));
  it("older lists without a decision are shortlists", () => expect([decisionOf({}), decisionOf({ decision: "nope" }), decisionOf({ decision: "offer" })]).toEqual(["shortlist", "shortlist", "offer"]));
  it("knows a recruiter's list from an agent's", () => expect([fromRecruiter("recruiter:1"), fromRecruiter("shortlist-agent")]).toEqual([true, false]));
});

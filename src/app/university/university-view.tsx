"use client";
// The university's view of its colleges for one graduating batch. Counts only; no page here ever names a student.
import { useState } from "react";
import { useApi } from "@/components/api-client";
import x from "@/components/officer/insights.module.css";
import { kit } from "@/components/officer/kit";
import { Loader, PageHeader, ui } from "@/components/student/ui";
import type { UniversityDashboard } from "@/lib/university";

type Fairness = { colleges: { college: { code: string }; drives: number; flaggedDrives: number }[] };
const lpa = (g: { medianCtc: number | null; ctcHidden: boolean }) => (g.ctcHidden ? "Too few to show" : g.medianCtc === null ? "–" : `₹${g.medianCtc} LPA`);
const change = (pts: number | null) => (pts === null ? "–" : pts === 0 ? "No change" : `${pts > 0 ? "+" : "−"}${Math.abs(pts)} pts`);
const n = (v: number) => v.toLocaleString("en-IN");

export default function UniversityView() {
  const [batch, setBatch] = useState<number | null>(null);
  const q = useApi<UniversityDashboard>(`/api/university/overview${batch ? `?batch=${batch}` : ""}`);
  const fairness = useApi<Fairness>("/api/university/fairness");
  const flags = new Map(fairness.data?.colleges.map((c) => [c.college.code, c]));

  return (
    <>
      <PageHeader
        title="Colleges"
        lede="How placements are going at each college. Only totals are shown, never individual students."
        actions={
          q.data && (
            <>
              <select className={kit.select} aria-label="Batch" value={q.data.batch} onChange={(e) => setBatch(Number(e.target.value))}>
                {[...new Set([q.data.batch, ...q.data.batches])].sort((a, b) => b - a).map((b) => (
                  <option key={b} value={b}>
                    {b} batch
                  </option>
                ))}
              </select>
              <a className={`${ui.btn} ${ui.primary}`} href={`/api/university/export/rollup.xlsx?batch=${q.data.batch}`} download>
                Download as Excel
              </a>
            </>
          )
        }
      />
      <Loader q={q} label="Adding up the colleges…">
        {(d) => (
          <>
            <section className={x.kpis} aria-label={`${d.batch} batch`}>
              <Kpi label="Placed" value={`${d.totals.placedPct}%`} sub={d.batch === d.finalBatch ? "Season still running" : d.totals.changePts === null ? "" : `${change(d.totals.changePts)} from the ${d.batch - 1} batch`} />
              <Kpi label="Students" value={n(d.totals.students)} sub={`${n(d.totals.placed)} placed, ${d.totals.colleges} colleges`} />
              <Kpi label="Median package" value={lpa(d.totals)} sub={d.totals.maxCtc === null ? "" : `Highest ₹${d.totals.maxCtc} LPA`} />
              <Kpi label="Offers" value={n(d.totals.offers)} sub="Recorded on Placify" />
            </section>

            <section className={kit.section} aria-labelledby="colleges-title">
              <div className={kit.sectionHead}>
                <h2 id="colleges-title" className={kit.h2}>
                  By college
                </h2>
              </div>
              <div className={kit.tableWrap}>
                <table className={kit.table}>
                  <thead>
                    <tr>
                      <th>College</th>
                      <th className={kit.num}>Placed</th>
                      <th className={kit.num}>From last batch</th>
                      <th className={kit.num}>Median package</th>
                      <th className={kit.num}>With a verified skill</th>
                      <th className={kit.num}>Open drives</th>
                      <th className={kit.num}>Fairness flags</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.colleges.map((c) => {
                      const f = flags.get(c.code);
                      return (
                        <tr key={c.id}>
                          <td>
                            <strong>{c.name}</strong>
                            <span className={kit.sub}>{n(c.students)} students</span>
                          </td>
                          <td className={kit.num}>
                            {c.placedPct}%<span className={kit.sub}>{n(c.placed)} students</span>
                          </td>
                          <td className={kit.num}>{change(c.changePts)}</td>
                          <td className={kit.num}>
                            {lpa(c)}
                            {c.maxCtc !== null && <span className={kit.sub}>Highest ₹{c.maxCtc} LPA</span>}
                          </td>
                          <td className={kit.num}>{c.verifiedPct}%</td>
                          <td className={kit.num}>{c.activeDrives}</td>
                          <td className={kit.num}>{f ? `${f.flaggedDrives} of ${f.drives} drives` : fairness.error ? "–" : "…"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className={kit.note}>
                {d.batch === d.finalBatch && `The ${d.batch} season is still running, so it will trail the ${d.batch - 1} batch until it ends. `}
                A fairness flag means one group was selected at a noticeably lower rate in a drive; the college reviews each one. It covers every drive, not only this batch.
              </p>
            </section>

            <section className={kit.section} aria-labelledby="branches-title">
              <div className={kit.sectionHead}>
                <h2 id="branches-title" className={kit.h2}>
                  By branch
                </h2>
              </div>
              <div className={kit.tableWrap}>
                <table className={kit.table}>
                  <thead>
                    <tr>
                      <th>Branch</th>
                      <th className={kit.num}>Students</th>
                      <th className={kit.num}>Placed</th>
                      {d.colleges.map((c) => (
                        <th key={c.id} className={kit.num} title={c.name}>
                          {c.code} placed
                        </th>
                      ))}
                      <th className={kit.num}>Median package</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.branches.map((b) => (
                      <tr key={b.branch}>
                        <td>
                          <strong>{b.branch}</strong>
                        </td>
                        <td className={kit.num}>{n(b.students)}</td>
                        <td className={kit.num}>{b.placedPct}%</td>
                        {b.byCollege.map((c) => (
                          <td key={c.code} className={kit.num}>
                            {c.placedPct === null ? "–" : `${c.placedPct}%`}
                          </td>
                        ))}
                        <td className={kit.num}>{lpa(b)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className={kit.section} aria-labelledby="gaps-title">
              <div className={kit.sectionHead}>
                <h2 id="gaps-title" className={kit.h2}>
                  Skills companies want that students haven&apos;t proved
                </h2>
              </div>
              {d.skillGaps.length === 0 ? (
                <div className={ui.empty}>
                  <strong>No gaps to show</strong>
                  This fills in as colleges add job descriptions.
                </div>
              ) : (
                <div className={kit.tableWrap}>
                  <table className={kit.table}>
                    <thead>
                      <tr>
                        <th>Skill</th>
                        <th>Proved against asked for</th>
                        <th className={kit.num}>Job descriptions asking</th>
                        <th className={kit.num}>Students who proved it</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.skillGaps.map((g) => (
                        <tr key={g.slug}>
                          <td>
                            <strong>{g.name}</strong>
                          </td>
                          <td>
                            <span className={x.gapTrack} style={{ display: "block" }} aria-hidden="true">
                              <span className={x.gapSupply} style={{ width: `${g.verifiedPct}%` }} />
                              <span className={x.gapDemand} style={{ left: `${g.demandPct}%` }} />
                            </span>
                          </td>
                          <td className={kit.num}>{g.demandPct}%</td>
                          <td className={kit.num}>{g.verifiedPct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className={kit.note}>From {d.jds} job descriptions in the last 6 months, across all your colleges.</p>
            </section>
          </>
        )}
      </Loader>
    </>
  );
}

function Kpi({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className={x.kpi}>
      <p className={x.kpiLabel}>{label}</p>
      <p className={x.kpiValue}>{value}</p>
      <p className={x.kpiSub}>{sub}</p>
    </div>
  );
}

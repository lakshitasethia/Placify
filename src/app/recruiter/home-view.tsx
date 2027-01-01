"use client";
// Recruiter home: where every drive stands, one row each, with its funnel.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useApi } from "@/components/api-client";
import x from "@/components/officer/insights.module.css";
import { DRIVE_STATUS, kit } from "@/components/officer/kit";
import type { DriveCard } from "@/components/recruiter/types";
import { fmtDate, Loader, PageHeader, ui } from "@/components/student/ui";

const sum = (rows: DriveCard[], f: (d: DriveCard) => number) => rows.reduce((t, d) => t + f(d), 0);

export default function RecruiterHome() {
  const q = useApi<DriveCard[]>("/api/recruiter/drives");
  const router = useRouter();

  return (
    <>
      <PageHeader title="Your drives" lede="The campus drives colleges have opened to you. Open one to choose who moves forward and who gets an offer." />
      <Loader q={q} label="Loading your drives…">
        {(rows) => {
          if (!rows.length)
            return (
              <div className={ui.empty}>
                <strong>No drives yet</strong>
                A drive appears here once the college&apos;s placement office gives you access to it.
              </div>
            );
          const live = rows.filter((d) => d.status !== "completed");
          const sorted = [...live, ...rows.filter((d) => d.status === "completed").reverse()];
          return (
            <>
              <section className={x.kpis} aria-label="Across your drives">
                <Kpi label="Open drives" value={live.length} sub={`${rows.length} in all`} />
                <Kpi label="Applicants" value={sum(live, (d) => d.funnel.applied)} sub="To your open drives" />
                <Kpi label="Lists with the college" value={sum(rows, (d) => d.pendingLists)} sub="Waiting to be released" />
                <Kpi label="Offers made" value={sum(rows, (d) => d.funnel.offered)} sub={`${sum(rows, (d) => d.accepted)} accepted`} />
              </section>
              <section className={kit.section} aria-label="Drives">
                <div className={kit.tableWrap}>
                  <table className={kit.table}>
                    <thead>
                      <tr>
                        <th>Drive</th>
                        <th>Date</th>
                        <th>Status</th>
                        <th className={kit.num}>Applied</th>
                        <th className={kit.num}>Shortlisted</th>
                        <th className={kit.num}>Interviewed</th>
                        <th className={kit.num}>Offered</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sorted.map((d) => (
                        <tr key={d.id} data-click onClick={() => router.push(`/recruiter/drives/${d.id}`)}>
                          <td>
                            <Link href={`/recruiter/drives/${d.id}`} className={kit.rowLink} onClick={(e) => e.stopPropagation()}>
                              {d.role ?? d.title ?? "Drive"}
                            </Link>
                            <span className={kit.sub}>{[d.college, d.ctc_lpa ? `₹${d.ctc_lpa} LPA` : null].filter(Boolean).join(", ")}</span>
                          </td>
                          <td className={kit.nowrap}>{fmtDate(d.drive_date)}</td>
                          <td>
                            <span className={`${kit.status} ${kit[`status_${d.status}`] ?? ""}`}>{DRIVE_STATUS[d.status ?? ""] ?? d.status}</span>
                          </td>
                          <td className={kit.num}>{d.funnel.applied}</td>
                          <td className={kit.num}>{d.funnel.shortlisted}</td>
                          <td className={kit.num}>{d.funnel.interviewed}</td>
                          <td className={kit.num}>{d.funnel.offered}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          );
        }}
      </Loader>
    </>
  );
}

function Kpi({ label, value, sub }: { label: string; value: number; sub: string }) {
  return (
    <div className={x.kpi}>
      <p className={x.kpiLabel}>{label}</p>
      <p className={x.kpiValue}>{value.toLocaleString("en-IN")}</p>
      <p className={x.kpiSub}>{sub}</p>
    </div>
  );
}

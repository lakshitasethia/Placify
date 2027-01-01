"use client";
// Placement office home: four numbers for the season, what's waiting for this person, and the next three drives.
import Link from "next/link";
import { useApi } from "@/components/api-client";
import { BadgeCheck, Briefcase, Check, FileText, Scale, UserCheck } from "@/components/icons";
import x from "@/components/officer/insights.module.css";
import { DRIVE_STATUS, kit } from "@/components/officer/kit";
import { useStaff } from "@/components/officer/shell";
import type { Overview } from "@/components/officer/types";
import { fmtWeekday, Loader, PageHeader, ui } from "@/components/student/ui";
import s from "./officer.module.css";

const lpa = (v: number | null) => (v === null ? "–" : `₹${v} LPA`);

const QUEUE: Record<Overview["queue"][number]["kind"], { icon: typeof Scale; href: string; one: string; many: string }> = {
  approvals: { icon: BadgeCheck, href: "/officer/approvals", one: "proposal to approve or reject", many: "proposals to approve or reject" },
  appeals: { icon: Scale, href: "/officer/appeals", one: "eligibility appeal", many: "eligibility appeals" },
  evidence: { icon: UserCheck, href: "/officer/evidence", one: "certificate to check", many: "certificates to check" },
  edits: { icon: FileText, href: "/officer/students?requests=1", one: "request to edit a profile", many: "requests to edit a profile" },
  drafts: { icon: Briefcase, href: "/officer/drives", one: "draft drive to finish", many: "draft drives to finish" },
};

export default function OverviewView() {
  const { me } = useStaff();
  const q = useApi<Overview>("/api/officer/overview");
  const first = (me.profile.full_name ?? "").split(" ")[0];

  return (
    <>
      <PageHeader
        title={first ? `Hello, ${first}` : "Home"}
        lede={q.data?.college ? `${q.data.college.name}${q.data.scope.dept ? `, ${q.data.scope.dept} department` : ""}. Placement season for the ${q.data.finalBatch} batch.` : undefined}
      />
      <Loader q={q} label="Loading your college…">
        {({ season, queue, nextDrives }) => (
          <div className={s.home}>
            <section className={x.kpis} aria-label="The season so far">
              <Kpi label="Placed" value={`${season.placedPct}%`} sub={`${season.placed} of ${season.students} students`} />
              <Kpi label="Offers" value={season.offers.toLocaleString("en-IN")} sub="Recorded this season" />
              <Kpi label="Median package" value={lpa(season.medianCtc)} sub={season.maxCtc === null ? "Nobody placed yet" : `Highest ${lpa(season.maxCtc)}`} />
              <Kpi label="Drives this week" value={String(season.drivesThisWeek)} sub="In the next 7 days" />
            </section>

            <section aria-labelledby="queue-title">
              <h2 id="queue-title" className={s.h2}>
                Waiting for you
              </h2>
              <ul className={s.queueList}>
                {queue.length === 0 && (
                  <li className={s.queueDone}>
                    <span className={s.queueIcon}>
                      <Check size={16} />
                    </span>
                    <p>You&apos;re all caught up.</p>
                  </li>
                )}
                {queue.map(({ kind, count, detail }) => {
                  const { icon: Icon, href, one, many } = QUEUE[kind];
                  return (
                    <li key={kind}>
                      <Link href={href} className={s.queueItem}>
                        <span className={s.queueIcon}>
                          <Icon size={20} />
                        </span>
                        <span className={s.queueText}>
                          <strong>
                            {count.toLocaleString("en-IN")} {count === 1 ? one : many}
                          </strong>
                          <span>
                            {detail.join("; ")}
                            {count > detail.length && detail.length > 0 ? ` and ${count - detail.length} more` : ""}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section aria-labelledby="drives-title">
              <div className={s.sectionHead}>
                <h2 id="drives-title" className={s.h2}>
                  Next drives
                </h2>
                <Link href="/officer/drives" className={ui.textLink}>
                  All drives
                </Link>
              </div>
              {nextDrives.length === 0 ? (
                <div className={ui.empty}>
                  <strong>No drives scheduled</strong>
                  Drives with a date show up here.
                </div>
              ) : (
                <ul className={s.queueList}>
                  {nextDrives.map((d) => (
                    <li key={d.id}>
                      <Link href={`/officer/drives/${d.id}`} className={s.driveItem}>
                        <span className={s.driveDate}>{fmtWeekday(d.drive_date)}</span>
                        <span className={s.queueText}>
                          <strong>{d.role ?? d.title}</strong>
                          <span>{[d.company, d.ctc_lpa ? lpa(d.ctc_lpa) : null].filter(Boolean).join(", ")}</span>
                        </span>
                        {d.eligible > 0 && (
                          <span className={s.driveCount}>
                            {d.applied} of {d.eligible} eligible applied
                          </span>
                        )}
                        <span className={`${kit.status} ${kit[`status_${d.status}`] ?? ""}`}>{DRIVE_STATUS[d.status ?? ""] ?? d.status}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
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

"use client";
// Approval queue. Agents only propose, and companies send their decisions here; nothing reaches a student until an officer decides.
// A company's list is released as it is or sent back with a reason. Agent shortlists and at-risk lists can be trimmed before approving (sent as payloadOverride, recorded as "approved with changes").
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { api, errorText, useApi } from "@/components/api-client";
import { kit, proposerLabel, ScoreBar, SidePanel, Tabs } from "@/components/officer/kit";
import { approvalSummary, approvalTitle, TYPE_LABEL, type Lookups } from "@/components/officer/approval-text";
import { decisionOf, fromRecruiter, type Decision } from "@/lib/engines/decisions";
import type { Approval, Company, DriveRow } from "@/components/officer/types";
import { fmtDate, Loader, Notice, PageHeader, ui } from "@/components/student/ui";

type Status = "pending" | "approved" | "overridden" | "rejected";
const STATUS_LABEL: Record<Status, string> = {
  pending: "Waiting",
  approved: "Approved",
  overridden: "Approved with changes",
  rejected: "Rejected",
};

export default function ApprovalsView() {
  const [status, setStatus] = useState<Status>("pending");
  const q = useApi<Approval[]>(`/api/approvals?status=${status}`);
  const drives = useApi<DriveRow[]>("/api/officer/drives");
  const companies = useApi<Company[]>("/api/officer/companies");
  const [openId, setOpenId] = useState<string | null>(useSearchParams().get("open"));
  const [done, setDone] = useState<string | null>(null);

  const lk: Lookups = useMemo(
    () => ({
      drives: new Map((drives.data ?? []).map((d) => [d.id, d.title])),
      companies: new Map((companies.data ?? []).map((c) => [c.id, c.name])),
    }),
    [drives.data, companies.data],
  );
  const open = q.data?.find((a) => a.id === openId) ?? null;

  return (
    <>
      <PageHeader
        title="Approvals"
        lede="Companies send who they picked, and the agents flag at-risk students and fairness gaps. Nothing reaches a student until you decide here, and every decision is written to the audit log."
      />
      <div className={kit.toolbar}>
        <Tabs
          label="Status"
          value={status}
          onChange={(v) => {
            setStatus(v);
            setDone(null);
          }}
          options={(Object.keys(STATUS_LABEL) as Status[]).map((v) => ({
            value: v,
            label: STATUS_LABEL[v],
            count: v === status ? q.data?.length : undefined,
          }))}
        />
      </div>
      {done && (
        <div style={{ marginBottom: 14 }}>
          <Notice kind="success">{done}</Notice>
        </div>
      )}

      <Loader q={q} label="Loading proposals…">
        {(rows) =>
          rows.length === 0 ? (
            <div className={ui.empty}>
              <strong>{status === "pending" ? "Nothing waiting" : `No ${STATUS_LABEL[status].toLowerCase()} proposals`}</strong>
              {status === "pending"
                ? "New items appear here when a company sends a decision, or an agent scores at-risk students or spots a fairness gap."
                : "Decisions you make show up here."}
            </div>
          ) : (
            <div className={kit.tableWrap}>
              <table className={kit.table}>
                <thead>
                  <tr>
                    <th>Proposed</th>
                    <th>Proposal</th>
                    <th>Type</th>
                    <th>From</th>
                    {status !== "pending" && <th>Decided</th>}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((a) => (
                    <tr key={a.id} data-click aria-selected={a.id === openId} onClick={() => setOpenId(a.id)}>
                      <td className={kit.nowrap}>{fmtDate(a.created_at)}</td>
                      <td>
                        <button type="button" className={kit.rowLink} onClick={() => setOpenId(a.id)}>
                          {approvalTitle(a, lk)}
                        </button>
                        <span className={`${kit.sub} ${kit.clamp}`}>{approvalSummary(a)}</span>
                      </td>
                      <td className={kit.nowrap}>{TYPE_LABEL[a.type] ?? a.type}</td>
                      <td className={kit.nowrap}>{proposerLabel(a.proposed_by)}</td>
                      {status !== "pending" && <td className={kit.nowrap}>{fmtDate(a.decided_at)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
      </Loader>

      <SidePanel
        open={!!open}
        onClose={() => setOpenId(null)}
        kicker={open ? `${TYPE_LABEL[open.type] ?? open.type}, from the ${proposerLabel(open.proposed_by).toLowerCase()}` : ""}
        title={open ? approvalTitle(open, lk) : ""}
        wide={open?.type === "fairness_review"}
      >
        {open && fromRecruiter(open.proposed_by) && (
          <CompanyDecision
            key={open.id}
            a={open}
            onDecided={(msg) => {
              setOpenId(null);
              setDone(msg);
              q.reload();
            }}
          />
        )}
        {open && !fromRecruiter(open.proposed_by) && (
          <ApprovalDetail
            key={open.id}
            a={open}
            lk={lk}
            onDecided={(msg) => {
              setOpenId(null);
              setDone(msg);
              q.reload();
            }}
          />
        )}
      </SidePanel>
    </>
  );
}

type Person = { id: string; name: string; score?: number; reasons?: string[] };
type RiskPerson = { student_id: string; name: string; branch: string | null; prob: number; reasons: string[] };
type Flag = { stage: string; attribute: string; group: string; n: number; rate: number; impactRatio: number; pValue: number | null };

const pct = (x: number) => `${Math.round(x * 100)}%`;

function ApprovalDetail({ a, lk, onDecided }: { a: Approval; lk: Lookups; onDecided: (msg: string) => void }) {
  const p = a.payload;
  const pending = a.status === "pending";
  const students = (Array.isArray(p.students) ? p.students : []) as Person[];
  const noLonger = new Set(((p.warnings as { noLongerEligible?: { id: string }[] } | undefined)?.noLongerEligible ?? []).map((x) => x.id));
  const risk = (Array.isArray(p.highRisk) ? p.highRisk : []) as RiskPerson[];
  const flags = (Array.isArray(p.flags) ? p.flags : []) as Flag[];

  // Which people stay on the list (shortlist / at-risk). Students no longer eligible start unticked.
  const [kept, setKept] = useState<Set<string>>(
    () => new Set(a.type === "shortlist" ? students.filter((x) => !noLonger.has(x.id)).map((x) => x.id) : risk.map((x) => x.student_id)),
  );
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const list = a.type === "shortlist" ? students.map((x) => x.id) : risk.map((x) => x.student_id);
  const edited = (a.type === "shortlist" || a.type === "risk_flag") && list.some((id) => !kept.has(id));
  const toggle = (id: string) =>
    setKept((k) => {
      const n = new Set(k);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  async function decide(decision: "approved" | "rejected") {
    setBusy(decision);
    setError(null);
    const payloadOverride = decision === "approved" && edited
      ? a.type === "shortlist"
        ? { students: students.filter((x) => kept.has(x.id)) }
        : { highRisk: risk.filter((x) => kept.has(x.student_id)) }
      : undefined;
    try {
      const r = await api<{ result?: { shortlisted?: number; notified?: number } }>(`/api/approvals/${a.id}/decide`, {
        method: "POST",
        body: { decision: payloadOverride ? "overridden" : decision, note: note.trim() || undefined, payloadOverride },
      });
      const title = approvalTitle(a, lk);
      if (decision === "rejected") onDecided(`Rejected: ${title}. Nothing was changed.`);
      else if (a.type === "shortlist") onDecided(`Approved: ${r.result?.shortlisted ?? kept.size} students shortlisted and notified.`);
      else if (a.type === "risk_flag") onDecided(`Approved: ${r.result?.notified ?? kept.size} students flagged for mentoring.`);
      else if (a.type === "eligibility_override") onDecided(`Approved: ${title}. The student is now eligible and has been told.`);
      else onDecided(`Approved: ${title}.`);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      {a.type === "shortlist" && (
        <>
          <p className={kit.lead}>
            Ranked by match score against the job description{p.applicants ? `, from ${String(p.applicants)} applicants` : ""}. Untick anyone you don&apos;t
            want to shortlist. Approving moves the ticked students to Shortlisted and tells them.
          </p>
          {noLonger.size > 0 && (
            <div style={{ marginTop: 14 }}>
              <Notice kind="info">
                {noLonger.size} student{noLonger.size === 1 ? " is" : "s are"} no longer eligible under the current rule and {noLonger.size === 1 ? "was" : "were"}{" "}
                unticked.
              </Notice>
            </div>
          )}
          <h3 className={kit.panelSub}>
            Students ({kept.size} of {students.length} ticked)
          </h3>
          <ul className={kit.pick}>
            {students.map((x) => (
              <li key={x.id} className={kept.has(x.id) ? undefined : kit.pickOff}>
                <label>
                  <input type="checkbox" className={kit.check} checked={kept.has(x.id)} onChange={() => toggle(x.id)} disabled={!pending} />
                  <span className={kit.pickName}>{x.name}</span>
                  <ScoreBar score={x.score} />
                  <span className={kit.pickWhy}>{[...(x.reasons ?? []), ...(noLonger.has(x.id) ? ["No longer eligible"] : [])].join(". ")}</span>
                </label>
              </li>
            ))}
          </ul>
        </>
      )}

      {a.type === "risk_flag" && (
        <>
          {typeof p.forecast === "number" && (
            <p className={kit.lead}>
              The model expects about <strong>{pct(p.forecast)}</strong> of the {String(p.batch ?? "")} batch to be placed
              {Array.isArray(p.interval) ? ` (likely between ${pct(Number(p.interval[0]))} and ${pct(Number(p.interval[1]))})` : ""}. These students have
              the lowest chance. Approving flags them for mentoring and sends each a gentle note; nothing about their eligibility changes.
            </p>
          )}
          <h3 className={kit.panelSub}>
            Students ({kept.size} of {risk.length} ticked)
          </h3>
          <ul className={kit.pick}>
            {risk.map((x) => (
              <li key={x.student_id} className={kept.has(x.student_id) ? undefined : kit.pickOff}>
                <label>
                  <input type="checkbox" className={kit.check} checked={kept.has(x.student_id)} onChange={() => toggle(x.student_id)} disabled={!pending} />
                  <span className={kit.pickName}>
                    {x.name}
                    {x.branch ? <span className={kit.muted}>, {x.branch}</span> : null}
                  </span>
                  <span className={kit.muted} style={{ fontSize: 13 }}>
                    {pct(x.prob)} chance
                  </span>
                  <span className={kit.pickWhy}>{x.reasons.join(". ")}</span>
                </label>
              </li>
            ))}
          </ul>
        </>
      )}

      {a.type === "fairness_review" && (
        <>
          <p className={kit.lead}>
            These groups were selected at under four-fifths of the best group&apos;s rate. A flag is a prompt to look closer, not proof of bias.
            Acknowledging records your review; selections are never changed automatically.
          </p>
          <div className={kit.tableWrap} style={{ marginTop: 16 }}>
            <table className={kit.table}>
              <thead>
                <tr>
                  <th>Stage</th>
                  <th>Group</th>
                  <th className={kit.num}>Students</th>
                  <th className={kit.num}>Selected</th>
                  <th className={kit.num}>vs best group</th>
                </tr>
              </thead>
              <tbody>
                {flags.map((f, i) => (
                  <tr key={i}>
                    <td className={kit.nowrap}>{f.stage}</td>
                    <td>
                      {f.group}
                      <span className={kit.sub}>{f.attribute}</span>
                    </td>
                    <td className={kit.num}>{f.n}</td>
                    <td className={kit.num}>{pct(f.rate)}</td>
                    <td className={kit.num}>{pct(f.impactRatio)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {a.type === "eligibility_override" && (
        <>
          <dl className={kit.facts}>
            <dt>Drive</dt>
            <dd>{lk?.drives.get(String(p.drive_id)) ?? "–"}</dd>
            <dt>Rule</dt>
            <dd>Version {String(p.rule_version ?? "–")}</dd>
          </dl>
          <h3 className={kit.panelSub}>Why the HOD is asking</h3>
          <p className={kit.quote}>{String(p.reason ?? "No reason given.")}</p>
          <div style={{ marginTop: 16 }}>
            <Notice kind="info">
              Approving records that you agree. It doesn&apos;t change eligibility by itself: the student&apos;s appeal in{" "}
              <Link href="/officer/appeals" className={ui.textLink}>
                Appeals
              </Link>{" "}
              is where the decision is changed.
            </Notice>
          </div>
        </>
      )}

      {a.type === "slot_allocation" && (
        <>
          <dl className={kit.facts}>
            <dt>Company</dt>
            <dd>{lk?.companies.get(String(p.company_id)) ?? "–"}</dd>
            <dt>When</dt>
            <dd>{approvalSummary({ ...a, payload: { slot: p.slot } }) || "–"}</dd>
            <dt>Where</dt>
            <dd>{String(p.venue ?? "–")}</dd>
          </dl>
          {typeof p.note === "string" && (
            <>
              <h3 className={kit.panelSub}>Scheduler&apos;s note</h3>
              <p className={kit.quote}>{p.note}</p>
            </>
          )}
          <div style={{ marginTop: 16 }}>
            <Notice kind="info">Approving records the slot. Sending the calendar invite to the company comes in a later update.</Notice>
          </div>
        </>
      )}

      {typeof p.method === "string" && <p className={kit.lead} style={{ fontSize: 13.5 }}>Method: {p.method}.</p>}

      <p className={kit.decideRow} style={{ marginTop: 16, gap: "8px 20px" }}>
        {typeof p.drive_id === "string" && (
          <Link href={`/officer/drives/${p.drive_id}`} className={ui.textLink}>
            Open the drive
          </Link>
        )}
        {a.type === "fairness_review" && typeof p.drive_id === "string" && (
          <Link href={`/officer/fairness?drive=${p.drive_id}`} className={ui.textLink}>
            See the full fairness check
          </Link>
        )}
        {a.type === "risk_flag" && (
          <Link href="/officer/risk" className={ui.textLink}>
            See every score
          </Link>
        )}
      </p>

      {pending ? (
        <div className={kit.decide}>
          <label className={ui.label} htmlFor="decision-note">
            Note for the audit log <span className={kit.muted}>(optional)</span>
          </label>
          <textarea
            id="decision-note"
            className={kit.textarea}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={1000}
            placeholder={a.type === "fairness_review" ? "What you checked and what you'll do" : "Why you approved or rejected this"}
          />
          {error && <Notice kind="alert">{error}</Notice>}
          <div className={kit.decideRow}>
            <button type="button" className={`${ui.btn} ${ui.primary}`} onClick={() => decide("approved")} disabled={!!busy || (list.length > 0 && kept.size === 0)}>
              {busy === "approved" ? "Saving…" : approveLabel(a.type, kept.size, edited)}
            </button>
            <button type="button" className={`${ui.btn} ${ui.ghost} ${kit.danger}`} onClick={() => decide("rejected")} disabled={!!busy}>
              {busy === "rejected" ? "Saving…" : a.type === "fairness_review" ? "Dismiss" : "Reject"}
            </button>
          </div>
        </div>
      ) : (
        <div className={kit.decide}>
          <p>
            <strong>{STATUS_LABEL[a.status as Status] ?? a.status}</strong> on {fmtDate(a.decided_at)}.
          </p>
          {a.note && <p className={kit.quote}>{a.note}</p>}
        </div>
      )}
    </>
  );
}

const RELEASE_EFFECT: Record<Decision, string> = {
  shortlist: "Releasing moves them to Shortlisted and tells them.",
  test: "Releasing moves them to the test round and tells them.",
  interview: "Releasing moves them to the interview round and tells them.",
  reject: "Releasing tells them they were not selected for this drive.",
  offer: "Releasing records the offers and tells the students, who can accept or decline.",
};

/** A company's own decision: the office checks it, then releases it as it is or sends it back with a reason. It can't change the names. */
function CompanyDecision({ a, onDecided }: { a: Approval; onDecided: (msg: string) => void }) {
  const p = a.payload;
  const decision = decisionOf(p);
  const students = (Array.isArray(p.students) ? p.students : []) as Person[];
  const checks = (p.checks ?? {}) as { notEligible?: string[]; alreadyPlaced?: string[] };
  const [notEligible, placed] = [new Set(checks.notEligible), new Set(checks.alreadyPlaced)];
  const company = typeof p.company === "string" ? p.company : "the company";
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const plural = (n: number) => `${n} student${n === 1 ? "" : "s"}`;

  async function decide(d: "approved" | "rejected") {
    if (d === "rejected" && !note.trim()) return setError("Write a reason first. The recruiter sees it.");
    setBusy(d);
    setError(null);
    try {
      const r = await api<{ result?: { moved?: number; shortlisted?: number } }>(`/api/approvals/${a.id}/decide`, { method: "POST", body: { decision: d, note: note.trim() || undefined } });
      onDecided(
        d === "rejected"
          ? `Sent back to ${company} with your reason. No student was told.`
          : `Released: ${plural(r.result?.moved ?? r.result?.shortlisted ?? students.length)} updated and told.`,
      );
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <p className={kit.lead}>
        {company} picked these students. {RELEASE_EFFECT[decision]} Who is picked is the company&apos;s decision, so the list can&apos;t be edited here.
      </p>
      {typeof p.ctc_lpa === "number" && (
        <dl className={kit.facts}>
          <dt>Package</dt>
          <dd>₹{p.ctc_lpa} LPA</dd>
        </dl>
      )}
      {typeof p.note === "string" && p.note && (
        <>
          <h3 className={kit.panelSub}>The recruiter&apos;s note</h3>
          <p className={kit.quote}>{p.note}</p>
        </>
      )}
      {a.status === "pending" && decision !== "reject" && notEligible.size + placed.size > 0 && (
        <div style={{ marginTop: 14 }}>
          <Notice kind="alert">
            {[notEligible.size ? `${plural(notEligible.size)} no longer eligible under the current rule` : null, placed.size ? `${plural(placed.size)} already accepted another offer` : null].filter(Boolean).join(", and ")}. If your
            policy doesn&apos;t allow that, send the list back and say who.
          </Notice>
        </div>
      )}
      <h3 className={kit.panelSub}>Students ({students.length})</h3>
      <ul className={`${kit.pick} ${kit.readOnly}`}>
        {students.map((x) => (
          <li key={x.id}>
            <label>
              <span className={kit.pickName}>{x.name}</span>
              {x.score !== undefined && <ScoreBar score={x.score} />}
              <span className={kit.pickWhy}>
                {[...(x.reasons ?? []), ...(notEligible.has(x.id) ? ["No longer eligible"] : []), ...(placed.has(x.id) ? ["Already accepted another offer"] : [])].join(". ")}
              </span>
            </label>
          </li>
        ))}
      </ul>
      {typeof p.drive_id === "string" && (
        <p className={kit.decideRow} style={{ marginTop: 16 }}>
          <Link href={`/officer/drives/${p.drive_id}`} className={ui.textLink}>
            Open the drive
          </Link>
        </p>
      )}
      {a.status === "pending" ? (
        <div className={kit.decide}>
          <label className={ui.label} htmlFor="company-note">
            Note <span className={kit.muted}>(needed to send it back; the recruiter sees it)</span>
          </label>
          <textarea id="company-note" className={kit.textarea} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
          {error && <Notice kind="alert">{error}</Notice>}
          <div className={kit.decideRow}>
            <button type="button" className={`${ui.btn} ${ui.primary}`} onClick={() => decide("approved")} disabled={!!busy}>
              {busy === "approved" ? "Releasing…" : `Release to ${plural(students.length)}`}
            </button>
            <button type="button" className={`${ui.btn} ${ui.ghost} ${kit.danger}`} onClick={() => decide("rejected")} disabled={!!busy}>
              {busy === "rejected" ? "Sending…" : "Send back"}
            </button>
          </div>
        </div>
      ) : (
        <div className={kit.decide}>
          <p>
            <strong>{a.status === "rejected" ? "Sent back" : "Released"}</strong> on {fmtDate(a.decided_at)}.
          </p>
          {a.note && <p className={kit.quote}>{a.note}</p>}
        </div>
      )}
    </>
  );
}

function approveLabel(type: string, n: number, edited: boolean) {
  if (type === "shortlist") return `Shortlist ${n} student${n === 1 ? "" : "s"}${edited ? " (edited)" : ""}`;
  if (type === "risk_flag") return `Flag ${n} student${n === 1 ? "" : "s"} for mentoring`;
  if (type === "fairness_review") return "Acknowledge";
  return "Approve";
}

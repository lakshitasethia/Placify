"use client";
// One drive for the recruiter, who decides here: shortlist, rounds, not selected, offers. Each list goes to the college to release to students.
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { api, errorText, useApi } from "@/components/api-client";
import s from "@/app/officer/drives/[id]/drive.module.css";
import { DRIVE_STATUS, kit, ScoreBar, SidePanel } from "@/components/officer/kit";
import StudentProfile from "@/components/recruiter/profile";
import r from "@/components/recruiter/recruiter.module.css";
import type { Applicant, RecruiterDrive } from "@/components/recruiter/types";
import { canMove, DECISION_LABEL, DECISIONS, type Decision } from "@/lib/engines/decisions";
import { STAGE_LABEL } from "@/components/student/labels";
import { fmtDate, fmtWeekday, Loader, Notice, ui, useDialog } from "@/components/student/ui";

type Msg = { kind: "success" | "alert"; text: string };
const SENT_STATUS: Record<string, string> = { pending: "Waiting for the college", approved: "Released to students", rejected: "Sent back", overridden: "Released with changes" };
const STAGE_FILTERS = ["all", "applied", "shortlisted", "test", "interview", "offer", "rejected"] as const;
type StageFilter = (typeof STAGE_FILTERS)[number];
/** What the student sees once the college releases the list. */
const EFFECT: Record<Decision, string> = {
  shortlist: "they are told they made the shortlist.",
  test: "they are told they have moved to the test round.",
  interview: "they are told they have moved to the interview round.",
  reject: "they are told they were not selected for this drive.",
  offer: "each one gets an offer with this package, to accept or decline.",
};
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export default function DriveView() {
  const { id } = useParams<{ id: string }>();
  const q = useApi<RecruiterDrive>(`/api/recruiter/drives/${id}`);
  return (
    <>
      <Link href="/recruiter" className={s.back}>
        Your drives
      </Link>
      <Loader q={q} label="Loading the drive…">
        {(d) => <Drive d={d} reload={q.reload} />}
      </Loader>
    </>
  );
}

function Drive({ d, reload }: { d: RecruiterDrive; reload: () => void }) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg | null>(null);
  const [filter, setFilter] = useState<StageFilter>("all");
  const [decision, setDecision] = useState<Decision>("shortlist");
  const send = useDialog();
  const jd = useDialog();
  const closed = d.status === "completed";
  const open = d.applicants.find((a) => a.application_id === openId) ?? null;
  const active = d.applicants.filter((a) => a.stage !== "withdrawn");
  const count = (f: StageFilter) => (f === "all" ? active.length : active.filter((a) => a.stage === f).length);
  const rows = filter === "all" ? active : active.filter((a) => a.stage === filter);
  // Offered and rejected students are done; anyone in a list the college hasn't answered yet has to wait for it.
  const movable = (a: Applicant) => !closed && !a.waiting && canMove("reject", a.stage);
  const pickable = rows.filter(movable);
  const allPicked = pickable.length > 0 && pickable.every((a) => picked.has(a.student_id));
  const chosen = d.applicants.filter((a) => picked.has(a.student_id));
  const best = d.applicants.filter((a) => a.stage === "applied" && movable(a) && (a.match?.score ?? 0) > 0).slice(0, 10); // already sorted by match
  const showFilter = (f: StageFilter) => {
    setFilter(f);
    setPicked(new Set());
  };
  const toggle = (id: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (!n.delete(id)) n.add(id);
      return n;
    });
  const steps = [
    { label: "Applied", n: d.funnel.applied },
    { label: "Shortlisted", n: d.funnel.shortlisted },
    { label: "Interviewed", n: d.funnel.interviewed },
    { label: "Offered", n: d.funnel.offered },
  ];

  return (
    <>
      <header>
        <div className={s.headTop}>
          <div>
            <p className={s.company}>{d.college}</p>
            <h1 className={s.title}>{d.role ?? d.title}</h1>
            <p className={s.meta}>
              <span className={`${kit.status} ${kit[`status_${d.status}`] ?? ""}`}>{DRIVE_STATUS[d.status ?? ""] ?? d.status}</span>
              <span>{fmtWeekday(d.drive_date)}</span>
              {d.ctc_lpa ? <span>₹{d.ctc_lpa} LPA</span> : null}
              {d.rounds?.length ? <span>{d.rounds.map((x) => x.name).join(", ")}</span> : null}
            </p>
            {d.skills.length > 0 && <p className={s.footnote}>Asks for {d.skills.map((k) => k.name).join(", ")}.</p>}
          </div>
          {!closed && (
            <div className={s.headActions}>
              <button type="button" className={`${ui.btn} ${ui.ghost}`} onClick={() => jd.current?.showModal()}>
                Send a job description
              </button>
            </div>
          )}
        </div>
        <ol className={s.funnel} aria-label="Funnel">
          {steps.map((st, i) => (
            <li key={st.label}>
              <span className={s.funnelN}>{st.n}</span>
              <span className={s.funnelLabel}>{st.label}</span>
              <span className={s.funnelHint}>{i > 0 && steps[i - 1].n > 0 ? `${Math.round((st.n / steps[i - 1].n) * 100)}% of ${steps[i - 1].label.toLowerCase()}` : "\u00a0"}</span>
            </li>
          ))}
        </ol>
      </header>

      {msg && (
        <div style={{ marginTop: 18 }}>
          <Notice kind={msg.kind}>{msg.text}</Notice>
        </div>
      )}

      {d.sent.length > 0 && (
        <section className={kit.section} aria-labelledby="sent-title">
          <div className={kit.sectionHead}>
            <h2 id="sent-title" className={kit.h2}>
              Decisions you sent
            </h2>
          </div>
          <div className={kit.tableWrap}>
            <table className={kit.table}>
              <thead>
                <tr>
                  <th>Sent</th>
                  <th>Decision</th>
                  <th className={kit.num}>Students</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {d.sent.map((x) => (
                  <tr key={x.id}>
                    <td className={kit.nowrap}>{fmtDate(x.created_at)}</td>
                    <td>
                      {DECISION_LABEL[x.decision]}
                      {(x.ctc_lpa || !x.mine) && <span className={kit.sub}>{[x.ctc_lpa ? `₹${x.ctc_lpa} LPA` : null, x.mine ? null : "sent by a colleague"].filter(Boolean).join(", ")}</span>}
                    </td>
                    <td className={kit.num}>{x.students}</td>
                    <td>
                      {SENT_STATUS[x.status] ?? x.status}
                      {x.decided_at && <span className={kit.sub}>{fmtDate(x.decided_at)}</span>}
                      {x.reason && <p className={r.reason}>The college said: {x.reason}</p>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className={kit.section} aria-labelledby="applicants-title">
        <div className={kit.sectionHead}>
          <h2 id="applicants-title" className={kit.h2}>
            Applicants
          </h2>
        </div>
        {active.length > 0 && (
          <div className={kit.toolbar}>
            <div className={s.stageFilter} role="group" aria-label="Filter by stage">
              {STAGE_FILTERS.map((f) => (
                <button key={f} type="button" className={f === filter ? s.chipOn : s.chip} onClick={() => showFilter(f)} aria-pressed={f === filter}>
                  {f === "all" ? "All" : STAGE_LABEL[f]} <span>{count(f)}</span>
                </button>
              ))}
            </div>
            {best.length > 1 && (
              <button
                type="button"
                className={`${ui.btn} ${ui.gold}`}
                onClick={() => {
                  setFilter("applied");
                  setPicked(new Set(best.map((a) => a.student_id)));
                }}
              >
                Tick the {best.length} best matches
              </button>
            )}
          </div>
        )}
        {active.length === 0 ? (
          <div className={ui.empty}>
            <strong>{d.notShared ? "No profiles shared with you yet" : "No applications yet"}</strong>
            {d.notShared ? `${plural(d.notShared, "student")} applied but ${d.notShared === 1 ? "hasn't" : "haven't"} agreed to share a profile with your company.` : "Students appear here as they apply."}
          </div>
        ) : rows.length === 0 ? (
          <div className={ui.empty}>
            <strong>Nobody at this stage</strong>
            Pick another stage above.
          </div>
        ) : (
          <div className={kit.tableWrap}>
            <table className={kit.table}>
              <thead>
                <tr>
                  {pickable.length > 0 && (
                    <th style={{ width: 40 }}>
                      <input type="checkbox" className={kit.check} aria-label="Select all shown" checked={allPicked} onChange={() => setPicked(allPicked ? new Set() : new Set(pickable.map((a) => a.student_id)))} />
                    </th>
                  )}
                  <th>Student</th>
                  <th>Match</th>
                  <th>Why</th>
                  <th>Stage</th>
                  <th>Your last rating</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => (
                  <tr key={a.application_id} data-click aria-selected={picked.has(a.student_id)} onClick={() => setOpenId(a.application_id)}>
                    {pickable.length > 0 && (
                      <td onClick={(e) => e.stopPropagation()}>
                        {movable(a) && <input type="checkbox" className={kit.check} aria-label={`Select ${a.name}`} checked={picked.has(a.student_id)} onChange={() => toggle(a.student_id)} />}
                      </td>
                    )}
                    <td>
                      <button type="button" className={kit.rowLink} onClick={() => setOpenId(a.application_id)}>
                        {a.name}
                      </button>
                      <span className={kit.sub}>{[a.branch, a.batch, a.cgpa !== null ? `CGPA ${a.cgpa}` : null].filter(Boolean).join(", ")}</span>
                    </td>
                    <td>
                      <ScoreBar score={a.match?.score} />
                    </td>
                    <td className={r.whyCell}>{a.match?.why ?? "–"}</td>
                    <td className={kit.nowrap}>
                      <span className={`${s.stage} ${s[`stage_${a.stage}`] ?? ""}`}>{STAGE_LABEL[a.stage] ?? a.stage}</span>
                      {a.waiting && <span className={kit.sub}>{DECISION_LABEL[a.waiting]}: with the college</span>}
                      {a.offer && <span className={kit.sub}>{[a.offer.ctc_lpa ? `₹${a.offer.ctc_lpa} LPA` : null, a.offer.accepted === null ? "no answer yet" : a.offer.accepted ? "accepted" : "declined"].filter(Boolean).join(", ")}</span>}
                    </td>
                    <td className={kit.nowrap}>
                      {a.feedback[0] ? (
                        <>
                          {a.feedback[0].rating} out of 5<span className={kit.sub}>{a.feedback[0].round}</span>
                        </>
                      ) : (
                        <span className={kit.muted}>Not rated</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className={s.footnote}>
          {d.applicants.length > 0 && d.notShared > 0 && `${plural(d.notShared, "more student")} applied but ${d.notShared === 1 ? "hasn't" : "haven't"} agreed to share a profile with your company. `}
          Match is the share of the job&apos;s skills a student has proved. Gender, category, age and contact details are never shown or used.
        </p>
      </section>

      {picked.size > 0 && (
        <div className={kit.bulk} role="region" aria-label="Selected students">
          <strong>{picked.size} selected</strong>
          {DECISIONS.filter((x) => chosen.every((a) => canMove(x, a.stage))).map((x) => (
            <button
              key={x}
              type="button"
              className={kit.bulkBtn}
              onClick={() => {
                setDecision(x);
                send.current?.showModal();
              }}
            >
              {x === "offer" ? "Make offers" : DECISION_LABEL[x]}
            </button>
          ))}
          <button type="button" className={kit.bulkBtn} onClick={() => setPicked(new Set())}>
            Clear
          </button>
        </div>
      )}
      <dialog ref={send} className={ui.modal} aria-labelledby="send-title">
        <SendForm
          drive={d}
          decision={decision}
          people={chosen}
          onCancel={() => send.current?.close()}
          onDone={(text) => {
            send.current?.close();
            setPicked(new Set());
            setMsg({ kind: "success", text });
            reload();
          }}
        />
      </dialog>
      <dialog ref={jd} className={ui.modal} aria-labelledby="jd-title">
        <JdForm
          drive={d}
          onCancel={() => jd.current?.close()}
          onDone={(text) => {
            jd.current?.close();
            setMsg({ kind: "success", text });
          }}
        />
      </dialog>
      <SidePanel open={!!open} onClose={() => setOpenId(null)} kicker={open ? STAGE_LABEL[open.stage] ?? open.stage : ""} title={open?.name ?? "Student"}>
        {open && (
          <>
            <StudentProfile id={open.student_id} />
            <Ratings key={open.application_id} a={open} rounds={d.rounds?.map((x) => x.name) ?? []} onSaved={reload} />
          </>
        )}
      </SidePanel>
    </>
  );
}

function SendForm({ drive, decision, people, onCancel, onDone }: { drive: RecruiterDrive; decision: Decision; people: Applicant[]; onCancel: () => void; onDone: (text: string) => void }) {
  const [note, setNote] = useState("");
  const [ctc, setCtc] = useState(drive.ctc_lpa ? String(drive.ctc_lpa) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ proposed: string[] }>(`/api/recruiter/drives/${drive.id}/decisions`, {
        method: "POST",
        body: { decision, student_ids: people.map((a) => a.student_id), ...(decision === "offer" ? { ctc_lpa: Number(ctc) } : {}), ...(note.trim() ? { note: note.trim() } : {}) },
      });
      setNote("");
      onDone(`${DECISION_LABEL[decision]}: ${plural(res.proposed.length, "student")} sent to ${drive.college}. Students hear about it once the college releases it.`);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className={ui.modalBody} onSubmit={send}>
      <h2 id="send-title" className={ui.modalTitle}>
        {DECISION_LABEL[decision]}: {plural(people.length, "student")}
      </h2>
      <p className={r.names}>{people.map((a) => a.name).join(", ")}</p>
      <p className={ui.hint}>
        Once the placement office releases this, {EFFECT[decision]} The office can send the list back with a reason, but it can&apos;t change who you picked.
      </p>
      {decision === "offer" && (
        <div className={ui.field}>
          <label className={ui.label} htmlFor="send-ctc">
            Package (₹ LPA)
          </label>
          <input id="send-ctc" className={ui.input} style={{ width: 140 }} type="number" min="0.5" max="200" step="0.1" value={ctc} onChange={(e) => setCtc(e.target.value)} required />
        </div>
      )}
      <div className={ui.field}>
        <label className={ui.label} htmlFor="send-note">
          Note for the placement office <span className={kit.muted}>(optional)</span>
        </label>
        <textarea id="send-note" className={kit.textarea} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
      </div>
      {error && <Notice kind="alert">{error}</Notice>}
      <div className={ui.modalActions}>
        <button type="button" className={`${ui.btn} ${ui.ghost}`} onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className={`${ui.btn} ${ui.primary}`} disabled={busy || (decision === "offer" && !ctc)}>
          {busy ? "Sending…" : "Send to the college"}
        </button>
      </div>
    </form>
  );
}

function JdForm({ drive, onCancel, onDone }: { drive: RecruiterDrive; onCancel: () => void; onDone: (text: string) => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { jd } = await api<{ jd: { extracted: { skills: unknown[] } } }>(`/api/recruiter/drives/${drive.id}/requirements`, { method: "POST", body: { text: text.trim() } });
      setText("");
      onDone(`Job description sent to ${drive.college}. We found ${plural(jd.extracted.skills.length, "skill")} in it; the college decides whether it replaces the current one.`);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className={ui.modalBody} onSubmit={send}>
      <h2 id="jd-title" className={ui.modalTitle}>
        Send a job description
      </h2>
      <p className={ui.hint}>Paste the full text. We pick out the skills, package and rounds, and the college reviews it.</p>
      <div className={ui.field}>
        <label className={ui.label} htmlFor="jd-text">
          Job description
        </label>
        <textarea id="jd-text" className={kit.textarea} style={{ minHeight: 220 }} value={text} onChange={(e) => setText(e.target.value)} required minLength={50} maxLength={50000} />
      </div>
      {error && <Notice kind="alert">{error}</Notice>}
      <div className={ui.modalActions}>
        <button type="button" className={`${ui.btn} ${ui.ghost}`} onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className={`${ui.btn} ${ui.primary}`} disabled={busy || text.trim().length < 50}>
          {busy ? "Reading it…" : "Send to the college"}
        </button>
      </div>
    </form>
  );
}

function Ratings({ a, rounds, onSaved }: { a: Applicant; rounds: string[]; onSaved: () => void }) {
  const options = rounds.length ? rounds : ["Interview"];
  const [round, setRound] = useState(options[0]);
  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!rating) return setError("Pick a score from 1 to 5.");
    setBusy(true);
    setError(null);
    try {
      await api(`/api/recruiter/applications/${a.application_id}/feedback`, { method: "POST", body: { round, rating, ...(comment.trim() ? { comment: comment.trim() } : {}) } });
      setRating(null);
      setComment("");
      onSaved();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h3 className={kit.panelSub}>Your ratings</h3>
      {a.feedback.length > 0 && (
        <ul className={r.ratings}>
          {a.feedback.map((f) => (
            <li key={f.created_at as string}>
              <strong>{f.rating} out of 5</strong>, {f.round}, {fmtDate(f.created_at as string)}
              {f.comment && <p>{f.comment}</p>}
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={save}>
        <label className={ui.label} htmlFor="rt-round">
          Round
        </label>
        <select id="rt-round" className={kit.select} style={{ display: "block", margin: "6px 0 14px" }} value={round} onChange={(e) => setRound(e.target.value)}>
          {options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
        <fieldset className={r.score}>
          <legend className={ui.label} style={{ marginBottom: 6 }}>
            Score out of 5
          </legend>
          {[1, 2, 3, 4, 5].map((v) => (
            <label key={v}>
              <input type="radio" name="rating" value={v} checked={rating === v} onChange={() => setRating(v)} />
              {v}
            </label>
          ))}
        </fieldset>
        <label className={ui.label} htmlFor="rt-comment">
          Comment for the college <span className={kit.muted}>(optional)</span>
        </label>
        <textarea id="rt-comment" className={kit.textarea} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} />
        {error && <Notice kind="alert">{error}</Notice>}
        <div className={kit.decideRow} style={{ marginTop: 12 }}>
          <button type="submit" className={`${ui.btn} ${ui.primary}`} disabled={busy}>
            {busy ? "Saving…" : "Save rating"}
          </button>
        </div>
      </form>
    </>
  );
}

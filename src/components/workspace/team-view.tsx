"use client";
// The logins this person manages: HODs for a T&P officer, officers too for a college admin, college admins for
// the university. Invite, resend an invite, switch a login off or on.
import { useState } from "react";
import { api, errorText, useApi } from "@/components/api-client";
import { Plus } from "@/components/icons";
import { kit } from "@/components/officer/kit";
import { Loader, Notice, PageHeader, ui, useDialog } from "@/components/student/ui";
import type { Member } from "@/lib/team";
import { BRANCHES, ROLE_LABEL, type Role } from "@/types/roles";
import t from "./team.module.css";

type Team = { members: Member[]; canInvite: Role[]; colleges: { id: string; name: string }[] };
type Msg = { kind: "success" | "alert" | "info"; text: string };
type Mail = { status: string };

const CAN: Partial<Record<Role, string>> = {
  college_admin: "Everything in their college, including adding T&P officers.",
  officer: "Everything in the placement office: companies, drives, eligibility, approvals, and adding HODs.",
  dept_coord: "Their own department's students only. Decides evidence, marks, appeals and edit requests, and mentors them.",
};
const STATUS: Record<Member["status"], string> = { active: "Active", invited: "Invite not accepted", off: "Switched off" };
const mailed = (m: Mail) => m.status === "sent" || m.status === "queued";

export default function TeamView({ title, lede }: { title: string; lede: string }) {
  const q = useApi<Team>("/api/admin/users");
  const dialog = useDialog();
  const [form, setForm] = useState(0); // a fresh form each time it opens
  const [msg, setMsg] = useState<Msg | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function act(m: Member, what: "resend" | "off" | "on") {
    setBusy(m.id);
    setMsg(null);
    const name = m.full_name ?? m.email ?? "This person";
    try {
      if (what === "resend") {
        const { mail } = await api<{ mail: Mail }>(`/api/admin/users/${m.id}/invite`, { method: "POST" });
        setMsg(mailed(mail) ? { kind: "success", text: `New invite sent to ${m.email}. The old link no longer works.` } : { kind: "alert", text: `The invite to ${m.email} couldn't be emailed. Try again in a while.` });
      } else {
        await api(`/api/admin/users/${m.id}`, { method: "PATCH", body: { active: what === "on" } });
        setMsg({ kind: "success", text: what === "on" ? `${name} can log in again.` : `${name} has been signed out and can't log in.` });
      }
      q.reload();
    } catch (e) {
      setMsg({ kind: "alert", text: errorText(e) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageHeader
        title={title}
        lede={lede}
        actions={
          <button type="button" className={`${ui.btn} ${ui.primary}`} disabled={!q.data} onClick={() => { setForm((n) => n + 1); dialog.current?.showModal(); }}>
            <Plus size={16} /> Invite someone
          </button>
        }
      />
      {msg && (
        <div style={{ marginBottom: 16 }}>
          <Notice kind={msg.kind}>{msg.text}</Notice>
        </div>
      )}
      <Loader q={q} label="Loading the team…">
        {({ members, canInvite, colleges }) => (
          <>
            {members.length === 0 ? (
              <div className={ui.empty}>
                <strong>Nobody here yet</strong>
                Invite someone and they&apos;ll get an email to set their password.
              </div>
            ) : (
              <div className={kit.tableWrap}>
                <table className={kit.table}>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Role</th>
                      {colleges.length > 0 && <th>College</th>}
                      <th>Login</th>
                      <th>
                        <span className={t.srOnly}>Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {members.map((m) => (
                      <tr key={m.id}>
                        <td>
                          <strong className={t.name}>{m.full_name ?? "–"}</strong>
                          <span className={kit.sub}>{m.email}</span>
                        </td>
                        <td>{[ROLE_LABEL[m.role], m.dept].filter(Boolean).join(", ")}</td>
                        {colleges.length > 0 && <td>{m.college}</td>}
                        <td>
                          <span className={`${kit.status} ${m.status === "active" ? kit.status_open : m.status === "invited" ? kit.status_scheduled : ""}`}>{STATUS[m.status]}</span>
                        </td>
                        <td className={t.actions}>
                          {m.manageable && m.status === "invited" && (
                            <button type="button" className={ui.textLink} onClick={() => act(m, "resend")} disabled={busy === m.id}>
                              Resend invite
                            </button>
                          )}
                          {m.manageable && (
                            <button type="button" className={ui.textLink} onClick={() => act(m, m.status === "off" ? "on" : "off")} disabled={busy === m.id}>
                              {m.status === "off" ? "Switch on" : "Switch off"}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <dialog ref={dialog} className={ui.modal} aria-labelledby="invite-title">
              <InviteForm
                key={form}
                roles={canInvite}
                colleges={colleges}
                onCancel={() => dialog.current?.close()}
                onDone={(m) => {
                  dialog.current?.close();
                  setMsg(m);
                  q.reload();
                }}
              />
            </dialog>
          </>
        )}
      </Loader>
    </>
  );
}

function InviteForm({ roles, colleges, onCancel, onDone }: { roles: Role[]; colleges: Team["colleges"]; onCancel: () => void; onDone: (m: Msg) => void }) {
  const [role, setRole] = useState<Role>(roles[0]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [dept, setDept] = useState("");
  const [college, setCollege] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { mail } = await api<{ mail: Mail }>("/api/admin/users/invite", {
        method: "POST",
        body: { email: email.trim(), full_name: name.trim(), role, ...(role === "dept_coord" ? { dept } : {}), ...(college ? { college_id: college } : {}) },
      });
      onDone(mailed(mail)
        ? { kind: "success", text: `Invite sent to ${email.trim()}. They set a password from the link in it.` }
        : { kind: "alert", text: `The login for ${email.trim()} is ready, but the invite couldn't be emailed. Use Resend invite to try again.` });
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <form className={ui.modalBody} onSubmit={send}>
      <h2 id="invite-title" className={ui.modalTitle}>
        Invite someone
      </h2>
      {roles.length > 1 ? (
        <fieldset className={t.roles}>
          <legend className={ui.label}>What will they do?</legend>
          {roles.map((r) => (
            <label key={r} className={r === role ? t.roleOn : t.role}>
              <input type="radio" name="role" checked={r === role} onChange={() => setRole(r)} />
              <span>
                <strong>{ROLE_LABEL[r]}</strong>
                <span>{CAN[r]}</span>
              </span>
            </label>
          ))}
        </fieldset>
      ) : (
        <p className={ui.hint}>
          {ROLE_LABEL[role]}. {CAN[role]}
        </p>
      )}
      {colleges.length > 0 && (
        <div className={ui.field}>
          <label className={ui.label} htmlFor="iv-college">
            College
          </label>
          <select id="iv-college" className={kit.select} value={college} onChange={(e) => setCollege(e.target.value)} required>
            <option value="">Choose a college</option>
            {colleges.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      )}
      {role === "dept_coord" && (
        <div className={ui.field}>
          <label className={ui.label} htmlFor="iv-dept">
            Department
          </label>
          <select id="iv-dept" className={kit.select} value={dept} onChange={(e) => setDept(e.target.value)} required>
            <option value="">Choose a department</option>
            {BRANCHES.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
        </div>
      )}
      <div className={ui.field}>
        <label className={ui.label} htmlFor="iv-name">
          Full name
        </label>
        <input id="iv-name" className={ui.input} value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={100} />
      </div>
      <div className={ui.field}>
        <label className={ui.label} htmlFor="iv-email">
          Email
        </label>
        <input id="iv-email" type="email" className={ui.input} value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={200} />
      </div>
      {error && <Notice kind="alert">{error}</Notice>}
      <div className={ui.modalActions}>
        <button type="button" className={`${ui.btn} ${ui.ghost}`} onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className={`${ui.btn} ${ui.primary}`} disabled={busy}>
          {busy ? "Sending…" : "Send invite"}
        </button>
      </div>
    </form>
  );
}

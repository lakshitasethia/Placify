"use client";
// Supabase password sign-in in the browser (same as the /dev harness), then GET /api/me to route by role.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, errorText } from "@/components/api-client";
import { STAFF_ROLES } from "@/types/roles";
import type { Me } from "@/components/student/types";
import { PREVIEW } from "@/components/preview/flag";
import s from "./auth.module.css";
import { supabaseBrowser } from "./supabase-browser";

// Demo accounts. A button fills the email and a stand-in password (shown as dots); Log in with those untouched signs in
// through POST /api/auth/demo-login, which holds the real list (src/app/api/auth/demo-login/route.ts). The emails here
// are for display only.
const DEMO = [
  { label: "Student", account: "student", email: "akarshaksingh@gmail.com" },
  { label: "T&P officer", account: "officer", email: "officer@sie.demo" },
  { label: "Recruiter", account: "recruiter", email: "recruiter@nimbus.demo" },
  { label: "University admin", account: "university", email: "univ@mtu.demo" },
] as const;
type Demo = (typeof DEMO)[number];
const DEMO_FILL = "placify-demo-account"; // not a password: only marks the field as demo-filled

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Where a signed-in user belongs: ?next= if it's inside their own workspace (same-origin, like /auth/callback's safeNext), else its home. */
function workspaceFor(role: string): string | null {
  const home = role === "student" ? "/student" : STAFF_ROLES.includes(role) ? "/officer" : null;
  const next = new URLSearchParams(window.location.search).get("next");
  return home && next && /^\/(?![/\\])/.test(next) && next.startsWith(home) ? next : home;
}

export default function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submitRef = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  // Demo-filled and untouched: Log in uses the demo sign-in instead of the password.
  const demo = password === DEMO_FILL ? DEMO.find((d) => d.email === email.trim()) : undefined;
  const confirmed = useSearchParams().has("confirmed");

  // The confirmation link lands here with one-time tokens in the URL fragment: drop them from the address bar.
  useEffect(() => {
    if (window.location.hash.includes("access_token") || window.location.hash.includes("error")) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }, []);

  // The installed app opens here: someone already signed in goes straight on. Plain fetch, because api() reloads this page on a 401.
  useEffect(() => {
    if (PREVIEW) return;
    void (async () => {
      const { data } = await supabaseBrowser().auth.getSession();
      if (!data.session) return;
      const res = await fetch("/api/me");
      const home = res.ok ? workspaceFor(((await res.json()) as { data: Me }).data.role) : null;
      if (home) router.replace(home);
    })().catch(() => {}); // offline or signed out: the form stays
  }, [router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    if (demo) return demoLogin(demo);
    if (!EMAIL.test(email.trim()) || !password) {
      setError("Enter a valid email and your password.");
      return;
    }
    setError(null);
    setBusy(true);
    if (PREVIEW) {
      router.replace("/student"); // preview: any email and password opens Rahul's sample workspace
      return;
    }
    try {
      const supabase = supabaseBrowser();
      const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (authError) {
        setError(
          authError.message === "Invalid login credentials"
            ? "That email and password don't match an account."
            : /not confirmed/i.test(authError.message)
              ? "Confirm your email first: open the link we sent when you signed up."
              : authError.message,
        );
        return;
      }
      await goHome(email);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  /** After a sign-in: open the user's workspace, or explain that this role has none yet. */
  async function goHome(who: string) {
    const me = await api<Me>("/api/me");
    const home = workspaceFor(me.role);
    if (home) {
      router.replace(home);
      return;
    }
    await supabaseBrowser().auth.signOut();
    setNotice(`${me.profile.full_name ?? who} is a ${me.role.replace("_", " ")} account. Only the student and placement office workspaces are built so far.`);
  }

  /** Fill the form with a demo account and move focus to Log in. */
  function fillDemo(d: Demo) {
    setEmail(d.email);
    setPassword(DEMO_FILL);
    setError(null);
    setNotice(null);
    submitRef.current?.focus();
  }

  async function demoLogin({ account, label }: Demo) {
    setError(null);
    setNotice(null);
    setBusy(true);
    if (PREVIEW) {
      router.replace("/student");
      return;
    }
    try {
      const { token_hash } = await api<{ token_hash: string }>("/api/auth/demo-login", { method: "POST", body: { account } });
      const { error: otpError } = await supabaseBrowser().auth.verifyOtp({ type: "magiclink", token_hash });
      if (otpError) {
        setError(`Couldn't open the ${label} demo account: ${otpError.message}`);
        return;
      }
      await goHome(label);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1 className={s.title}>Log in</h1>
      <p className={s.lede}>Students, T&amp;P officers, HODs and recruiters all sign in here.</p>

      {PREVIEW && (
        <p className={s.info} role="note">
          Preview mode: any email and password opens Rahul&apos;s sample workspace. Nothing is sent to the backend.
        </p>
      )}
      <form className={s.form} onSubmit={onSubmit} noValidate>
        {error && (
          <p className={s.error} role="alert">
            {error}
          </p>
        )}
        {confirmed && !error && !notice && (
          <p className={s.info} role="status">
            Your email is confirmed. Log in with the email and password you signed up with.
          </p>
        )}
        {notice && (
          <p className={s.info} role="status">
            {notice}
          </p>
        )}
        <div className={s.field}>
          <label className={s.label} htmlFor="email">
            Email
          </label>
          <input
            id="email"
            className={s.input}
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (password === DEMO_FILL) setPassword(""); // a different email: drop the demo stand-in
            }}
          />
        </div>
        <div className={s.field}>
          <label className={s.label} htmlFor="password">
            Password
          </label>
          <input
            id="password"
            className={s.input}
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => {
              const v = e.target.value;
              // Editing the demo stand-in starts a real password: keep only what was typed.
              setPassword(password === DEMO_FILL ? (DEMO_FILL.startsWith(v) ? "" : v.replace(DEMO_FILL, "")) : v);
            }}
          />
        </div>
        <button ref={submitRef} className={s.submit} type="submit" disabled={busy}>
          {busy ? "Logging in…" : "Log in"}
        </button>
      </form>

      <p className={s.switch}>
        New student? <Link href="/signup">Create an account</Link>
      </p>

      <section className={s.demo} aria-labelledby="demo-title">
        <h2 id="demo-title">Demo accounts</h2>
        <p>Pick a role to fill in its email and password, then click Log in.</p>
        <div className={s.demoList}>
          {DEMO.map((d) => (
            <button key={d.account} type="button" className={s.demoBtn} disabled={busy} aria-pressed={demo?.account === d.account} onClick={() => fillDemo(d)}>
              {d.label}
            </button>
          ))}
        </div>
      </section>
    </>
  );
}

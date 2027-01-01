"use client";
// The frame the placement office, recruiter and university workspaces share: navy sidebar with a few groups, the active
// group's pages as tabs above the content, and one /api/me request for everything below it.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, Suspense, useContext, type ReactNode } from "react";
import { useApi } from "@/components/api-client";
import { Logo } from "@/components/brand";
import type { Home } from "@/components/icons";
import { initials } from "@/components/student/labels";
import { LogoutButton, Notifications, SidebarToggle, useSidebar } from "@/components/student/shell";
import type { Me } from "@/components/student/types";
import { ui } from "@/components/student/ui";
import s from "@/components/student/shell.module.css";
import { homeOf, roleLabel, type Role } from "@/types/roles";
import w from "./shell.module.css";

export type NavPage = { href: string; label: string; roles?: readonly Role[] };
/** One sidebar entry. It opens its first page the reader may see; with more than one, they show as tabs. */
export type NavGroup = { label: string; icon: typeof Home; pages: NavPage[] };

type Ctx = { me: Me | null; failed: boolean; reloadMe: () => void };
const MeContext = createContext<Ctx>({ me: null, failed: false, reloadMe: () => {} });

/** The signed-in person. Only call it below <Gate>. */
export function useAccount() {
  const { me, reloadMe } = useContext(MeContext);
  if (!me) throw new Error("useAccount() used outside <Gate>");
  return { me, reloadMe };
}

/** Wraps every page of a workspace: renders it once /api/me has answered for one of its roles. */
export function Gate({ roles, children }: { roles: readonly string[]; children: ReactNode }) {
  const { me, failed } = useContext(MeContext);
  if (me && roles.includes(me.role)) return <>{children}</>;
  if (failed || me) return null; // the shell shows why
  return (
    <p className={s.loading} role="status">
      Loading your workspace…
    </p>
  );
}

export default function WorkspaceShell({ nav, label, roles, sub, notifications = false, children }: {
  nav: NavGroup[]; label: string; roles: readonly string[]; sub: (me: Me) => string; notifications?: boolean; children: ReactNode;
}) {
  const { data: me, error, reload } = useApi<Me>("/api/me");
  const failed = !!error && error.status !== 401;
  const name = me?.profile.full_name ?? me?.profile.email ?? "";
  const side = useSidebar();
  const allowed = !!me && roles.includes(me.role);
  // Until /api/me answers, only show the groups everyone has.
  const groups = nav
    .map((g) => ({ ...g, pages: g.pages.filter((p) => !p.roles || (allowed && p.roles.includes(me.role as Role))) }))
    .filter((g) => g.pages.length);
  const bell = me && notifications && <Notifications unread={me.counts.unreadNotifications} onChange={reload} staff />;

  return (
    <div className={side.shellClass}>
      <aside className={s.side}>
        <div className={s.brand}>
          <Logo tone="light" />
          <SidebarToggle collapsed={side.collapsed} onToggle={side.toggle} />
          <div className={s.mobileActions}>
            {bell}
            <LogoutButton className={s.iconBtn} />
          </div>
        </div>
        <nav aria-label={label} className={s.nav}>
          <Suspense fallback={<NavList path={null} groups={groups} />}>
            <ActiveNav groups={groups} />
          </Suspense>
        </nav>
        <div className={s.me}>
          <span className={s.avatar} aria-hidden="true">
            {me ? initials(name) : ""}
          </span>
          <div className={s.meText}>
            <p className={s.meName}>{name || "\u00a0"}</p>
            <p className={s.meSub}>{(me && sub(me)) || "\u00a0"}</p>
          </div>
          {bell}
          <LogoutButton className={s.iconBtn} />
        </div>
      </aside>
      <main className={s.content}>
        {failed && (
          <div className={s.gate}>
            <h1>We couldn&apos;t open your workspace</h1>
            <p>{error.message}</p>
            <div className={s.gateActions}>
              <button type="button" className={`${ui.btn} ${ui.primary}`} onClick={reload}>
                Try again
              </button>
              <LogoutButton className={`${ui.btn} ${ui.ghost}`} label="Log out" />
            </div>
          </div>
        )}
        {me && !allowed && (
          <div className={s.gate}>
            <h1>This isn&apos;t your workspace</h1>
            <p>
              You&apos;re signed in as {name} ({roleLabel(me.role)}).
            </p>
            <div className={s.gateActions}>
              <Link href={homeOf(me.role)} className={`${ui.btn} ${ui.primary}`}>
                Open my workspace
              </Link>
              <LogoutButton className={`${ui.btn} ${ui.ghost}`} label="Log out" />
            </div>
          </div>
        )}
        {allowed && (
          <Suspense fallback={null}>
            <GroupTabs groups={groups} />
          </Suspense>
        )}
        <MeContext.Provider value={{ me, failed, reloadMe: reload }}>{children}</MeContext.Provider>
      </main>
    </div>
  );
}

/** The page whose address is the longest match, so /officer doesn't claim /officer/drives. */
function activePage(path: string | null, groups: NavGroup[]) {
  return groups
    .flatMap((g) => g.pages)
    .filter((p) => path === p.href || path?.startsWith(`${p.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

function ActiveNav({ groups }: { groups: NavGroup[] }) {
  return <NavList path={usePathname()} groups={groups} />;
}

function NavList({ path, groups }: { path: string | null; groups: NavGroup[] }) {
  const page = activePage(path, groups);
  return (
    <ul>
      {groups.map(({ label, icon: Icon, pages }) => {
        const active = !!page && pages.includes(page);
        return (
          <li key={label}>
            <Link href={pages[0].href} className={`${s.link} ${active ? s.active : ""}`} aria-current={active ? "page" : undefined} title={label}>
              <Icon size={20} />
              <span>{label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function GroupTabs({ groups }: { groups: NavGroup[] }) {
  const page = activePage(usePathname(), groups);
  const group = groups.find((g) => page && g.pages.includes(page));
  if (!group || group.pages.length < 2) return null;
  return (
    <nav className={w.tabs} aria-label={group.label}>
      {group.pages.map((p) => (
        <Link key={p.href} href={p.href} className={p === page ? w.tabOn : w.tab} aria-current={p === page ? "page" : undefined}>
          {p.label}
        </Link>
      ))}
    </nav>
  );
}

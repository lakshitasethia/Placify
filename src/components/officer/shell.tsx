"use client";
// The placement office workspace: T&P officers, college admins and HODs. Pages a role can't use don't show.
import type { ReactNode } from "react";
import { Briefcase, Home, Inbox, Settings, Target, User } from "@/components/icons";
import WorkspaceShell, { Gate, useAccount, type NavGroup } from "@/components/workspace/shell";
import { canDecide, roleLabel, STAFF_ROLES, type Role } from "@/types/roles";

const DECIDERS: readonly Role[] = ["officer", "college_admin"];

const NAV: NavGroup[] = [
  { label: "Home", icon: Home, pages: [{ href: "/officer", label: "Home" }] },
  { label: "Inbox", icon: Inbox, pages: [
    { href: "/officer/approvals", label: "Approvals", roles: DECIDERS },
    { href: "/officer/appeals", label: "Appeals" },
    { href: "/officer/evidence", label: "Evidence checks" },
  ] },
  { label: "Drives", icon: Briefcase, pages: [
    { href: "/officer/drives", label: "Drives" },
    { href: "/officer/companies", label: "Companies and JDs" },
    { href: "/officer/mail", label: "Email companies", roles: DECIDERS },
  ] },
  { label: "Students", icon: User, pages: [
    { href: "/officer/students", label: "All students" },
    { href: "/officer/risk", label: "At risk" },
  ] },
  { label: "Insights", icon: Target, pages: [
    { href: "/officer/market", label: "Skill gaps" },
    { href: "/officer/fairness", label: "Fairness", roles: DECIDERS },
    { href: "/officer/reports", label: "Reports" },
  ] },
  { label: "Settings", icon: Settings, pages: [
    { href: "/officer/staff", label: "Logins", roles: DECIDERS },
    { href: "/officer/audit", label: "Audit log", roles: DECIDERS },
  ] },
];

/** The signed-in staff member. `canDecide`: college-wide work (officer or admin); HODs also decide about their own department's students. Only call it below <StaffGate>. */
export function useStaff() {
  const { me, reloadMe } = useAccount();
  return { me, reloadMe, canDecide: canDecide(me.role) };
}

export function StaffGate({ children }: { children: ReactNode }) {
  return <Gate roles={STAFF_ROLES}>{children}</Gate>;
}

export default function OfficerShell({ children }: { children: ReactNode }) {
  return (
    <WorkspaceShell nav={NAV} label="Placement office" roles={STAFF_ROLES} notifications sub={(me) => [roleLabel(me.role), me.profile.dept].filter(Boolean).join(", ")}>
      {children}
    </WorkspaceShell>
  );
}

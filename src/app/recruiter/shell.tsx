"use client";
import type { ReactNode } from "react";
import { Briefcase, Search } from "@/components/icons";
import WorkspaceShell, { Gate, type NavGroup } from "@/components/workspace/shell";
import type { Role } from "@/types/roles";

const ROLES: readonly Role[] = ["recruiter"];
const NAV: NavGroup[] = [
  { label: "Drives", icon: Briefcase, pages: [{ href: "/recruiter", label: "Drives" }] },
  { label: "Find students", icon: Search, pages: [{ href: "/recruiter/search", label: "Find students" }] },
];

export default function RecruiterShell({ children }: { children: ReactNode }) {
  return (
    <WorkspaceShell nav={NAV} label="Recruiter" roles={ROLES} sub={() => "Recruiter"}>
      {children}
    </WorkspaceShell>
  );
}

export function RecruiterGate({ children }: { children: ReactNode }) {
  return <Gate roles={ROLES}>{children}</Gate>;
}

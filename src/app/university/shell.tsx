"use client";
import type { ReactNode } from "react";
import { Building, UserCheck } from "@/components/icons";
import WorkspaceShell, { Gate, type NavGroup } from "@/components/workspace/shell";
import type { Role } from "@/types/roles";

const ROLES: readonly Role[] = ["univ_admin"];
const NAV: NavGroup[] = [
  { label: "Colleges", icon: Building, pages: [{ href: "/university", label: "Colleges" }] },
  { label: "College admins", icon: UserCheck, pages: [{ href: "/university/team", label: "College admins" }] },
];

export default function UniversityShell({ children }: { children: ReactNode }) {
  return (
    <WorkspaceShell nav={NAV} label="University" roles={ROLES} sub={(me) => me.university?.name ?? "University admin"}>
      {children}
    </WorkspaceShell>
  );
}

export function UniversityGate({ children }: { children: ReactNode }) {
  return <Gate roles={ROLES}>{children}</Gate>;
}

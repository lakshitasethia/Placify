import { Suspense } from "react";
import { StaffGate } from "@/components/officer/shell";
import AuditView from "./audit-view";

export default function Page() {
  return (
    <StaffGate>
      <Suspense fallback={<p role="status">Loading…</p>}>
        <AuditView />
      </Suspense>
    </StaffGate>
  );
}

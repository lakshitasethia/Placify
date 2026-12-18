import { Suspense } from "react";
import { StaffGate } from "@/components/officer/shell";
import ApprovalsView from "./approvals-view";

export default function ApprovalsPage() {
  return (
    <StaffGate>
      <Suspense fallback={<p role="status">Loading…</p>}>
        <ApprovalsView />
      </Suspense>
    </StaffGate>
  );
}

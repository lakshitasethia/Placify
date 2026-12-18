import { Suspense } from "react";
import { StaffGate } from "@/components/officer/shell";
import ReportsView from "./reports-view";

export default function Page() {
  return (
    <StaffGate>
      <Suspense fallback={<p role="status">Loading…</p>}>
        <ReportsView />
      </Suspense>
    </StaffGate>
  );
}

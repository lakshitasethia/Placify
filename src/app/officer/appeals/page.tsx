import { Suspense } from "react";
import { StaffGate } from "@/components/officer/shell";
import AppealsView from "./appeals-view";

export default function AppealsPage() {
  return (
    <StaffGate>
      <Suspense fallback={<p role="status">Loading…</p>}>
        <AppealsView />
      </Suspense>
    </StaffGate>
  );
}

import { Suspense } from "react";
import { StaffGate } from "@/components/officer/shell";
import FairnessView from "./fairness-view";

export default function Page() {
  return (
    <StaffGate>
      <Suspense fallback={<p role="status">Loading…</p>}>
        <FairnessView />
      </Suspense>
    </StaffGate>
  );
}

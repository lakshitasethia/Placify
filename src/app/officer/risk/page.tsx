import { Suspense } from "react";
import { StaffGate } from "@/components/officer/shell";
import RiskView from "./risk-view";

export default function Page() {
  return (
    <StaffGate>
      <Suspense fallback={<p role="status">Loading…</p>}>
        <RiskView />
      </Suspense>
    </StaffGate>
  );
}

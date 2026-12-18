import { Suspense } from "react";
import { StaffGate } from "@/components/officer/shell";
import MarketView from "./market-view";

export default function Page() {
  return (
    <StaffGate>
      <Suspense fallback={<p role="status">Loading…</p>}>
        <MarketView />
      </Suspense>
    </StaffGate>
  );
}

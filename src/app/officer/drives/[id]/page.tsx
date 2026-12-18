import { Suspense } from "react";
import { StaffGate } from "@/components/officer/shell";
import DriveView from "./drive-view";

export default function DrivePage() {
  return (
    <StaffGate>
      <Suspense fallback={<p role="status">Loading…</p>}>
        <DriveView />
      </Suspense>
    </StaffGate>
  );
}

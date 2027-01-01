import { RecruiterGate } from "../../shell";
import { Suspense } from "react";
import DriveView from "./drive-view";

export default function Page() {
  return (
    <RecruiterGate>
      <Suspense fallback={<p role="status">Loading…</p>}>
        <DriveView />
      </Suspense>
    </RecruiterGate>
  );
}

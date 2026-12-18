import { Suspense } from "react";
import { MeGate } from "@/components/student/shell";
import AttemptView from "./attempt-view";

export default function MockAttemptPage() {
  return (
    <MeGate>
      <Suspense fallback={<p role="status">Loading…</p>}>
        <AttemptView />
      </Suspense>
    </MeGate>
  );
}

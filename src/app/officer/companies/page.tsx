import { Suspense } from "react";
import { StaffGate } from "@/components/officer/shell";
import CompaniesView from "./companies-view";

export default function Page() {
  return (
    <StaffGate>
      <Suspense fallback={<p role="status">Loading…</p>}>
        <CompaniesView />
      </Suspense>
    </StaffGate>
  );
}

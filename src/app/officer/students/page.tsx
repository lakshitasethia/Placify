import { StaffGate } from "@/components/officer/shell";
import StudentsView from "./students-view";

export default function Page() {
  return (
    <StaffGate>
      <StudentsView />
    </StaffGate>
  );
}

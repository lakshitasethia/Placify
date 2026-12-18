import { StaffGate } from "@/components/officer/shell";
import DrivesView from "./drives-view";

export default function DrivesPage() {
  return (
    <StaffGate>
      <DrivesView />
    </StaffGate>
  );
}

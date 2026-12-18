import { StaffGate } from "@/components/officer/shell";
import OverviewView from "./overview-view";

export default function OfficerHome() {
  return (
    <StaffGate>
      <OverviewView />
    </StaffGate>
  );
}

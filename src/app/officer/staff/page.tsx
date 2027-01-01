import { StaffGate } from "@/components/officer/shell";
import TeamView from "@/components/workspace/team-view";

export default function Page() {
  return (
    <StaffGate>
      <TeamView title="Logins" lede="Everyone who can log in to your placement office. HODs see and decide only for their own department's students; drives and approvals stay with T&P officers. Recruiters are invited from their company's page." />
    </StaffGate>
  );
}

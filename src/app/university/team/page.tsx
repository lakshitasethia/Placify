import { UniversityGate } from "../shell";
import TeamView from "@/components/workspace/team-view";

export default function Page() {
  return (
    <UniversityGate>
      <TeamView title="College admins" lede="Each college's admin sets up its placement office: they invite the T&P officers, who add HODs and recruiters." />
    </UniversityGate>
  );
}

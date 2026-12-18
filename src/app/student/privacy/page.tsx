import { MeGate } from "@/components/student/shell";
import PrivacyView from "./privacy-view";

export default function PrivacyPage() {
  return (
    <MeGate>
      <PrivacyView />
    </MeGate>
  );
}

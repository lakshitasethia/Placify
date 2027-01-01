import { RecruiterGate } from "./shell";
import RecruiterHome from "./home-view";

export default function Page() {
  return (
    <RecruiterGate>
      <RecruiterHome />
    </RecruiterGate>
  );
}

import { RecruiterGate } from "../shell";
import SearchView from "./search-view";

export default function Page() {
  return (
    <RecruiterGate>
      <SearchView />
    </RecruiterGate>
  );
}

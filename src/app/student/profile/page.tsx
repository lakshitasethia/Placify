import { MeGate } from "@/components/student/shell";
import ProfileView from "./profile-view";

export default function ProfilePage() {
  return (
    <MeGate>
      <ProfileView />
    </MeGate>
  );
}

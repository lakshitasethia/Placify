import RecruiterShell from "./shell";

export default function RecruiterLayout({ children }: LayoutProps<"/recruiter">) {
  return <RecruiterShell>{children}</RecruiterShell>;
}

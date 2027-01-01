import UniversityShell from "./shell";

export default function UniversityLayout({ children }: LayoutProps<"/university">) {
  return <UniversityShell>{children}</UniversityShell>;
}

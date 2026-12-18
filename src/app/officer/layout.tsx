import OfficerShell from "@/components/officer/shell";

export default function OfficerLayout({ children }: LayoutProps<"/officer">) {
  return <OfficerShell>{children}</OfficerShell>;
}

import { AuthShell } from "@/components/AuthShell";

// Shared by /login and /register so the card persists (and animates) between them.
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return <AuthShell>{children}</AuthShell>;
}

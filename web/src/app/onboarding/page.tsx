import { AuthShell } from "@/components/auth-shell";
import { CompanyForm } from "./company-form";

export const metadata = { title: "Set up your company" };

export default function OnboardingPage() {
  return (
    <AuthShell title="Set up your company" lead="You'll be the license holder: the only person who can approve a permit package for filing.">
      <CompanyForm />
    </AuthShell>
  );
}

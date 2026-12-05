import { AuthShell } from "@/components/auth-shell";
import { CompanyForm } from "./company-form";

export const metadata = { title: "Set up your company" };

export default function OnboardingPage() {
  return (
    <AuthShell title="Set up your company" lead="Five quick questions, then your first permit">
      <CompanyForm />
      <p className="mt-6 text-sm text-ink-2">Office staff: ask the license holder to set up the company and invite you</p>
    </AuthShell>
  );
}

import { redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import { requireListedAdmin } from "@/lib/admin";
import { VerifyForm } from "./verify-form";

export const metadata = { title: "Second step" };
export const instant = false;

export default async function VerifyPage() {
  const { supabase, verified } = await requireListedAdmin();
  if (verified) redirect("/admin");
  const { data } = await supabase.auth.mfa.listFactors();
  const paired = !!data?.all.some((f) => f.status === "verified");
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center gap-6 px-6 py-10">
      <Brand />
      <h1 className="display text-[40px]">{paired ? "Enter your code" : "Lock admin to your phone"}</h1>
      <VerifyForm paired={paired} />
    </main>
  );
}

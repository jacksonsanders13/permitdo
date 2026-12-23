import { SignForm, TakeBackForm } from "@/app/(app)/(pages)/jobs/job-forms";
import { fmtDay } from "@/components/job-status";
import { Sheet } from "@/components/ui/sheet";
import { authorizationText } from "@/domain/service";
import type { Authorization } from "@/lib/service";

/** The words themselves, always in full before anyone signs. */
function Words({ company }: { company: string }) {
  return (
    <ul className="flex flex-col gap-3 text-[15px]">
      {authorizationText(company).map((p) => <li key={p}>{p}</li>)}
    </ul>
  );
}

export function SignPermission({ company, name, intent = "primary" }: { company: string; name?: string; intent?: "primary" | "secondary" }) {
  return (
    <Sheet title="Permission to file" description="You sign this once. It covers every permit you send us." trigger="Read and sign" triggerProps={{ intent, size: "md" }}>
      <div className="flex flex-col gap-6">
        <Words company={company} />
        <SignForm defaultName={name} />
      </div>
    </Sheet>
  );
}

/** Settings: what was signed, and the way to take it back. */
export function PermissionStatus({ auth, company, name, isQualifier }: { auth: Authorization | null; company: string; name?: string; isQualifier: boolean }) {
  if (!auth) {
    return (
      <div className="flex flex-col items-start gap-4">
        <p className="max-w-xl text-[15px] text-ink-2">Not signed yet. We can get your permits ready, but we can&apos;t file them until the license holder signs.</p>
        {isQualifier ? <SignPermission company={company} name={name} intent="secondary" /> : null}
      </div>
    );
  }
  return (
    <div className="flex flex-col items-start gap-4">
      <p className="text-[15px]">Signed by {auth.signed_name} on {fmtDay(auth.signed_at)}</p>
      <div className="flex max-w-xl flex-col gap-2 text-sm text-ink-2">{auth.statement.split("\n\n").map((p) => <p key={p}>{p}</p>)}</div>
      {isQualifier ? <TakeBackForm /> : null}
    </div>
  );
}

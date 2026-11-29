import { Suspense } from "react";
import { AuthShell } from "@/components/auth-shell";
import { AcceptInviteForm } from "./accept-form";

export const metadata = { title: "Join your team" };

async function Accept({ params }: { params: PageProps<"/invite/[token]">["params"] }) {
  const { token } = await params;
  return <AcceptInviteForm token={token} />;
}

/** Reached from an invite email. The proxy has already made sure the person is signed in. */
export default function InvitePage({ params }: PageProps<"/invite/[token]">) {
  return (
    <AuthShell title="Join your team on PermitDo" lead="Accept to see your company's jobs and help set up permits">
      <Suspense fallback={null}>
        <Accept params={params} />
      </Suspense>
    </AuthShell>
  );
}

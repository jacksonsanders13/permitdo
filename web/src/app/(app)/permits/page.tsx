import { cookies } from "next/headers";
import { requireCompany } from "@/lib/company";
import { FIRST_PROMPT_COOKIE } from "@/lib/first-prompt";
import { PermitChat } from "./chat";
import { ChatsBar, PermitList } from "./sidebar";

export const metadata = { title: "Permits" };
export const instant = false;

export default async function PermitsHome() {
  const { supabase } = await requireCompany();
  // the prompt typed on the landing page, sent as the first message once
  const first = (await cookies()).get(FIRST_PROMPT_COOKIE)?.value;
  return (
    <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="hidden lg:block"><PermitList supabase={supabase} /></aside>
      <div className="min-w-0">
        <ChatsBar />
        <PermitChat requestId={null} messages={[]} firstPrompt={first ? decodeURIComponent(first) : undefined} />
      </div>
    </div>
  );
}

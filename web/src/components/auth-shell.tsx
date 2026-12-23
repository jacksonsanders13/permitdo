import Link from "next/link";
import { Brand } from "./brand";
import { samplePlan } from "./sample-plan";
import { SitePlan } from "./site-plan";

/**
 * Split layout for sign-in and setup: on the left, a lot on sod with the sample shed staked in the
 * back corner and the street along the bottom; the form on the right.
 */
export function AuthShell({ title, lead, children }: { title: string; lead: string; children: React.ReactNode }) {
  const { model } = samplePlan();
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <aside className="hidden flex-col bg-sod lg:flex" aria-label="A sample site plan">
        <div className="p-10"><Link href="/" aria-label="PermitDo home"><Brand /></Link></div>
        <div className="flex flex-1 items-center justify-center px-16 pb-10">
          <figure className="w-full max-w-[420px]">
            <SitePlan model={model} bare className="h-auto max-h-[56vh] w-full" />
            <figcaption className="mt-5 text-[15px] text-ink-2">A 10 by 12 shed on a sample lot, 5 feet off the side and rear lines. For fences and sheds, we draw the plan on the real lot lines from Wake County.</figcaption>
          </figure>
        </div>
      </aside>
      <main className="flex flex-col px-6 py-10 sm:px-12">
        <div className="lg:hidden"><Link href="/" aria-label="PermitDo home"><Brand /></Link></div>
        <div className="my-auto w-full max-w-sm self-center py-10">
          <h1 className="display text-[40px] sm:text-[48px]">{title}</h1>
          <p className="mt-2 text-ink-2">{lead}</p>
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  );
}

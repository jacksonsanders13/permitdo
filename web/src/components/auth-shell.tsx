import { Brand } from "./brand";
import { SamplePlan } from "./sample-plan";

/** Split layout for sign-in and setup: the product's own picture on the left, the form on the right. */
export function AuthShell({ title, lead, children }: { title: string; lead: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <aside className="hidden flex-col justify-between bg-rail p-12 lg:flex">
        <Brand inverted />
        <div className="mx-auto w-full max-w-md rounded-2xl bg-white p-6">
          <SamplePlan className="h-auto w-full" />
        </div>
        <span />
      </aside>
      <main className="flex flex-col px-6 py-10 sm:px-12">
        <div className="lg:hidden"><Brand /></div>
        <div className="my-auto w-full max-w-sm self-center py-10">
          <h1 className="display text-[32px] sm:text-[40px]">{title}</h1>
          <p className="mt-2 text-ink-2">{lead}</p>
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  );
}

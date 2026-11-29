import { Brand } from "./brand";
import { Elevation } from "./elevation";

const sample = [
  { mark: "W1", type: "Single hung", widthIn: 37, heightIn: 63, units: 1, outcome: "pass" as const },
  { mark: "W2", type: "Single hung", widthIn: 37, heightIn: 63, units: 1, outcome: "fail" as const },
  { mark: "W3", type: "Horizontal roller", widthIn: 72, heightIn: 50, units: 1, outcome: "pass" as const },
  { mark: "D1", type: "French door", widthIn: 72, heightIn: 80, units: 1, outcome: "pass" as const },
];

/** Split layout for sign-in and setup: the product's own picture on the left, the form on the right. */
export function AuthShell({ title, lead, children }: { title: string; lead: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <aside className="hidden flex-col justify-between bg-rail p-12 lg:flex">
        <Brand inverted />
        <div className="rounded-2xl bg-white p-6">
          <Elevation openings={sample} />
        </div>
        <span />
      </aside>
      <main className="flex flex-col px-6 py-10 sm:px-12">
        <div className="lg:hidden"><Brand /></div>
        <div className="my-auto w-full max-w-sm self-center py-10">
          <h1 className="display text-[32px] tracking-[-0.01em] sm:text-[40px] sm:tracking-[-0.02em]">{title}</h1>
          <p className="mt-2 text-ink-2">{lead}</p>
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  );
}

import Image from "next/image";
import { Brand } from "./brand";

/** Split layout for sign-in and setup: the landing page's backyard photo on the left, the form on the right. */
export function AuthShell({ title, lead, children }: { title: string; lead: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <aside className="relative hidden overflow-hidden bg-sky lg:block">
        <Image
          src="/landing/backyard.webp"
          alt="The back of a house with a fenced backyard, a lawn and a patio"
          fill
          priority
          sizes="55vw"
          className="object-cover object-[50%_60%]"
        />
        {/* scrim: darkens the top of the sky so the white logo stays readable */}
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-40 bg-[linear-gradient(to_bottom,rgb(8_36_72_/_0.35),rgb(8_36_72_/_0))]" />
        <div className="relative p-12"><Brand onPhoto /></div>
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

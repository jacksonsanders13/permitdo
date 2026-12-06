import { Suspense } from "react";
import { PlanBanner } from "../plan-banner";

/** Plans, Usage, Billing, Chats, Settings: one centered column up to 1200px. */
export default function PagesLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-8 lg:py-10">
      <Suspense fallback={null}>
        <PlanBanner />
      </Suspense>
      {children}
    </main>
  );
}

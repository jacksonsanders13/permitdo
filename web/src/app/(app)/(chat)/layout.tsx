import { Suspense } from "react";
import { PlanBanner } from "../plan-banner";

/**
 * The permit chat takes the whole width on desktop: the chat list against the menu rail, then the
 * conversation centered in the rest (see permits/chat-layout.tsx). Its own layout, so the other pages'
 * centered column is never affected by it (the app keeps visited pages mounted in the background).
 */
export default function ChatGroupLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="w-full px-4 py-6 sm:px-8 lg:p-0">
      <Suspense fallback={null}>
        <div className="lg:px-8 lg:pt-6 empty:hidden">
          <PlanBanner />
        </div>
      </Suspense>
      {children}
    </main>
  );
}

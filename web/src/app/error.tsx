"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/** Any unexpected server or render error: say so plainly, offer a retry, never show internals. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center gap-5 px-4 text-center">
      <div>
        <h1 className="display text-[32px] tracking-[-0.01em]">Something went wrong</h1>
        <p className="mt-2 max-w-md text-ink-2">That didn&apos;t load. Nothing you saved was lost. Try again, and if it keeps happening, tell us the time it happened{error.digest ? ` and this code: ${error.digest}` : ""}.</p>
      </div>
      <Button onClick={() => reset()}>Try again</Button>
    </main>
  );
}

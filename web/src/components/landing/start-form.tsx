"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/**
 * The hero's one input, like a prompt box: the job address. It travels through sign-up and
 * opens the New job sheet with the address filled in.
 */
export function StartForm({ id = "start-address" }: { id?: string }) {
  const router = useRouter();
  const [address, setAddress] = useState("");
  return (
    <div className="mx-auto w-full max-w-xl">
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const a = address.trim();
        router.push(a ? `/signup?address=${encodeURIComponent(a)}` : "/signup");
      }}
      className="flex w-full flex-col gap-2 rounded-2xl border border-line-strong bg-surface p-2 shadow-[0_8px_24px_rgb(0_0_0_/_0.06)] focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20 sm:flex-row"
    >
      <label htmlFor={id} className="sr-only">Job address</label>
      <input
        id={id}
        value={address}
        onChange={(e) => setAddress(e.target.value)}
        placeholder="Job address, like 1420 SW 12th Ave, Miami"
        autoComplete="street-address"
        // flex-1 only in the row layout: in the phone's column it squashed the input to 19px tall
        className="h-12 min-w-0 rounded-xl sm:flex-1 bg-transparent px-4 text-[15px] text-ink outline-none placeholder:text-ink-3 focus-visible:outline-none"
      />
      <button type="submit" className="press h-12 shrink-0 rounded-xl bg-brand px-5 text-[15px] font-semibold text-white hover:bg-brand-deep">
        Start this job
      </button>
    </form>
    {/* Says what the button really leads to: an account, then entering the job. */}
    <p className="mt-3 text-sm text-pretty text-ink-2">For jobs in Miami-Dade and Broward. Next you create an account, then enter the NOA and openings from your plans.</p>
    </div>
  );
}

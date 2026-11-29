"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/**
 * The hero's one input, like a prompt box: the job address. It travels through sign-up and
 * opens the New job sheet with the address filled in.
 */
export function StartForm() {
  const router = useRouter();
  const [address, setAddress] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const a = address.trim();
        router.push(a ? `/signup?address=${encodeURIComponent(a)}` : "/signup");
      }}
      className="mx-auto flex w-full max-w-xl flex-col gap-2 rounded-2xl border border-line-strong bg-surface p-2 shadow-[0_8px_24px_rgb(0_0_0_/_0.06)] focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20 sm:flex-row"
    >
      <label htmlFor="start-address" className="sr-only">Job address</label>
      <input
        id="start-address"
        value={address}
        onChange={(e) => setAddress(e.target.value)}
        placeholder="Job address, like 1420 SW 12th Ave, Miami"
        autoComplete="street-address"
        className="h-12 min-w-0 flex-1 rounded-xl bg-transparent px-4 text-[15px] text-ink outline-none placeholder:text-ink-3 focus-visible:outline-none"
      />
      <button type="submit" className="press h-12 shrink-0 rounded-xl bg-brand px-5 text-[15px] font-semibold text-white hover:bg-brand-deep">
        Check this job
      </button>
    </form>
  );
}

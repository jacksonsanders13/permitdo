import { Banner, Button, Field, inputCls } from "@/components/ui";
import { createCompany } from "./actions";

export default async function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  const { error } = await searchParams;
  return (
    <div className="mx-auto mt-10 max-w-md">
      <h1 className="text-3xl font-bold tracking-tight">Set up your company</h1>
      <p className="mt-2 text-mute">
        You&apos;ll be the license holder (qualifier): the only person who can approve a permit package for submission.
      </p>
      <form action={createCompany} className="mt-6 flex flex-col gap-4">
        {error ? <Banner tone="error">Couldn&apos;t create the company ({String(error)}).</Banner> : null}
        <Field label="Company name">
          <input id="company_name" name="name" required className={inputCls} placeholder="Bayline Glass & Doors LLC" />
        </Field>
        <Button type="submit">Create company</Button>
      </form>
    </div>
  );
}

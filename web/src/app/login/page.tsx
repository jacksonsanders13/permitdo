import { Banner, Button, Field, inputCls } from "@/components/ui";
import { sendMagicLink } from "./actions";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { sent, error } = await searchParams;
  return (
    <div className="mx-auto mt-10 max-w-sm">
      <h1 className="text-3xl font-bold tracking-tight">Sign in</h1>
      <p className="mt-2 text-mute">We&apos;ll email you a sign-in link. No password needed.</p>
      <div className="mt-6 flex flex-col gap-4">
        {sent ? <Banner tone="info">Check your email for the sign-in link. You can close this tab.</Banner> : null}
        {error ? <Banner tone="error">That didn&apos;t work ({String(error)}). Try again.</Banner> : null}
        <form action={sendMagicLink} className="flex flex-col gap-4">
          <Field label="Email">
            <input id="email" name="email" type="email" required autoComplete="email" className={inputCls} />
          </Field>
          <Button type="submit">Email me a link</Button>
        </form>
      </div>
    </div>
  );
}

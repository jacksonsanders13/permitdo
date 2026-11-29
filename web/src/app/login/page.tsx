import { Banner, Button, Field, inputCls } from "@/components/ui";
import { devLoginEnabled } from "@/lib/dev-login";
import { devSignIn, sendMagicLink } from "./actions";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { sent, error } = await searchParams;
  const dev = devLoginEnabled();
  return (
    <div className="mx-auto mt-10 max-w-sm">
      <h1 className="text-3xl font-bold tracking-tight">Sign in</h1>
      <div className="mt-6 flex flex-col gap-4">
        {sent ? <Banner tone="info">Check your email for the sign-in link. You can close this tab.</Banner> : null}
        {error ? <Banner tone="error">That didn&apos;t work ({String(error)}). Try again.</Banner> : null}

        {dev ? (
          <form action={devSignIn} className="flex flex-col gap-4 rounded-lg border-2 border-dashed border-warn p-4">
            <p className="text-sm">
              <span className="font-semibold">Developer sign-in.</span> Signs you in straight away, no email. Only works on
              this laptop while running <code>npm run dev</code>.
            </p>
            <Field label="Email">
              <input id="dev_email" name="email" type="email" required autoComplete="email" className={inputCls} />
            </Field>
            <Button type="submit">Sign in now</Button>
          </form>
        ) : null}

        <form action={sendMagicLink} className="flex flex-col gap-4">
          {dev ? <p className="text-sm text-mute">Or use the normal way:</p> : <p className="text-mute">We&apos;ll email you a sign-in link. No password needed.</p>}
          <Field label="Email">
            <input id="email" name="email" type="email" required autoComplete="email" className={inputCls} />
          </Field>
          <Button type="submit" kind={dev ? "ghost" : "primary"}>Email me a link</Button>
        </form>
      </div>
    </div>
  );
}

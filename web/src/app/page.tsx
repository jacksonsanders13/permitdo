import Image from "next/image";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { StartForm } from "@/components/landing/start-form";
import { samplePlan } from "@/components/sample-plan";
import { FILING_PRICE } from "@/domain/service";
import { siteUrl } from "@/lib/site";

/*
 * Landing page: the lot, staked out. The job box sits in the backyard inside pink string line, the
 * house by the street, the street across the bottom. Then who does what, the plan PermitDo draws
 * (rendered from the sample lot by the same code the app runs), a real check, the price, and the
 * questions a contractor asks first. Every claim here has to stay true: change the page when the
 * service changes.
 */
const DESCRIPTION = "Send PermitDo the job and it prepares your permit, files it with the town and deals with the permit office. For contractors in Wake County, NC. Pay per permit, after it's filed.";
export const metadata = {
  title: { absolute: "PermitDo: we file your permits, for contractors in Wake County, NC" },
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: { title: "Send us the job. We file the permit.", description: DESCRIPTION, url: "/" },
};

/** Tells search engines what PermitDo is (the name, the site, what it does and what it costs). */
const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", "@id": `${siteUrl()}/#org`, name: "PermitDo", url: siteUrl(), logo: `${siteUrl()}/icon.svg` },
    { "@type": "WebSite", name: "PermitDo", url: siteUrl(), publisher: { "@id": `${siteUrl()}/#org` } },
    {
      "@type": "Service",
      name: "Permit filing for contractors",
      serviceType: "Permit filing",
      url: siteUrl(),
      description: DESCRIPTION,
      areaServed: { "@type": "AdministrativeArea", name: "Wake County, North Carolina" },
      offers: { "@type": "Offer", name: "One permit filed", price: String(FILING_PRICE), priceCurrency: "USD" },
      provider: { "@id": `${siteUrl()}/#org` },
    },
  ],
};

/** Who does what, in order. The contractor's one line, then ours. */
const STEPS = [
  { who: "You", title: "Send the job", body: "The address and what you're doing, the way you'd text it. If we need something else, we ask." },
  { who: "We", title: "Put it together", body: "The application and whatever the permit office wants with it. A person checks it before it goes out." },
  { who: "We", title: "File it", body: "We send it in under your license and answer the permit office. If they want changes, we make them." },
  { who: "You", title: "Get to work", body: "We tell you when it's approved. You can see where every permit stands in one list." },
];

const QUESTIONS = [
  ["What permits do you file?", "Fences, sheds, decks, plumbing, electrical, and heating and air. If yours is something else, send it and we'll tell you if we can do it."],
  ["Where?", "Raleigh, Cary, Apex, Holly Springs, Garner, Fuquay-Varina and the rest of Wake County."],
  ["Can you really file for me?", "You sign once to say we can. You're still the contractor, and it's still your license on the permit. You can take that permission back anytime."],
  ["What if the town says no?", "If they want something fixed, we fix it and send it back at no extra charge. The town decides, so we can't promise an approval."],
  ["What about the town's fee?", "That's separate, and it goes to the town. We tell you what it is before we file."],
];

/** A distance strung from the staked box to a lot line: pink dashed string with its feet. */
function Dim({ className, label, vertical = false }: { className: string; label: string; vertical?: boolean }) {
  return (
    <span aria-hidden="true" className={`pointer-events-none absolute flex items-center justify-center ${vertical ? "w-0 flex-col" : "h-0"} ${className}`}>
      <span className={vertical ? "h-full border-l-2 border-dashed border-brand" : "w-full border-t-2 border-dashed border-brand"} />
      <span className="font-display absolute bg-sod px-1 text-[17px] leading-none font-semibold text-brand-deep">{label}</span>
    </span>
  );
}

export default function LandingPage() {
  const s = samplePlan();
  const checks = s.findings.filter((f) => f.level === "pass").slice(0, 4);
  return (
    <div className="bg-ground text-ink">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA).replace(/</g, "\\u003c") }} />

      {/* hero: the lot, seen from above. The job box is staked out in the backyard. */}
      <section aria-labelledby="hero-title">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-8">
          <nav className="flex items-center justify-between gap-4 py-5" aria-label="Main">
            <Link href="/" aria-label="PermitDo home" className="flex min-h-11 items-center"><Brand /></Link>
            <div className="flex items-center gap-1">
              <Link href="/pricing" className="flex h-11 items-center px-3 text-[15px] text-ink-2 transition-colors hover:text-ink">Pricing</Link>
              <Link href="/login" className="flex h-11 items-center px-3 text-[15px] font-semibold text-ink transition-colors hover:text-ink-2">Sign in</Link>
            </div>
          </nav>

          <div className="grid gap-10 pt-6 pb-0 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14 lg:pt-10">
            <div className="flex flex-col lg:pt-16">
              <h1 id="hero-title" className="display text-[56px] leading-[0.95] text-balance sm:text-[80px]">Send us the job. We file the permit.</h1>
              <p className="mt-6 max-w-[34rem] text-[18px] leading-relaxed text-pretty text-ink-2">
                Tell us the address and what you&apos;re doing. We fill out the permit, send it in and deal with the permit office, so you never have to.
              </p>
              <p className="mt-6 text-[15px] text-ink">
                For contractors in Wake County, NC. <span className="font-semibold">${FILING_PRICE}</span> a permit, and you pay after we file it.
              </p>
            </div>

            {/* the lot: side lines measured outside, the house by the street, the job staked in the back */}
            <div className="relative pt-8 pr-9 pl-9 sm:pr-12 sm:pl-10">
              <span aria-hidden="true" className="font-display absolute top-0 left-1/2 -translate-x-1/2 text-[17px] font-medium text-ink-2">80&apos;</span>
              <span aria-hidden="true" className="font-display absolute top-1/2 left-0 -translate-y-1/2 text-[17px] font-medium text-ink-2">150&apos;</span>
              <span aria-hidden="true" className="font-display absolute top-1/2 right-0 -translate-y-1/2 text-[17px] font-medium text-ink-2">150&apos;</span>
              {/* both 5' strings use the same length (the box's inset), so they read as equal */}
              <div className="relative border-[3px] border-b-0 border-ink bg-sod px-11 pt-11 pb-0 sm:px-16 sm:pt-16">
                {/* from each lot line to the string (the stake centres sit 6px inside the box's corner) */}
                <Dim className="top-0 left-[50px] h-[50px] sm:left-[70px] sm:h-[70px]" label="5'" vertical />
                <Dim className="top-[96px] left-0 w-[50px] sm:top-[120px] sm:w-[70px]" label="5'" />
                <StartForm animate />
                {/* the house, by the street */}
                <div aria-hidden="true" className="mx-auto mt-[12%] grid h-36 w-[78%] place-items-center border-2 border-b-0 border-ink-2 bg-[#c9cfd6] sm:h-44">
                  <span className="text-[15px] text-ink-2">House</span>
                </div>
              </div>
            </div>
          </div>
        </div>
        {/* the street the lot faces */}
        <div className="border-t-[3px] border-ink bg-asphalt">
          <div className="mx-auto flex h-20 max-w-[1280px] items-center justify-end px-4 sm:px-8">
            <span className="font-display w-full text-center text-[26px] font-medium tracking-[0.04em] text-asphalt-ink lg:w-[58%]">Sample St</span>
          </div>
        </div>
      </section>

      {/* who does what */}
      <section className="mx-auto max-w-[1280px] px-4 py-20 sm:px-8 sm:py-28" aria-labelledby="steps-title">
        <h2 id="steps-title" className="display max-w-3xl text-[40px] text-balance sm:text-[60px]">Your part takes a minute</h2>
        <ol className="mt-12 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((x) => (
            <li key={x.title} className="border-t-[3px] border-ink pt-5 pb-10">
              <p className={x.who === "You" ? "text-[15px] font-semibold text-brand-deep" : "text-[15px] font-semibold text-ink-2"}>{x.who}</p>
              <h3 className="display mt-1 text-[28px]">{x.title}</h3>
              <p className="mt-2 text-pretty text-ink-2">{x.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* the drawing, and what the code checked on it */}
      <section className="bg-sod" aria-labelledby="plan-title">
        <div className="mx-auto grid max-w-[1280px] gap-10 px-4 py-20 sm:px-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16">
          <Image src="/landing/site-plan.webp" width={1400} height={1082} alt="A site plan for a sample lot: an 80 by 150 foot lot on Sample St with the existing house and a new 10 by 12 shed 5 feet off the side and rear lines, drawn at 1 inch to 30 feet with a title block" sizes="(min-width: 1024px) 700px, 100vw" className="h-auto w-full self-start bg-white shadow-[0_10px_30px_rgb(22_32_44_/_0.14)]" />
          <div>
            <h2 id="plan-title" className="display text-[40px] text-balance sm:text-[52px]">Fence or shed? We draw the site plan too</h2>
            <p className="mt-4 text-[17px] text-pretty text-ink-2">It&apos;s drawn to scale from the county&apos;s own lot lines, and checked against your town&apos;s rules before anyone files it. On this sample shed:</p>
            <ul className="mt-6 flex flex-col gap-4 text-[16px]">
              {checks.map((f) => (
                <li key={f.message} className="flex gap-2.5">
                  <span aria-hidden="true" className="mt-[7px] size-2 shrink-0 rounded-full bg-pass" />
                  <span>{f.message}<span className="block text-[13px] text-ink-2">{f.cite}</span></span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-[1280px] gap-10 px-4 py-20 sm:px-8 sm:py-28 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16" aria-labelledby="questions-title">
        <h2 id="questions-title" className="display text-[40px] text-balance sm:text-[60px]">What contractors ask</h2>
        <dl className="flex flex-col">
          {QUESTIONS.map(([question, answer]) => (
            <div key={question} className="border-t border-line-strong py-6 first:border-t-0 first:pt-0">
              <dt className="text-[18px] font-semibold">{question}</dt>
              <dd className="mt-1.5 max-w-[60ch] text-[17px] text-pretty text-ink-2">{answer}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="border-t border-line-strong" aria-labelledby="price-title">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-8 px-4 py-20 sm:px-8 sm:py-24 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 id="price-title" className="display text-[44px] text-balance sm:text-[64px]">${FILING_PRICE} a permit. That&apos;s it.</h2>
            <p className="mt-4 text-[17px] text-ink-2">No monthly plan. You pay after it&apos;s filed. The town&apos;s own fee is separate.</p>
          </div>
          {/* back up to the staked box, ready to type */}
          <a href="#start-prompt" className="press font-display inline-flex h-12 shrink-0 items-center self-start rounded-lg bg-brand px-6 text-[22px] font-semibold text-white transition-colors hover:bg-brand-deep md:self-auto">
            Send a job
          </a>
        </div>
      </section>

      <footer className="bg-asphalt">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-4 py-10 text-sm text-asphalt-ink sm:px-8">
          <Brand inverted />
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <Link href="/pricing" className="hover:text-white">Pricing</Link>
            <Link href="/terms" className="hover:text-white">Terms</Link>
            <Link href="/privacy" className="hover:text-white">Privacy</Link>
            <span>© 2026 PermitDo</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

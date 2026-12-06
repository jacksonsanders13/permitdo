import Image from "next/image";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { StartForm } from "@/components/landing/start-form";
import { SitePlan } from "@/components/site-plan";
import { samplePlan } from "@/components/sample-plan";
import { PERMIT_PRICE, PLANS } from "@/domain/plans";
import { siteUrl } from "@/lib/site";

/*
 * Landing page. Direction:
 *  Product    Raleigh fence and shed contractors describe a job and get a checked site plan and the
 *             city's application filled in.
 *  Character  exact, plain-spoken, workmanlike.
 *  World      a plan sheet: warm drafting paper, ink linework, one ruled hairline.
 *  Moment     the site plan drawn straight on the page, and the real pages PermitDo hands back
 *             (rendered from the sample lot by the same code the app runs).
 *  Signature  the red dashed clearance line with its feet, only where a measurement matters.
 * Every claim on this page is something the product does today.
 */
export const metadata = {
  title: { absolute: "PermitDo: fence and shed permits for Raleigh contractors" },
  description: "Say the address and what you're building. PermitDo checks the lot against Raleigh's rules, draws the site plan to scale and fills in the permit application. For fence and shed contractors in Raleigh, NC.",
  alternates: { canonical: "/" },
  openGraph: { title: "PermitDo: tell it the job, get the permit", url: "/" },
};

/** Tells search engines what PermitDo is (the name, the site, what it does and what it costs). */
const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", "@id": `${siteUrl()}/#org`, name: "PermitDo", url: siteUrl(), logo: `${siteUrl()}/icon.svg` },
    { "@type": "WebSite", name: "PermitDo", url: siteUrl(), publisher: { "@id": `${siteUrl()}/#org` } },
    {
      "@type": "SoftwareApplication",
      name: "PermitDo",
      url: siteUrl(),
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      description: "Permit paperwork for fence and shed contractors in Raleigh, North Carolina: the site plan, the rules checked and the city's application filled in.",
      areaServed: { "@type": "City", name: "Raleigh, North Carolina" },
      offers: [
        { "@type": "Offer", name: "Pay as you go", price: String(PERMIT_PRICE), priceCurrency: "USD" },
        { "@type": "Offer", name: "Contractor Pro", price: String(PLANS.find((p) => p.id === "contractor_pro")?.priceMonthly ?? ""), priceCurrency: "USD" },
      ],
      publisher: { "@id": `${siteUrl()}/#org` },
    },
  ],
};

const PAGES = [
  {
    src: "/landing/site-plan.webp",
    w: 1400,
    h: 1082,
    alt: "Site plan page: an 80 by 150 foot lot on Sample St with the house and a new 10 by 12 shed in the back left corner, 5 feet off both lot lines, with a title block listing owner, zoning, lot area and contractor",
    title: "The site plan, to scale",
    body: "Lot lines, the house and other buildings come from Wake County and City of Raleigh records. You only give the address",
  },
  {
    src: "/landing/rules.webp",
    w: 1000,
    h: 1294,
    alt: "Permit summary page listing each rule checked, like side and rear setbacks and floor area, with the section of the Raleigh code it comes from, then how to file",
    title: "Every rule it checked",
    body: "Setbacks, size limits, fence heights and historic districts, each with the section of Raleigh's code it comes from",
  },
  {
    src: "/landing/application.webp",
    w: 1000,
    h: 1294,
    alt: "Raleigh's Residential Permit Application with the contact, owner, address, project description, cost and contractor filled in",
    title: "Raleigh's application, filled in",
    body: "You read it over, sign it and file it yourself. Change anything first by just saying so",
  },
];

export default function LandingPage() {
  const s = samplePlan();
  const checks = s.findings.filter((f) => f.level === "pass").slice(1, 4);
  return (
    <div className="bg-paper text-ink">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA).replace(/</g, "\\u003c") }} />
      {/* hero: a fenced backyard; the sky runs up behind the headline, and the result rises off the bottom */}
      <section className="relative bg-sky text-white">
        {/* scrim: darkens the top of the sky so the white text stays readable */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[560px] bg-[linear-gradient(to_bottom,rgb(8_36_72_/_0.42),rgb(8_36_72_/_0))]" />
        <div className="relative z-10 mx-auto max-w-[1200px] px-4 sm:px-8">
          <nav className="flex items-center justify-between gap-4 py-5" aria-label="Main">
            <Link href="/" aria-label="PermitDo home" className="flex min-h-11 items-center"><Brand onPhoto /></Link>
            <div className="flex items-center gap-1">
              <Link href="/pricing" className="flex h-11 items-center rounded-lg px-3 text-[15px] text-sky-ink transition-colors hover:text-white">Pricing</Link>
              <Link href="/login" className="flex h-11 items-center rounded-lg px-3 text-[15px] text-sky-ink transition-colors hover:text-white">Sign in</Link>
            </div>
          </nav>

          <div className="mx-auto flex max-w-2xl flex-col items-center pt-10 text-center sm:pt-16">
            <h1 className="display text-[44px] leading-[1.02] text-balance sm:text-[68px]">Tell it the job, get the permit</h1>
            <p className="mt-5 max-w-xl text-[18px] leading-relaxed text-pretty text-sky-ink">
              Say the address and what you&apos;re building. PermitDo pulls the lot, checks Raleigh&apos;s rules, draws the site plan and fills in the city&apos;s application.
            </p>
            <div className="mt-8 w-full text-left">
              <StartForm />
            </div>
          </div>
        </div>

        {/* the photo; its top fades into the sky */}
        <div className="pointer-events-none relative mt-4 h-[clamp(320px,50vw,620px)] sm:-mt-16">
          <Image
            src="/landing/backyard.webp"
            alt="The back of a house with a fenced backyard, a lawn and a patio"
            fill
            priority
            sizes="100vw"
            className="object-cover object-[50%_30%] [mask-image:linear-gradient(to_bottom,transparent,#000_22%)]"
          />
        </div>
      </section>

      {/* the result, rising off the bottom of the photo */}
      <div className="relative mx-auto max-w-[1200px] px-4 sm:px-8">
          <figure className="relative mx-auto -mt-[clamp(96px,16vw,200px)] grid max-w-[960px] gap-6 rounded-2xl bg-surface p-5 text-ink shadow-[0_8px_24px_rgb(19_32_51_/_0.18)] sm:p-6 md:grid-cols-[minmax(0,240px)_minmax(0,1fr)] md:gap-10">
            <SitePlan model={s.model} className="mx-auto h-auto max-h-[300px] w-full" />
            <div className="flex flex-col justify-center">
              <figcaption>
                <span className="block text-lg font-semibold">10 by 12 shed in the back left corner</span>
                <span className="mt-1 block text-sm text-ink-2">Sample lot, 80 by 150 ft, zoned R-6</span>
              </figcaption>
              <ul className="mt-4 flex flex-col gap-2 text-sm">
                {checks.map((f) => (
                  <li key={f.message} className="flex gap-2">
                    <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-pass" />
                    <span>{f.message}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-sm text-ink-2">Site plan and Raleigh&apos;s application ready to download</p>
            </div>
          </figure>
      </div>

      {/* what comes back: the real pages */}
      <section className="mt-24 border-t border-rule bg-paper-deep" aria-labelledby="pages-title">
        <div className="mx-auto max-w-[1200px] px-4 py-20 sm:px-8 sm:py-24">
          <h2 id="pages-title" className="display max-w-2xl text-[32px] leading-[1.08] text-balance sm:text-[44px]">What you download</h2>
          <p className="mt-3 max-w-xl text-[17px] text-ink-2">Three pages for the sample shed, made by the same code that runs on your jobs</p>
          <div className="mt-12 grid gap-12 md:grid-cols-3 md:gap-8">
            {PAGES.map((p) => (
              <figure key={p.src}>
                <div className="flex items-end justify-center md:aspect-[1000/1294]">
                  <Image
                    src={p.src}
                    width={p.w}
                    height={p.h}
                    alt={p.alt}
                    sizes="(min-width: 768px) 360px, 100vw"
                    className="h-auto w-full rounded-sm bg-white shadow-[0_8px_24px_rgb(31_27_22_/_0.12)]"
                  />
                </div>
                <figcaption className="mt-5">
                  <h3 className="text-lg font-semibold">{p.title}</h3>
                  <p className="mt-1 text-pretty text-ink-2">{p.body}</p>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-rule">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-4 py-20 sm:px-8 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="display text-[32px] leading-[1.08] text-balance sm:text-[44px]">$39 a permit, or $99 a month for up to 100</h2>
            <p className="mt-3 text-[17px] text-ink-2">Describing the job and the preview are free. You pay when you download</p>
          </div>
          <Link href="/pricing" className="press inline-flex h-11 shrink-0 items-center self-start rounded-lg border border-ink px-5 text-[15px] font-semibold transition-colors hover:bg-ink hover:text-white md:self-auto">
            See pricing
          </Link>
        </div>
      </section>

      <footer className="border-t border-rule">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-ink-2 sm:px-8">
          <Brand />
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link href="/pricing" className="hover:text-ink">Pricing</Link>
            <Link href="/terms" className="hover:text-ink">Terms</Link>
            <Link href="/privacy" className="hover:text-ink">Privacy</Link>
            <span>© 2026 PermitDo</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

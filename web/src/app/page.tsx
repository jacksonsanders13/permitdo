import Image from "next/image";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { StartForm } from "@/components/landing/start-form";
import { samplePlan } from "@/components/sample-plan";
import { PERMIT_PRICE, PLANS } from "@/domain/plans";
import { siteUrl } from "@/lib/site";

/*
 * Landing page: the lot, staked out. The job box sits in the backyard inside pink string line, the
 * house by the street, the street across the bottom. Then the real pages PermitDo hands back
 * (rendered from the sample lot by the same code the app runs), a real check, and the price.
 * Every claim on this page is something the product does today.
 */
export const metadata = {
  title: { absolute: "PermitDo: fence and shed permits for Raleigh, Cary, Apex, Holly Springs, Garner, Fuquay-Varina and unincorporated Wake County contractors" },
  description: "Say the address and what you're building. PermitDo checks the lot against the town's rules, draws the site plan to scale and fills in the permit application where the town has one. For fence and shed contractors in Raleigh, Cary, Apex, Holly Springs, Garner, Fuquay-Varina and unincorporated Wake County, NC.",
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
      description: "Permit paperwork for fence and shed contractors in Raleigh, Cary, Apex, Holly Springs, Garner, Fuquay-Varina and unincorporated Wake County, North Carolina: the site plan, the rules checked and, in Raleigh, the city's application filled in.",
      areaServed: [
        { "@type": "City", name: "Raleigh, North Carolina" },
        { "@type": "City", name: "Cary, North Carolina" },
        { "@type": "City", name: "Apex, North Carolina" },
        { "@type": "City", name: "Holly Springs, North Carolina" },
        { "@type": "City", name: "Garner, North Carolina" },
        { "@type": "City", name: "Fuquay-Varina, North Carolina" },
        { "@type": "AdministrativeArea", name: "Wake County, North Carolina" },
      ],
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
    body: "Lot lines, the house and other buildings come from Wake County, City of Raleigh and FEMA records. You only give the address",
  },
  {
    src: "/landing/rules.webp",
    w: 1000,
    h: 1294,
    alt: "Permit summary page listing each rule checked, like side and rear setbacks and floor area, with the section of the Raleigh code it comes from, then how to file",
    title: "Every rule it checked",
    body: "Setbacks, size limits, fence heights and historic districts, each with the section of the town's code it comes from",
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
  const checks = s.findings.filter((f) => f.level === "pass").slice(0, 5);
  const [plan, rules, application] = PAGES;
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
              <h1 id="hero-title" className="display text-[56px] leading-[0.95] text-balance sm:text-[80px]">Tell it the job, get the permit</h1>
              <p className="mt-6 max-w-[34rem] text-[18px] leading-relaxed text-pretty text-ink-2">
                Say the address and what you&apos;re building. PermitDo finds the lot in Wake County&apos;s records, checks the town&apos;s setbacks, draws the site plan to scale and, in Raleigh, fills in the city&apos;s application.
              </p>
              <p className="mt-6 text-[15px] text-ink">
                Fences and sheds in Raleigh, Cary, Apex, Holly Springs, Garner, Fuquay-Varina and unincorporated Wake County. The preview is free; <span className="font-semibold">${PERMIT_PRICE}</span> when you download.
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

      {/* what comes back: the real pages, the site plan biggest */}
      <section className="mx-auto max-w-[1280px] px-4 py-20 sm:px-8 sm:py-28" aria-labelledby="pages-title">
        <h2 id="pages-title" className="display max-w-3xl text-[40px] text-balance sm:text-[60px]">What you download</h2>
        <p className="mt-4 max-w-xl text-[17px] text-ink-2">The pages for the sample shed, made by the same code that runs on your jobs</p>
        <div className="mt-14 grid gap-14 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-12">
          <figure>
            <Image src={plan.src} width={plan.w} height={plan.h} alt={plan.alt} sizes="(min-width: 1024px) 700px, 100vw" className="h-auto w-full bg-white shadow-[0_10px_30px_rgb(22_32_44_/_0.14)]" />
            <figcaption className="mt-6 max-w-xl">
              <h3 className="display text-[28px]">{plan.title}</h3>
              <p className="mt-1 text-pretty text-ink-2">{plan.body}</p>
            </figcaption>
          </figure>
          {/* the other two pages, full width and cropped to their top half */}
          <div className="flex flex-col gap-10 self-start">
            {[rules, application].map((p) => (
              <figure key={p.src}>
                <div className="aspect-[4/3] overflow-hidden bg-white shadow-[0_10px_30px_rgb(22_32_44_/_0.14)]">
                  <Image src={p.src} width={p.w} height={p.h} alt={p.alt} sizes="(min-width: 1024px) 480px, 100vw" className="h-auto w-full" />
                </div>
                <figcaption className="mt-5">
                  <h3 className="display text-[22px]">{p.title}</h3>
                  <p className="mt-1 text-pretty text-ink-2">{p.body}</p>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* what the code checked on the sample shed, each with the section it comes from */}
      <section className="bg-sod" aria-labelledby="check-title">
        <div className="mx-auto grid max-w-[1280px] gap-10 px-4 py-20 sm:px-8 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-16">
          <div>
            <h2 id="check-title" className="display text-[40px] text-balance sm:text-[52px]">Checked against the town&apos;s code</h2>
            <p className="mt-3 max-w-md text-[17px] text-ink-2">The sample shed above: 10 by 12, in the back left corner of an 80 by 150 ft lot zoned R-6</p>
          </div>
          <div>
            <ul className="flex flex-col gap-4 text-[16px]">
              {checks.map((f) => (
                <li key={f.message} className="flex gap-2.5">
                  <span aria-hidden="true" className="mt-[7px] size-2 shrink-0 rounded-full bg-pass" />
                  <span>
                    {f.message}
                    <span className="block text-[13px] text-ink-2">{f.cite}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section aria-labelledby="price-title">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-8 px-4 py-20 sm:px-8 sm:py-24 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 id="price-title" className="display text-[44px] text-balance sm:text-[64px]">${PERMIT_PRICE} a permit, or $99 a month for up to 100</h2>
            <p className="mt-4 text-[17px] text-ink-2">Describing the job and the preview are free. You pay when you download</p>
          </div>
          <div className="flex shrink-0 items-center gap-6 self-start md:self-auto">
            <Link href="/pricing" className="text-[15px] font-semibold text-ink underline hover:text-ink-2">See pricing</Link>
            {/* back up to the staked box, ready to type */}
            <a href="#start-prompt" className="press font-display inline-flex h-12 items-center rounded-lg bg-brand px-6 text-[22px] font-semibold text-white transition-colors hover:bg-brand-deep">
              Describe a job
            </a>
          </div>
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

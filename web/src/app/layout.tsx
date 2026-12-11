import type { Metadata } from "next";
import { Barlow_Condensed, Public_Sans } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";
import { siteUrl } from "@/lib/site";

// Public Sans for text (plain, civic, made for forms); Barlow Condensed for headings, like the
// lettering on a job sign.
const publicSans = Public_Sans({ variable: "--font-public", subsets: ["latin"] });
const barlow = Barlow_Condensed({ variable: "--font-barlow", subsets: ["latin"], weight: ["500", "600"] });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: "PermitDo", template: "%s · PermitDo" },
  description: "Tell it the job, get the permit paperwork. For contractors in Raleigh, Cary, Apex, Holly Springs, Garner, Fuquay-Varina and unincorporated Wake County, NC.",
  applicationName: "PermitDo",
  openGraph: { type: "website", siteName: "PermitDo", locale: "en_US" },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${publicSans.variable} ${barlow.variable} h-full antialiased`}>
      <body className="min-h-full">
        {children}
        <Toaster position="bottom-right" toastOptions={{ style: { fontFamily: "var(--font-public)" } }} />
      </body>
    </html>
  );
}

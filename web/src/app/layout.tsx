import type { Metadata } from "next";
import { Instrument_Sans } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";
import { siteUrl } from "@/lib/site";

const instrument = Instrument_Sans({ variable: "--font-instrument", subsets: ["latin"], axes: ["wdth"] });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: "PermitDo", template: "%s · PermitDo" },
  description: "Tell it the job, get the permit paperwork. For contractors in Raleigh, NC.",
  applicationName: "PermitDo",
  openGraph: { type: "website", siteName: "PermitDo", locale: "en_US" },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${instrument.variable} h-full antialiased`}>
      <body className="min-h-full">
        {children}
        <Toaster position="bottom-right" toastOptions={{ style: { fontFamily: "var(--font-instrument)" } }} />
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { supabaseServer } from "@/lib/supabase/server";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "PermitDo",
  description: "Permit packages for impact window and door replacements in South Florida",
};

// Reads the session, so it streams in behind a Suspense boundary (Cache Components).
async function HeaderNav() {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return null;
  return (
    <nav className="flex items-center gap-1 text-sm">
      <Link href="/" className="rounded-md px-3 py-2 hover:bg-soft">Jobs</Link>
      <Link href="/settings" className="rounded-md px-3 py-2 hover:bg-soft">License &amp; insurance</Link>
      <form action="/auth/signout" method="post">
        <button className="rounded-md px-3 py-2 text-mute hover:bg-soft">Sign out</button>
      </form>
    </nav>
  );
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <header className="border-b border-line bg-paper">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
            <Link href="/" className="text-lg font-bold text-brand">PermitDo</Link>
            <Suspense fallback={null}>
              <HeaderNav />
            </Suspense>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">{children}</main>
      </body>
    </html>
  );
}

import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const supabase = await supabaseServer();
  // This browser only; "Sign out on all devices" in Settings ends every session.
  await supabase.auth.signOut({ scope: "local" });
  const to = request.nextUrl.clone();
  to.pathname = "/"; // the home page
  to.search = "";
  return NextResponse.redirect(to, { status: 303 });
}

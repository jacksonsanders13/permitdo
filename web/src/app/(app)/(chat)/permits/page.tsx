import { redirect } from "next/navigation";

export const instant = false;

/** New work starts from Jobs now that PermitDo files it. Permits made in the old chat still open at /permits/<id>. */
export default function PermitsHome() {
  redirect("/jobs");
}

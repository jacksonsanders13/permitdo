import "server-only";

/**
 * Developer sign-in without email. Both conditions must hold:
 *  - running under `next dev` (NODE_ENV is "development"; production builds are always "production")
 *  - PERMITDO_DEV_LOGIN=1 in web/.env.local
 * Anyone who can reach a dev server with this on can sign in as any email, so never enable it on a
 * shared or deployed machine. Normal magic-link sign-in is unaffected.
 */
export function devLoginEnabled(): boolean {
  return process.env.NODE_ENV === "development" && process.env.PERMITDO_DEV_LOGIN === "1";
}

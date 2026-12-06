/** What a company builds and where it works: asked in onboarding, changed in Settings. */
export const COUNTIES = ["Wake", "Durham", "Johnston", "Chatham", "Harnett", "Franklin"] as const;
export const TRADES = ["Fences", "Sheds and outbuildings", "Decks", "Roofing", "Additions", "Other"] as const;

/** What PermitDo does today. The rest can be ticked so we know who's waiting for them. */
export const LIVE_COUNTIES: readonly string[] = ["Wake"];
export const LIVE_TRADES: readonly string[] = ["Fences", "Sheds and outbuildings"];

export const countyLabel = (c: string) => (LIVE_COUNTIES.includes(c) ? `${c} County` : `${c} County (coming soon)`);
export const tradeLabel = (t: string) => (LIVE_TRADES.includes(t) ? t : `${t} (coming soon)`);

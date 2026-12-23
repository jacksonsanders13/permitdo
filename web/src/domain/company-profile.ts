/** What a company builds and where it works: asked in onboarding, changed in Settings. */
export const COUNTIES = ["Wake", "Durham", "Johnston", "Chatham", "Harnett", "Franklin"] as const;
/** Roofing and Additions stay for companies that ticked them before; onboarding asks only for NEW_TRADES. */
export const TRADES = ["Fences", "Sheds and outbuildings", "Decks", "Plumbing", "Electrical", "Heating and air", "Roofing", "Additions", "Other"] as const;
export const NEW_TRADES = ["Fences", "Sheds and outbuildings", "Decks", "Plumbing", "Electrical", "Heating and air", "Other"] as const;

/** Where and what PermitDo files today. The rest can be ticked so we know who's waiting for them. */
export const LIVE_COUNTIES: readonly string[] = ["Wake"];
export const LIVE_TRADES: readonly string[] = ["Fences", "Sheds and outbuildings", "Decks", "Plumbing", "Electrical", "Heating and air", "Other"];

export const countyLabel = (c: string) => (LIVE_COUNTIES.includes(c) ? `${c} County` : `${c} County (coming soon)`);
export const tradeLabel = (t: string) => (LIVE_TRADES.includes(t) ? t : `${t} (coming soon)`);

/** NC licenses a contractor can put on file. Stored as `licenses.license_type`. */
export const LICENSE_TYPES = ["NC GC", "NC Plumbing", "NC Electrical", "NC HVAC", "Other"] as const;
export const licenseLabel = (t: string) => ({ "NC GC": "General contractor", "NC Plumbing": "Plumbing", "NC Electrical": "Electrical", "NC HVAC": "Heating and air" })[t] ?? "Other";

import "server-only";
import { randomUUID } from "node:crypto";
import { detectSwitch, detectType, isYes, nextQuestion, prefillFrom, QUESTIONS, readHeight, readSize, readStyle, type ChatState, type PermitType } from "@/domain/nc/conversation";
import { planModel, type PlanModel } from "@/domain/nc/drawing";
import { centroid } from "@/domain/nc/geometry";
import { analyzeLot, type Lot, type LotInput } from "@/domain/nc/lot";
import { nudge, placeShed, planFence, readFenceLayout, readPlacement } from "@/domain/nc/placement";
import { checkShed, RALEIGH_SOURCE, shedPermit, type FenceStyle, type Finding } from "@/domain/nc/raleigh";
import { readJobAI, readPlacementAI } from "./ai";
import { buildingsNear, findParcels, JURISDICTIONS, overlaysAt, parseAddress, streetsNear, supportedJurisdiction, zoningAt, type ParcelMatch, type ParsedAddress } from "./gis";

/**
 * The permit chat. Each message moves one permit request forward: find the address, load the lot and
 * its rules, ask what's missing, place the structure, check it, and take changes until it's confirmed.
 * Code decides every pass/fail; AI (when set up) only reads loose wording.
 */
export type Card =
  | { kind: "lot"; facts: { label: string; value: string }[]; notes: string[] }
  /** confirm: everything passes, so show a "Looks good" button to finish. */
  | { kind: "plan"; model: PlanModel; findings: Finding[]; summary: string[]; confirm?: boolean }
  | { kind: "choices"; options: string[] }
  | { kind: "ready" };

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  at: string;
  card?: Card;
  via?: "said" | "typed";
}

export interface ParcelInfo {
  pin: string;
  address: string;
  city: string;
  zip: string | null;
  owner: string;
  acres: number;
  heatedArea: number | null;
  zoning: { code: string; name: string } | null;
  overlays: { name: string; note: string }[];
}

export interface RequestRow {
  id: string;
  company_id: string;
  title: string;
  permit_type: PermitType | null;
  address: string | null;
  jurisdiction: string | null;
  parcel: ParcelInfo | null;
  lot: LotInput | null;
  state: ChatState;
  messages: ChatMessage[];
  status: "chatting" | "ready" | "closed";
}

const say = (text: string, card?: Card): ChatMessage => ({ id: randomUUID(), role: "assistant", text, at: new Date().toISOString(), ...(card ? { card } : {}) });
const styleLabel = (s?: FenceStyle) => (s === "chain_link" ? "chain-link" : s === "picket" ? "picket" : s === "privacy" ? "privacy" : "");
const titleCase = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
const RESIDENTIAL = /^R-(1|2|4|6|10)\b/;
const ASK_OK = "Does this look good, or should I change anything?";
const SHED_EXAMPLES = `You can say things like "move it left 5 feet" or "make it 8 by 10".`;

/** One turn of the conversation. Returns the updated request (not yet saved). */
export async function step(row: RequestRow, text: string, via: "said" | "typed"): Promise<RequestRow> {
  const r: RequestRow = { ...row, state: { ...row.state, answers: { ...row.state.answers } }, messages: [...row.messages, { id: randomUUID(), role: "user", text, at: new Date().toISOString(), via }] };
  const reply = (m: ChatMessage) => r.messages.push(m);
  const s = r.state;

  // Changed their mind about the job ("actually it's a shed"): keep the address, start the questions over.
  const switched = s.type && (s.step === "address" || s.step === "ask" || s.step === "review" || s.step === "done") ? detectSwitch(text, s.type) : null;
  if (switched && s.step === "done") {
    reply(say(`This ${s.type} permit is finished. For the ${switched}, start a new permit from Permits in the menu.`));
    return r;
  }
  if (switched && s.step !== "address") {
    r.state = { step: "ask", type: switched, answers: prefillFrom(text, switched) };
    r.permit_type = switched;
    r.title = `${switched === "fence" ? "Fence" : "Shed"} at ${titleCase(r.parcel?.address ?? r.address ?? "")}`;
    await askNext(r, `Switched to a ${switched} permit.`);
    return r;
  }
  if (switched) s.type = switched;

  switch (s.step) {
    case "address": {
      s.type ??= detectType(text) ?? undefined;
      let addr = parseAddress(text);
      if (!addr || !s.type) {
        const ai = await readJobAI(r.company_id, text);
        if (!addr && ai?.street_number && ai.street_name) addr = parseAddress(`${ai.street_number} ${ai.street_name} ${ai.street_type ?? "st"}`);
        if (!s.type && ai?.permit_type && ai.permit_type !== "other") s.type = ai.permit_type;
      }
      if (!addr) {
        reply(say("What's the address of the job? Like 1518 Fayetteville St."));
        break;
      }
      await findAndLoad(r, addr, text);
      break;
    }
    case "pick_parcel": {
      const c = s.candidates ?? [];
      const n = Number(/\b(\d)\b/.exec(text)?.[1]);
      const pick = c[n - 1] ?? c.find((x) => text.toLowerCase().includes(x.city.toLowerCase()));
      if (!pick) {
        reply(say("Which one? Say the number or the town.", { kind: "choices", options: c.map((x) => `${titleCase(x.address)}, ${titleCase(x.city)}`) }));
        break;
      }
      const parcels = await findParcels(parseAddress(pick.address)!);
      const p = parcels.find((x) => x.pin === pick.pin);
      if (p) await loadLot(r, p, text);
      break;
    }
    case "type": {
      const t = detectType(text);
      if (!t) {
        reply(say("Is it a fence or a shed? Those are the two PermitDo does so far.", { kind: "choices", options: ["Fence", "Shed"] }));
        break;
      }
      s.type = t;
      r.permit_type = t;
      r.title = `${t === "fence" ? "Fence" : "Shed"} at ${titleCase(r.address ?? "")}`;
      Object.assign(s.answers, prefillFrom(text, t));
      await askNext(r);
      break;
    }
    case "ask": {
      const q = QUESTIONS[s.type!].find((x) => x.id === s.ask);
      if (!q) {
        await askNext(r);
        break;
      }
      const res = q.read(text, s.answers);
      if (!res.ok) {
        reply(say(res.reason));
        break;
      }
      if (q.id === "value" && s.answers.valueCents === undefined) s.skippedValue = true;
      if (q.id === "location") s.locationText = s.answers.location;
      await askNext(r, `Got it: ${res.readBack}.`);
      break;
    }
    case "review":
    case "done": {
      if (s.step === "review" && isYes(text)) {
        s.step = "done";
        r.status = "ready";
        reply(say("Your permit is complete. The site plan and the filled application are in Plans, where you can preview them and download.", { kind: "ready" }));
        break;
      }
      const changed = await applyChange(r, text);
      if (!changed) reply(say(s.step === "done" ? "This permit is complete and in Plans. Tell me if anything needs to change, or start a new permit." : "Say \"looks good\" to finish, or tell me what to change, like \"move it left 5 feet\" or \"make it 8 feet tall\"."));
      break;
    }
    case "stopped":
      reply(say("This one can't go further here. Start a new permit for another address."));
      break;
  }
  return r;
}

async function findAndLoad(r: RequestRow, addr: ParsedAddress, text: string) {
  let parcels: ParcelMatch[];
  try {
    parcels = await findParcels(addr);
  } catch {
    r.messages.push(say("Couldn't reach Wake County's property records just now. Try again in a minute."));
    return;
  }
  if (!parcels.length) {
    r.messages.push(say(`I couldn't find ${addr.number} ${titleCase(addr.street)} in Wake County's property records. Check the house number and street name.`));
    return;
  }
  if (parcels.length > 1) {
    r.state.step = "pick_parcel";
    r.state.candidates = parcels.map((p) => ({ pin: p.pin, address: p.address, city: p.city }));
    r.messages.push(say("That address is in more than one town. Which one?", { kind: "choices", options: parcels.map((p) => `${titleCase(p.address)}, ${titleCase(p.city)}`) }));
    return;
  }
  await loadLot(r, parcels[0], text);
}

async function loadLot(r: RequestRow, p: ParcelMatch, text: string) {
  const s = r.state;
  r.address = `${p.address}, ${p.city}, NC${p.zip ? ` ${p.zip}` : ""}`;
  r.jurisdiction = p.jurisdiction;
  if (!supportedJurisdiction(p.jurisdiction)) {
    s.step = "stopped";
    r.status = "closed";
    r.messages.push(say(`${titleCase(p.address)} is under ${titleCase(p.city) || "another town"}'s rules. PermitDo does Raleigh right now, and the rest of Wake County is next. I'll let you know when ${titleCase(p.city) || "it"} is added.`));
    return;
  }
  const c = centroid(p.ring);
  let streets, buildings, zoning, overlays;
  try {
    [streets, buildings, zoning, overlays] = await Promise.all([streetsNear(p.ring), buildingsNear(p.ring), zoningAt(c), overlaysAt(c)]);
  } catch {
    r.messages.push(say("Couldn't reach the city's map data just now. Try again in a minute."));
    return;
  }
  const lotInput: LotInput = { ring: p.ring, streets, buildings, siteStreet: p.siteStreet };
  let lot: Lot;
  try {
    lot = analyzeLot(lotInput);
  } catch {
    s.step = "stopped";
    r.status = "closed";
    r.messages.push(say("I couldn't tell which side of this lot faces the street from the county's map, so I can't place anything safely. This one needs a person to look at it."));
    return;
  }
  r.lot = lotInput;
  r.parcel = { pin: p.pin, address: p.address, city: p.city, zip: p.zip, owner: p.owner, acres: p.acres, heatedArea: p.heatedArea, zoning, overlays };
  const facts = [
    { label: "Owner", value: titleCase(p.owner) },
    { label: "Zoning", value: zoning ? `${zoning.code} (${zoning.name})` : "Not found" },
    { label: "Lot", value: `${Math.round(lot.areaSqft).toLocaleString()} sq ft${lot.corner ? ", corner lot" : ""}` },
    { label: "Rules", value: `${JURISDICTIONS[p.jurisdiction]} UDO` },
    { label: "PIN", value: p.pin },
  ];
  const notes = [...overlays.map((o) => `${o.name}: ${o.note}`), ...(lot.house ? [] : ["The city's building map doesn't show the house on this lot, so I can't check how far things are from it. Double-check against the survey."])];
  if (zoning && !RESIDENTIAL.test(zoning.code)) {
    s.step = "stopped";
    r.status = "closed";
    r.messages.push(say(`${titleCase(p.address)} is zoned ${zoning.code}. PermitDo covers houses in Raleigh's residential districts (R-1 to R-10) so far.`, { kind: "lot", facts, notes }));
    return;
  }
  r.messages.push(say(`Found it: ${titleCase(p.address)}, ${titleCase(p.city)}.`, { kind: "lot", facts, notes }));
  if (!s.type) {
    s.step = "type";
    r.messages.push(say("Is it a fence or a shed?", { kind: "choices", options: ["Fence", "Shed"] }));
    return;
  }
  r.permit_type = s.type;
  r.title = `${s.type === "fence" ? "Fence" : "Shed"} at ${titleCase(p.address)}`;
  Object.assign(s.answers, prefillFrom(text, s.type));
  await askNext(r);
}

/** Ask the next missing question, or, when nothing's missing, place the structure and show the plan. */
async function askNext(r: RequestRow, prefix?: string) {
  const s = r.state;
  const skipped = !!s.skippedValue;
  const q = nextQuestion(s.type!, s.answers, skipped);
  if (q) {
    s.step = "ask";
    s.ask = q.id;
    r.messages.push(say(prefix ? `${prefix} ${q.prompt}` : q.prompt));
    return;
  }
  s.ask = undefined;
  if (prefix) r.messages.push(say(prefix));
  await showPlan(r);
}

async function showPlan(r: RequestRow, opts: { keepRect?: boolean } = {}) {
  const s = r.state;
  const lot = analyzeLot(r.lot!);
  const a = s.answers;
  s.step = "review";
  r.status = "chatting";
  if (s.type === "shed") {
    const spec = { width: a.width!, depth: a.depth!, height: a.height! };
    if (!opts.keepRect || !s.rect) {
      const intent = (await readPlacementAI(r.company_id, a.location ?? "")) ?? readPlacement(a.location ?? "");
      s.intent = intent;
      const pl = placeShed(lot, spec, intent, r.parcel?.heatedArea ?? null);
      if (!pl.rect) {
        s.rect = undefined;
        const blocking = pl.findings.filter((f) => f.level === "fail" && /Table (E|G)/.test(f.cite));
        const why = blocking.length ? blocking.map((f) => f.message).join(". ") : `There's no spot on this lot where a ${spec.width} by ${spec.depth} shed meets every setback`;
        r.messages.push(say(`A shed this size can't go on this lot: ${why}. Try a smaller size, like "make it 8 by 10".`, { kind: "plan", model: planModel(lot, {}), findings: pl.findings.filter((f) => f.level === "fail" && /Table (E|G)/.test(f.cite)), summary: [] }));
        return;
      }
      s.rect = pl.rect;
      const g = pl.gaps!;
      const summary = [
        `${Math.round(g.rear)} ft from the back lot line, ${Math.round(Math.min(g.left, g.right))} ft from the ${g.left < g.right ? "left" : "right"} side line`,
        shedPermit(spec).message,
        ...(pl.movedBy > 1 ? [`Moved about ${pl.movedBy} ft from where you described so it meets every rule`] : []),
      ];
      r.messages.push(say(`Here's where it goes, and everything checks out. ${ASK_OK} ${SHED_EXAMPLES}`, { kind: "plan", model: planModel(lot, { shed: { rect: pl.rect, ...spec } }), findings: pl.findings, summary, confirm: true }));
    } else {
      const findings = checkShed(lot, s.rect, spec, r.parcel?.heatedArea ?? null);
      const fails = findings.some((f) => f.level === "fail");
      r.messages.push(
        say(fails ? `That spot breaks a rule; see below. Tell me where to move it instead, like "move it right 3 feet".` : `Moved, and everything still checks out. ${ASK_OK}`, {
          kind: "plan",
          model: planModel(lot, { shed: { rect: s.rect, ...spec } }),
          findings,
          summary: [shedPermit(spec).message],
          confirm: !fails,
        }),
      );
    }
  } else {
    const layout = s.layout ?? readFenceLayout(a.location ?? "");
    s.layout = layout;
    const f = planFence(lot, layout, { height: a.height!, style: a.style! });
    const fails = f.findings.filter((x) => x.level === "fail");
    const summary = [`About ${f.length} ft of fence, measured along the lot lines`, "Raleigh needs a zoning permit for a new fence", ...(f.streetSegments.length ? ["The orange part is near a street, where lower limits apply"] : [])];
    r.messages.push(
      say(fails.length ? `About ${f.length} ft of fence, but it breaks a rule: ${fails[0].message}. Tell me what to change, like "make it 4 feet".` : `About ${f.length} ft of fence, and everything checks out. Does the length and layout look right, or should I change anything? You can say things like "just the back and sides" or "make it 4 feet tall".`, {
        kind: "plan",
        model: planModel(lot, { fence: { segments: f.segments, height: a.height!, styleLabel: styleLabel(a.style), length: f.length, streetSegments: f.streetSegments } }),
        findings: f.findings,
        summary,
        confirm: !fails.length,
      }),
    );
  }
}

/** Changes after the plan is shown: move it, resize it, a new height or style, a different spot. */
async function applyChange(r: RequestRow, text: string): Promise<boolean> {
  const s = r.state;
  const a = s.answers;
  if (s.type === "shed") {
    const size = readSize(text);
    const h = /\b(tall|high|height)\b/.test(text.toLowerCase()) ? readHeight(text) : null;
    if (size || h) {
      if (size) Object.assign(a, { width: size.width, depth: size.depth });
      if (h) a.height = h;
      await showPlan(r);
      return true;
    }
    if (s.rect) {
      const moved = nudge(s.rect, text);
      if (moved) {
        const lot = analyzeLot(r.lot!);
        const findings = checkShed(lot, moved, { width: a.width!, depth: a.depth!, height: a.height! }, r.parcel?.heatedArea ?? null);
        const fail = findings.find((f) => f.level === "fail");
        if (fail) {
          r.messages.push(say(`Can't move it there: ${fail.message}. It stays where it was.`));
          return true;
        }
        s.rect = moved;
        await showPlan(r, { keepRect: true });
        return true;
      }
    }
    if (/\b(back|front|left|right|corner|middle|near|by the)\b/i.test(text)) {
      a.location = text.slice(0, 300);
      await showPlan(r);
      return true;
    }
    return false;
  }
  const h = readHeight(text);
  const st = readStyle(text);
  const mentionsLayout = /\b(back|rear|left|right|around|whole|perimeter|just)\b/i.test(text);
  if (/\b(tall|high|feet|foot|ft|')/.test(text.toLowerCase()) && h) a.height = h;
  if (st && /privacy|picket|chain|vinyl|aluminum|wood|open|solid/i.test(text)) a.style = st;
  if (mentionsLayout) {
    a.location = text.slice(0, 300);
    s.layout = readFenceLayout(text);
  }
  if ((h && /\b(tall|high|feet|foot|ft)\b/i.test(text)) || st || mentionsLayout) {
    await showPlan(r);
    return true;
  }
  return false;
}

export function newRequest(companyId: string): Omit<RequestRow, "id"> {
  return { company_id: companyId, title: "New permit", permit_type: null, address: null, jurisdiction: null, parcel: null, lot: null, state: { step: "address", answers: {} }, messages: [], status: "chatting" };
}

export { RALEIGH_SOURCE };

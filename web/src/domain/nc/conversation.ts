/**
 * The permit conversation: what PermitDo asks for each kind of permit and how it reads the answers.
 * Pure code. Answers already given in the first message ("a 6 foot privacy fence") aren't asked again.
 */
import { parseAnswer, spokenNumber } from "../fill/answers";
import type { FrameRect } from "./geometry";
import type { FenceLayout, PlacementIntent } from "./placement";
import type { FenceStyle } from "./raleigh";

export type PermitType = "fence" | "shed";

export interface ChatState {
  step: "address" | "pick_parcel" | "type" | "ask" | "review" | "done" | "stopped";
  type?: PermitType;
  /** The question being asked now. */
  ask?: string;
  answers: Answers;
  candidates?: { pin: string; address: string; city: string }[];
  /** Where the structure ended up (lot frame, feet). */
  rect?: FrameRect;
  layout?: FenceLayout;
  intent?: PlacementIntent;
  locationText?: string;
  /** They said "skip" to the job value: leave it blank on the application. */
  skippedValue?: boolean;
}

export interface Answers {
  width?: number;
  depth?: number;
  height?: number;
  style?: FenceStyle;
  location?: string;
  valueCents?: number;
}

export function detectType(text: string): PermitType | null {
  const t = text.toLowerCase();
  if (/\bfenc(e|es|ing)\b/.test(t)) return "fence";
  if (/\b(shed|storage (building|shed)|accessory (building|structure)|outbuilding|workshop|she-?shed|playhouse)\b/.test(t)) return "shed";
  return null;
}

/**
 * A change of mind mid-chat: "actually it's a shed", "make it a fence instead", or just "a shed" while
 * a fence is under way. Not a mention of the other kind as a landmark ("fence behind the shed").
 */
export function detectSwitch(text: string, current: PermitType): PermitType | null {
  const t = text.toLowerCase().trim();
  const other: PermitType = current === "fence" ? "shed" : "fence";
  const word = other === "fence" ? "fenc(?:e|es|ing)" : "(?:she-?shed|shed|storage building|accessory building|accessory structure|outbuilding|workshop|playhouse)";
  if (!new RegExp(`\\b${word}\\b`).test(t)) return null;
  // "I want a shed", "make it a shed", "it's a shed instead": clearly the new job
  const wants = new RegExp(`\\b(want|need|building|build|putting|put up|it'?s|its|it is|make it|do|doing|switch(?: it)? to|change(?: it)? to|go with)\\s+(a|an)?\\s*(\\d+\\s*(?:x|by)\\s*\\d+\\s*)?${word}`).test(t);
  const changed = /\b(actually|instead|switch|change it|rather|wrong|i meant|scratch that|never ?mind|not a)\b/.test(t);
  // "behind the shed", "next to the fence": a landmark, not a new job
  const landmark = new RegExp(`\\b(behind|beside|next to|near|by|around|past|from|between|along|to|of|off|against|inside)\\s+(the|my|our|their|his|her|an?)?\\s*(old|existing|new)?\\s*${word}\\b`).test(t);
  if (wants) return other;
  if (landmark) return null;
  if (changed) return other;
  // just the other kind on its own: "shed", "a shed", "a 10x12 shed", "shed permit"
  return new RegExp(`^(a|an)?\\s*(\\d+\\s*(?:x|by)\\s*\\d+\\s*)?${word}( permit)?[.!]?$`).test(t) ? other : null;
}

const NUM = String.raw`(\d+(?:\.\d+)?|[a-z]+(?:-[a-z]+)?)`;
const FEET = String.raw`(?:\s*(?:-\s*)?(?:feet|foot|ft|')\.?)?`;

/** The first number said right before `after` ("8 feet long", "seven feet at its peak"), in feet. */
function numberBefore(text: string, after: string): number | null {
  for (const m of text.toLowerCase().matchAll(new RegExp(`${NUM}${FEET}\\s*${after}`, "g"))) {
    const n = spokenNumber(m[1]);
    if (n && n > 0 && n < 200) return n;
  }
  return null;
}

/** "10 by 12", "10x12", "ten by twelve feet", or "8 feet long and 5 feet wide". */
export function readSize(text: string): { width: number; depth: number } | null {
  const t = text.toLowerCase().replace(/feet|foot|ft|'/g, " ");
  const m = /(\d+(?:\.\d+)?|[a-z]+(?:[\s-][a-z]+)?)\s*(?:x|by|×)\s*(\d+(?:\.\d+)?|[a-z]+(?:[\s-][a-z]+)?)/.exec(t);
  if (m) {
    const a = spokenNumber(m[1]);
    const b = spokenNumber(m[2]);
    if (a && b && a <= 200 && b <= 200) return { width: a, depth: b };
  }
  const wide = numberBefore(text, String.raw`(?:wide|in width)\b`);
  const long = numberBefore(text, String.raw`(?:long|deep|in length)\b`);
  return wide && long ? { width: wide, depth: long } : null;
}

/** A height said with "tall", "high" or "at the peak". */
function readStatedHeight(text: string): number | null {
  return numberBefore(text, String.raw`(?:tall|high|in height|at (?:its|the) (?:peak|top|highest)|to the (?:peak|top))\b`);
}

const PRICE_WORDS = String.raw`(?:job is|job's|costs?|cost is|worth|price is|priced at|charging|quoted(?: at)?|contract is)\s*(?:around|about|roughly|like|maybe)?\s*`;
/** A number followed by a street name is a house number, not a price. */
const NOT_ADDRESS = String.raw`(?!\s+[a-z]+(?:\s+[a-z]+)?\s+(?:st|street|rd|road|dr|drive|ave|avenue|ln|lane|ct|court|way|blvd|pl|place|cir|circle|trl|trail|pkwy|parkway)\b)`;

/** "$3,000", "3000 dollars", "3k", "job is around 2500". */
export function readMoney(text: string): number | null {
  const t = text.toLowerCase();
  const m =
    /\$\s*(\d[\d,]*(?:\.\d+)?)\s*(k\b)?/.exec(t) ??
    /(\d[\d,]*(?:\.\d+)?)\s*(k\b)?\s*(?:dollars|bucks)/.exec(t) ??
    /(\d+(?:\.\d+)?)(k)\b/.exec(t) ??
    new RegExp(`${PRICE_WORDS}(\\d[\\d,]{2,}(?:\\.\\d+)?)()(?![\\d,]|\\.\\d)(?!\\s*(?:feet|foot|ft|'|inches|yards|by|x)\\b)${NOT_ADDRESS}`).exec(t);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, "")) * (m[2] ? 1000 : 1);
  return n > 0 && n < 10_000_000 ? n : null;
}

export function readStyle(text: string): FenceStyle | null {
  const t = text.toLowerCase();
  if (/chain[\s-]?link|cyclone/.test(t)) return "chain_link";
  if (/picket|split[\s-]?rail|rail|open|spaced|aluminum|wrought|ornamental/.test(t)) return "picket";
  if (/privacy|solid|board|stockade|shadowbox|vinyl privacy|wood/.test(t)) return "privacy";
  if (/vinyl|other|metal|composite/.test(t)) return "other";
  return null;
}

/** A height in feet from "6 foot", "six feet", "6'", "72 inches". */
export function readHeight(text: string): number | null {
  const t = text.toLowerCase();
  const inch = /(\d+(?:\.\d+)?)\s*(?:inches|inch|in\b|")/.exec(t);
  if (inch) return Math.round((Number(inch[1]) / 12) * 10) / 10;
  const ft = /(\d+(?:\.\d+)?|[a-z]+(?:[\s-][a-z]+)?)\s*(?:-\s*)?(?:feet|foot|ft|')\s*(?:tall|high)?/.exec(t);
  if (ft) {
    const n = spokenNumber(ft[1]);
    if (n && n > 0 && n < 40) return n;
  }
  const bare = spokenNumber(t);
  return bare && bare > 0 && bare < 40 ? bare : null;
}

export interface Question {
  id: string;
  prompt: string;
  /** Reads an answer into the answers object, or says what's wrong with it. */
  read: (text: string, a: Answers) => { ok: true; readBack: string } | { ok: false; reason: string };
}

const fmtFt = (n: number) => `${Math.round(n * 10) / 10} ft`;

const valueQ: Question = {
  id: "value",
  prompt: "What's the job worth, in dollars? It goes on the application.",
  read: (text, a) => {
    const r = parseAnswer("money", text, true);
    if (!r.ok) return { ok: false, reason: r.reason };
    if ("skipped" in r) {
      a.valueCents = undefined;
      return { ok: true, readBack: "left blank" };
    }
    a.valueCents = Math.round(Number(r.value.replace(/,/g, "")) * 100);
    return { ok: true, readBack: r.readBack };
  },
};

export const QUESTIONS: Record<PermitType, Question[]> = {
  shed: [
    {
      id: "size",
      prompt: "How big is the shed? Like 10 by 12.",
      read: (text, a) => {
        const s = readSize(text);
        if (!s) return { ok: false, reason: "Say the size like 10 by 12." };
        a.width = s.width;
        a.depth = s.depth;
        return { ok: true, readBack: `${s.width} by ${s.depth} feet` };
      },
    },
    {
      id: "height",
      prompt: "How tall will it be at the peak?",
      read: (text, a) => {
        const h = readHeight(text);
        if (!h) return { ok: false, reason: "Say the height in feet, like 10 feet." };
        a.height = h;
        return { ok: true, readBack: fmtFt(h) };
      },
    },
    {
      id: "location",
      prompt: "Where on the lot does the customer want it? Like \"back left corner\" or \"in the back near the road\".",
      read: (text, a) => {
        if (text.trim().length < 3) return { ok: false, reason: "Tell me where on the lot, like back left corner." };
        a.location = text.trim().slice(0, 300);
        return { ok: true, readBack: a.location };
      },
    },
    valueQ,
  ],
  fence: [
    {
      id: "height",
      prompt: "How tall is the fence?",
      read: (text, a) => {
        const h = readHeight(text);
        if (!h) return { ok: false, reason: "Say the height in feet, like 6 feet." };
        a.height = h;
        return { ok: true, readBack: fmtFt(h) };
      },
    },
    {
      id: "style",
      prompt: "What kind of fence: wood privacy, picket, chain link, or something else?",
      read: (text, a) => {
        const s = readStyle(text);
        if (!s) return { ok: false, reason: "Say privacy, picket, chain link, or other." };
        a.style = s;
        return { ok: true, readBack: s === "chain_link" ? "chain link" : s };
      },
    },
    {
      id: "location",
      prompt: "Where does it go? Like \"around the backyard\" or \"just along the back line\".",
      read: (text, a) => {
        if (text.trim().length < 3) return { ok: false, reason: "Tell me where it runs, like around the backyard." };
        a.location = text.trim().slice(0, 300);
        return { ok: true, readBack: a.location };
      },
    },
    valueQ,
  ],
};

/** Pulls whatever the first message already says (size, height, style, location) so it isn't asked again. */
export function prefillFrom(text: string, type: PermitType): Answers {
  const a: Answers = {};
  const t = text.toLowerCase();
  if (type === "shed") {
    const s = readSize(t);
    if (s) Object.assign(a, { width: s.width, depth: s.depth });
    const h = readStatedHeight(t);
    if (h) a.height = h;
  } else {
    const h = /(\d+(?:\.\d+)?|six|four|eight|five|seven|three)\s*(?:-\s*)?(?:ft|foot|feet|')\b/.exec(t);
    if (h) a.height = spokenNumber(h[1]) ?? undefined;
    const s = readStyle(t);
    if (s && /privacy|picket|chain|vinyl|aluminum|wood/.test(t)) a.style = s;
  }
  if (/\b(back|rear|backyard|front|left|right|corner|side|around)\b/.test(t) && /\b(in|on|along|around|near|at)\s+the\b/.test(t)) {
    const m = /\b((?:in|on|along|around|near|at)\s+the\b.*)$/.exec(text.trim());
    // "in the back left corner at 1017 Flanders St": the address isn't part of the spot.
    if (m) a.location = m[1].replace(/[\s,]+(?:at|on|for)\s+\d+\s+[\s\S]*$/i, "").replace(/[\s,.]+$/, "").slice(0, 300);
  }
  const money = readMoney(text);
  if (money) a.valueCents = Math.round(money * 100);
  return a;
}

/** A location answer without the price said in the same breath: "back corner, job is 2500" → "back corner". */
export function stripPrice(location: string): string {
  const parts = location.split(/(?<=[,.;])\s*|\s+(?=and (?:the )?(?:job|it|price|cost))/i);
  const kept = parts.filter((p) => readMoney(p) === null);
  return (kept.length ? kept.join(" ") : location).replace(/[\s,;]+$/, "").replace(/\s+and$/i, "").trim();
}

/** Newer answers win; anything they don't say keeps its old value. */
export function mergeAnswers(a: Answers, b: Answers): Answers {
  const out: Answers = { ...a };
  for (const [k, v] of Object.entries(b) as [keyof Answers, Answers[keyof Answers]][]) if (v !== undefined && v !== null) (out as Record<string, unknown>)[k] = v;
  return out;
}

/** Reads back what changed between two sets of answers: "a 8 by 5 ft shed, 7 ft tall, $3,000". */
export function describeNew(before: Answers, after: Answers, type: PermitType): string | null {
  const parts: string[] = [];
  if ((after.width !== before.width || after.depth !== before.depth) && after.width && after.depth) parts.push(`${after.width} by ${after.depth} feet`);
  if (after.height !== before.height && after.height) parts.push(`${fmtFt(after.height)} ${type === "shed" ? "tall at the peak" : "tall"}`);
  if (after.style !== before.style && after.style) parts.push(after.style === "chain_link" ? "chain link" : after.style);
  if (after.location !== before.location && after.location) parts.push(`location "${after.location}"`);
  if (after.valueCents !== before.valueCents && after.valueCents !== undefined) parts.push(`$${(after.valueCents / 100).toLocaleString("en-US")}`);
  return parts.length ? parts.join(", ") : null;
}

const has: Record<string, (a: Answers) => boolean> = {
  size: (a) => !!a.width && !!a.depth,
  height: (a) => !!a.height,
  style: (a) => !!a.style,
  location: (a) => !!a.location,
  value: (a) => a.valueCents !== undefined,
};

/** The next question to ask, or null when everything needed is known. `skippedValue` = they said skip. */
export function nextQuestion(type: PermitType, a: Answers, skippedValue: boolean): Question | null {
  return QUESTIONS[type].find((q) => !(has[q.id]?.(a) || (q.id === "value" && skippedValue))) ?? null;
}

const YES = /^\s*(y|yes|yeah|yep|yup|looks good|good|great|correct|that'?s (right|good|it)|perfect|ok(ay)?|sure|do it|go ahead|confirm|sounds good|all good)\b/i;

/** Every word a plain yes can be made of. One word from outside this list means they said something more. */
const YES_WORDS = new Set(
  "y yes yeah yep yup ok okay sure good great perfect correct right confirm confirmed fine awesome cool looks look sounds that thats that's this it its it's is all to me us for i im i'm we we're let lets let's do go ahead send finish done the plan permit works work a and so please thanks thank you man buddy sir bro now just love like happy with".split(" "),
);

/**
 * A yes to the plan, with nothing else attached. "Yeah but move it left 5 feet" and "ok make it 8 feet
 * tall" start with a yes and ask for a change, so they aren't one: finishing on those would file the
 * wrong plan. When in doubt this says no, and the chat asks again.
 */
export function isYes(t: string): boolean {
  const said = t.toLowerCase().replace(/[\u2018\u2019]/g, "'");
  if (!YES.test(said)) return false;
  const words = said.match(/[a-z0-9']+/g) ?? [];
  return words.every((w) => YES_WORDS.has(w));
}

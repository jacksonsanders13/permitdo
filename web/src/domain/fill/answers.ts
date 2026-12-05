/**
 * Turning a spoken or typed answer into a form value. Pure code: the AI never decides what goes in
 * a field. Speech-to-text gives us words like "three oh five, five five five..."; these parsers
 * accept those and the usual typed forms, and say what they understood so it can be read back.
 */
export type AnswerKind = "text" | "phone" | "email" | "zip" | "state" | "money" | "number" | "count" | "yesno" | "date" | "list";

export type Parsed = { ok: true; value: string; readBack: string } | { ok: true; skipped: true } | { ok: false; reason: string };

const SKIP = /^(skip|pass|next|none|n\/?a|no idea|not sure|don'?t know|i don'?t know|leave (it )?blank|blank)\.?$/i;

const DIGIT_WORDS: Record<string, string> = { zero: "0", oh: "0", o: "0", one: "1", two: "2", to: "2", too: "2", three: "3", four: "4", for: "4", five: "5", six: "6", seven: "7", eight: "8", ate: "8", nine: "9" };
const NUMBER_WORDS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

/** "three oh five five five five" → "305555"; digits pass through; other words are dropped. */
export function spokenDigits(s: string): string {
  return s
    .toLowerCase()
    .split(/[\s,.-]+/)
    .map((w) => (/^\d+$/.test(w) ? w : (DIGIT_WORDS[w] ?? "")))
    .join("");
}

/** Small spoken numbers ("twelve", "twenty three") or digits ("12", "1,234.5"). Null if neither. */
export function spokenNumber(s: string): number | null {
  const clean = s.toLowerCase().replace(/[$,]/g, "").trim();
  const m = /-?\d+(\.\d+)?/.exec(clean);
  if (m) return Number(m[0]);
  let total = 0;
  let seen = false;
  for (const w of clean.split(/[\s-]+/)) {
    if (w in NUMBER_WORDS) {
      total += NUMBER_WORDS[w];
      seen = true;
    } else if (w === "hundred" && seen) total *= 100;
    else if (w === "and" || w === "a") continue;
  }
  return seen ? total : null;
}

const STATES = new Set("AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" "));
const STATE_NAMES: Record<string, string> = { florida: "FL", georgia: "GA", "new york": "NY", "new jersey": "NJ", texas: "TX", california: "CA", alabama: "AL", "north carolina": "NC", "south carolina": "SC", tennessee: "TN", ohio: "OH", pennsylvania: "PA", illinois: "IL", massachusetts: "MA", virginia: "VA" };

const sayDigits = (d: string) => d.split("").join(" ");

export function parseAnswer(kind: AnswerKind, raw: string, optional = false): Parsed {
  const s = raw.trim().replace(/\s+/g, " ");
  if (!s || SKIP.test(s)) return optional || SKIP.test(s) ? { ok: true, skipped: true } : { ok: false, reason: "I didn't catch that. Say it again, or say skip." };

  switch (kind) {
    case "text":
    case "list": {
      const value = s.replace(/[.]$/, "");
      return { ok: true, value, readBack: value };
    }
    case "phone": {
      const d = spokenDigits(s).replace(/^1(?=\d{10}$)/, "");
      if (d.length !== 10) return { ok: false, reason: "That doesn't sound like a 10-digit phone number. Try again." };
      const value = `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
      return { ok: true, value, readBack: sayDigits(d) };
    }
    case "email": {
      const value = s.toLowerCase().replace(/\s+at\s+/g, "@").replace(/\s+dot\s+/g, ".").replace(/\s+/g, "");
      if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(value)) return { ok: false, reason: "That doesn't look like an email address. Try spelling it, or say skip." };
      return { ok: true, value, readBack: value };
    }
    case "zip": {
      const d = spokenDigits(s);
      if (!/^\d{5}(\d{4})?$/.test(d)) return { ok: false, reason: "A ZIP code is 5 digits. Try again." };
      return { ok: true, value: d.length === 9 ? `${d.slice(0, 5)}-${d.slice(5)}` : d, readBack: sayDigits(d.slice(0, 5)) };
    }
    case "state": {
      const up = s.toUpperCase().replace(/[^A-Z ]/g, "").trim();
      const code = STATES.has(up) ? up : STATE_NAMES[s.toLowerCase().replace(/[.]/g, "")];
      if (!code) return { ok: false, reason: "Say the state, like North Carolina." };
      return { ok: true, value: code, readBack: code };
    }
    case "money": {
      // "18 thousand", "18k", "1.2 million": the number times its word.
      const base = spokenNumber(s.replace(/\b(thousand|million|k)\b/gi, " "));
      const scale = /\bmillion\b/i.test(s) ? 1_000_000 : /\b(thousand|k)\b/i.test(s) || /\dk\b/i.test(s) ? 1000 : 1;
      const n = base === null ? null : base * scale;
      if (n === null || n < 0 || n > 100_000_000) return { ok: false, reason: "Say the dollar amount, like 18,450." };
      const value = n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      return { ok: true, value, readBack: `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}` };
    }
    case "number":
    case "count": {
      const n = spokenNumber(s);
      if (n === null || n < 0 || (kind === "count" && !Number.isInteger(n))) return { ok: false, reason: kind === "count" ? "Say how many, like 4." : "Say a number." };
      return { ok: true, value: String(n), readBack: String(n) };
    }
    case "yesno": {
      if (/^(y|yes|yeah|yep|yup|correct|right|sure|it is|they do|same)\b/i.test(s)) return { ok: true, value: "yes", readBack: "yes" };
      if (/^(n|no|nope|nah|not|different)\b/i.test(s)) return { ok: true, value: "no", readBack: "no" };
      return { ok: false, reason: "Say yes or no." };
    }
    case "date": {
      if (/^today$/i.test(s)) {
        const today = new Date().toLocaleDateString("en-US", { timeZone: "America/New_York" });
        return { ok: true, value: today, readBack: "today" };
      }
      const t = Date.parse(s);
      if (Number.isNaN(t)) return { ok: false, reason: "Say a date, like December 3rd, 2026." };
      const value = new Date(t).toLocaleDateString("en-US", { timeZone: "UTC" });
      return { ok: true, value, readBack: value };
    }
  }
}

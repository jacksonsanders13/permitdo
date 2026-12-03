import "server-only";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { PDFCheckBox, PDFDocument, PDFDropdown, PDFOptionList, PDFRadioGroup, PDFTextField } from "pdf-lib";
import { z } from "zod";
import type { AnswerKind } from "@/domain/fill/answers";
import type { FillQuestion } from "@/domain/fill/questions";
import { AI_MODEL, aiClient, aiConfigured } from "@/lib/ai/client";

/**
 * Quick fill for any fillable PDF. Code lists the form's fields; Claude reads the form once and
 * writes one plain question per thing to fill, skipping signatures, notary blocks and office-use
 * boxes. Code then checks every field it named really exists. Answers are matched to fields by code.
 */
export const FORM_PROMPT_VERSION = "form-questions-2026-12-03.1";

export interface FormField {
  name: string;
  type: "text" | "check" | "choice";
  options?: string[];
  page: number;
  multiline?: boolean;
}

export async function readFormFields(bytes: Uint8Array): Promise<FormField[]> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pages = doc.getPages();
  const out: FormField[] = [];
  for (const f of doc.getForm().getFields()) {
    const w = f.acroField.getWidgets()[0];
    const page = w ? pages.findIndex((p) => p.ref === w.P()) + 1 : 0;
    if (f instanceof PDFTextField) out.push({ name: f.getName(), type: "text", page, multiline: f.isMultiline() });
    else if (f instanceof PDFCheckBox) out.push({ name: f.getName(), type: "check", page });
    else if (f instanceof PDFDropdown || f instanceof PDFOptionList || f instanceof PDFRadioGroup) out.push({ name: f.getName(), type: "choice", options: f.getOptions().filter((o) => o.trim()), page });
    // signatures and buttons are never filled
  }
  return out.slice(0, 250);
}

export const PREFILL_KEYS = ["company_name", "company_street", "company_city", "company_state", "company_zip", "company_phone", "company_email", "qualifier_name", "license_number"] as const;
export type PrefillKey = (typeof PREFILL_KEYS)[number];
export type GeneratedQuestion = FillQuestion & { prefill?: PrefillKey };

const KINDS = ["text", "phone", "email", "zip", "state", "money", "number", "count", "yesno", "date", "list"] as const;

const Schema = z.object({
  title: z.string(),
  questions: z.array(
    z.object({
      prompt: z.string(),
      kind: z.enum(KINDS),
      optional: z.boolean(),
      prefill: z.enum(PREFILL_KEYS).nullable(),
      fields: z.array(z.object({ name: z.string(), type: z.enum(["text", "check", "choice"]), on_value: z.string().nullable() })),
    }),
  ),
});

const SYSTEM = `You turn a building-permit application into a short spoken interview for a licensed contractor in Florida, who answers by voice on a phone. Code, not you, fills the form from their answers.

Rules:
- One question per thing to fill, in the order the form reads. Group fields that take the same answer (a name repeated on page 2) into one question. Split addresses into street, city, state and ZIP questions when the form has separate boxes.
- Write questions the way a helpful office manager would say them: short, plain, no form jargon ("Who owns the property?", not "Enter Owner Name").
- Never ask about or include signatures, initials, notary blocks, seals, dates of signing, "for office use only" boxes, permit numbers the department assigns, or fee amounts. Leave them out.
- kind tells code how to read the answer: phone, email, zip, state (2 letters), money, number, count (whole number), yesno, date, list (several items), or text.
- For a checkbox, the question is a yes/no question; set the field's on_value to "yes" (or "no" if the box means the opposite). For a checkbox group where one is chosen, ask one text question and list each box as a check field with on_value set to the answer that ticks it.
- For a dropdown or radio choice, use type "choice"; code matches the answer to the options.
- optional is true when the field is often blank on a residential window or door replacement.
- prefill: if the field is the contracting company's name, address, phone, email, the qualifier's name or the license number, set prefill to that key (code fills it from the company's profile and won't ask). Otherwise null.
- Use field names exactly as given. Only use fields from the list.
- title: what the form is, in a few words (like "Broward County building permit application").`;

export async function questionsFromForm(bytes: Uint8Array, fields: FormField[], fileName: string): Promise<{ title: string; questions: GeneratedQuestion[]; ai: boolean }> {
  if (!aiConfigured()) return { title: fileName.replace(/\.pdf$/i, ""), questions: fallbackQuestions(fields), ai: false };
  const response = await aiClient().beta.messages.parse({
    model: AI_MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SYSTEM,
    output_config: { effort: "medium", format: betaZodOutputFormat(Schema) },
    messages: [
      {
        role: "user",
        content: [
          { type: "document", source: { type: "base64", media_type: "application/pdf", data: Buffer.from(bytes).toString("base64") } },
          { type: "text", text: `The form "${fileName}" has these fillable fields (name, type, page, options):\n${JSON.stringify(fields.map((f) => [f.name, f.type, f.page, f.options ?? null]))}` },
        ],
      },
    ],
  });
  if (response.stop_reason === "refusal" || !response.parsed_output) throw new Error("AI_UNPARSEABLE");
  return { title: response.parsed_output.title.slice(0, 120), questions: validate(response.parsed_output.questions, fields), ai: true };
}

/** Keeps only fields that exist, with their real types; drops questions left with nothing to fill. */
export function validate(raw: z.infer<typeof Schema>["questions"], fields: FormField[]): GeneratedQuestion[] {
  const byName = new Map(fields.map((f) => [f.name, f]));
  const used = new Set<string>();
  const out: GeneratedQuestion[] = [];
  raw.forEach((x, i) => {
    const fs = x.fields
      .filter((f) => byName.has(f.name) && !used.has(`${f.name}|${f.on_value ?? ""}`))
      .map((f) => ({ name: f.name, type: byName.get(f.name)!.type, onValue: f.on_value ?? undefined }));
    if (!fs.length) return;
    fs.forEach((f) => used.add(`${f.name}|${f.onValue ?? ""}`));
    out.push({ id: `q${i + 1}`, prompt: x.prompt.slice(0, 200), kind: x.kind as AnswerKind, optional: x.optional, fields: fs, prefill: x.prefill ?? undefined });
  });
  return out;
}

const SKIP_FIELD = /sign|signature|initial|notary|seal|office use|for office|permit\s*(no|number|#)|fee|clear|reset|print|submit/i;
const humanize = (name: string) => name.replace(/[_.\[\]]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/\s+/g, " ").trim();

/** Without AI: one plain question per field, from its name. Rougher, but it works. */
export function fallbackQuestions(fields: FormField[]): GeneratedQuestion[] {
  return fields
    .filter((f) => !SKIP_FIELD.test(f.name) && !/^\d+$/.test(f.name.trim()))
    .map((f, i) => {
      const label = humanize(f.name);
      const kind: AnswerKind = f.type === "check" ? "yesno" : /phone|tel|fax/i.test(label) ? "phone" : /e-?mail/i.test(label) ? "email" : /\bzip\b/i.test(label) ? "zip" : /\bstate\b/i.test(label) ? "state" : /value|cost|amount|\$/i.test(label) ? "money" : "text";
      const prompt = f.type === "check" ? `Should "${label}" be checked?` : f.type === "choice" ? `What goes in "${label}"? The choices are ${(f.options ?? []).slice(0, 6).join(", ")}.` : `What goes in "${label}"?`;
      return { id: `f${i + 1}`, prompt, kind, optional: true, fields: [{ name: f.name, type: f.type }] };
    });
}

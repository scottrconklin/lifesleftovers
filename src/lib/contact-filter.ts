/**
 * Keeping deals on the platform (SPEC "Make leaving awkward"): before payment, public questions
 * and answers can't carry phone numbers, emails, or words like Venmo, Zelle, Cash App or
 * "text me". After payment, chat blocks nothing.
 *
 * Catches the common ways people slip these in (spaced-out digits, "name at gmail dot com",
 * $cashtags). It won't catch everything, and isn't meant to: the point is to make leaving
 * awkward, not to police hard.
 */

export type ContactFinding = "phone" | "email" | "payment-app" | "contact-request";
export type ContactCheck = { ok: true } | { ok: false; found: ContactFinding };

/** Ten or eleven digits with spaces, dots, dashes or brackets between them. */
const PHONE = /(?:\d[\s().\-_/]{0,3}){9,10}\d/;
const SPELLED_DIGITS =
  /\b(?:(?:zero|one|two|three|four|five|six|seven|eight|nine|oh)[\s,.-]*){7,}/i;
const EMAIL =
  /[a-z0-9._%+-]+\s*(?:@|\(at\)|\[at\]|\sat\s)\s*[a-z0-9-]+(?:\s*(?:\.|\(dot\)|\[dot\]|\sdot\s)\s*[a-z0-9-]+)*\s*(?:\.|\(dot\)|\[dot\]|\sdot\s)\s*(?:com|net|org|edu|us|io|co|me)\b/i;
const PAYMENT_APP =
  /\b(?:venmo|zelle|cash\s*app|paypal|pay\s*pal|apple\s*cash|chime|whats\s*app|telegram)\b|(?:^|\s)\$[a-z][a-z0-9_-]{2,}/i;
const CONTACT_REQUEST =
  /\b(?:text|call|email|e-mail|dm|message|msg|hit)\s+me\b|\bmy\s+(?:number|cell|phone|email|e-mail)\b|\bphone\s+number\b|\bemail\s+address\b/i;

export function checkContactDetails(text: string): ContactCheck {
  if (EMAIL.test(text)) return { ok: false, found: "email" };
  if (PHONE.test(text) || SPELLED_DIGITS.test(text)) return { ok: false, found: "phone" };
  if (PAYMENT_APP.test(text)) return { ok: false, found: "payment-app" };
  if (CONTACT_REQUEST.test(text)) return { ok: false, found: "contact-request" };
  return { ok: true };
}

/** What we tell the person, in plain words. */
export const CONTACT_BLOCKED_MESSAGE =
  "To keep everyone safe, phone numbers, emails and outside payment apps can't go here. Private chat opens once the winner pays.";

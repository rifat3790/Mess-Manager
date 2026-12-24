import { BANGLA } from './bangla';

export type Language = 'en' | 'bn';
export const LANGUAGES: { value: Language; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'bn', label: 'বাংলা' },
];

/* The source text is English. Bangla comes from the table in bangla.ts.
   PreferencesProvider sets the language and draws the page again when it changes. */
let language: Language = 'en';
export const getLanguage = () => language;
export const setLanguage = (next: Language) => {
  language = next;
};

const fill = (text: string, values: unknown[]) => text.replace(/\{(\d+)\}/g, (_, index) => String(values[index]));

/** "1 days" becomes "1 day". Bangla nouns do not change after a number. */
const singular = (text: string) =>
  text
    .replace(/(^|[^\d.,])1 ((?:open |new |more )?)(day|meal|vote|poll|payment|record|time|hour|month|mess|member|user|subscription|device)(?:e?s)\b/g, (_, before, word, noun) => `${before}1 ${word}${noun}`)
    .replace(/(^|[^\d.,])1 people\b/g, (_, before) => `${before}1 person`)
    .replace(/(^|[^\d.,])1 entries\b/g, (_, before) => `${before}1 entry`);

/** Text in the user's language: t`Save` or t`Hello ${name}`. */
export function t(source: TemplateStringsArray | string, ...values: unknown[]) {
  const key = typeof source === 'string' ? source : source.reduce((text, part, index) => `${text}{${index - 1}}${part}`);
  if (language === 'bn') return fill(BANGLA[key] || key, values);
  return values.length ? singular(fill(key, values)) : key;
}

/* Messages from the server. They arrive with their values filled in, some of the older ones in Bangla. */

interface Pattern {
  match: RegExp;
  to: string;
  weight: number;
}
let tables: Record<Language, { exact: Map<string, string>; patterns: Pattern[] }> | undefined;

function buildTables() {
  const make = (pairs: [string, string][]) => ({
    exact: new Map(pairs),
    patterns: pairs
      .filter(([from]) => from.includes('{0}') && from.replace(/\{\d+\}/g, '').trim().length > 6)
      .map(([from, to]): Pattern => {
        const order: number[] = [];
        const body = from
          .replace(/[.*+?^$()|[\]\\]/g, '\\$&')
          .replace(/\{(\d+)\}/g, (_, index) => (order.push(Number(index)), '([\\s\\S]+?)'));
        // Placeholders can appear in another order in the other language.
        const position = to.replace(/\{(\d+)\}/g, (_, index) => `{${order.indexOf(Number(index))}}`);
        return { match: new RegExp(`^${body}$`), to: position, weight: from.length };
      })
      .sort((a, b) => b.weight - a.weight),
  });
  const pairs = Object.entries(BANGLA);
  return { bn: make(pairs), en: make(pairs.map(([english, bangla]) => [bangla, english])) };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const BANGLA_MONTHS = ['জানু', 'ফেব', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুল', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টো', 'নভে', 'ডিসে'];

/** Numbers and short dates inside a message. Names and other words stay as they are. */
function localizeValue(value: string, language: Language) {
  const known = tables![language].exact.get(value);
  if (known) return known;
  if (language === 'bn' && /^[\d,.\s৳−-]+$|^\d{1,2} [A-Z][a-z]{2}( \d{4})?$/.test(value)) {
    return value.replace(/\d/g, (digit) => '০১২৩৪৫৬৭৮৯'[Number(digit)]).replace(/[A-Z][a-z]{2}/, (name) => BANGLA_MONTHS[MONTHS.indexOf(name)] ?? name);
  }
  if (language === 'en') {
    const latin = value.replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x09e6));
    const month = BANGLA_MONTHS.findIndex((name) => latin.includes(` ${name}`));
    return month < 0 ? latin : latin.replace(BANGLA_MONTHS[month], MONTHS[month]);
  }
  return value;
}

/** The server passes the language of the person who will read the message. */
export function translate(message: string, to: Language = language) {
  tables ??= buildTables();
  const { exact, patterns } = tables[to];
  const known = exact.get(message);
  if (known) return known;
  for (const { match, to: result } of patterns) {
    const found = match.exec(message);
    if (!found) continue;
    const text = fill(result, found.slice(1).map((value) => localizeValue(value, to)));
    return to === 'en' ? singular(text) : text;
  }
  return message;
}

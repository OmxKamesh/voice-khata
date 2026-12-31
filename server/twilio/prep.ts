// Phone-line transcript fixes applied before the shared parser.
// The shared parser (src/parser) misses some Bengali "six hundred" spellings, so a
// correction like "না, ছয়শো" was read as a plain "no". Fixed here so the web app's
// parser and its 164 tests stay untouched.
const FIXES: [RegExp, string][] = [
  [/ছয়শো|ছয়শ|ছশো/g, " chhe sau "],
  [/চারশো|চারশ/g, " char sau "],
  [/\bchh?oy\s?(sho|shoh|show|so)\b/g, " chhe sau "],
  [/\bchh?o\s?(sho|shoh|show)\b/g, " chhe sau "],
  // Romanised Bengali "yes" (hyan / haen) is not mapped to haan by the shared parser.
  [/^\s*(ji\s+)?(hyan|hyaan|haen|hein)(\s+ji)?\s*[.!]?\s*$/gi, "haan"],
];

export function prepTranscript(text: string): string {
  let s = text.normalize("NFC");
  for (const [re, to] of FIXES) s = s.replace(re, to);
  return s.replace(/\s+/g, " ").trim();
}

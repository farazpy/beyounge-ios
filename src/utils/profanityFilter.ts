const BLOCKED_WORDS = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'cunt',
  'dick',
  'slut',
  'whore',
  'nigger',
  'faggot',
];

export function containsProfanity(text: string): boolean {
  const lower = text.toLowerCase();
  return BLOCKED_WORDS.some((w) => new RegExp(`\\b${w}\\b`, 'i').test(lower));
}

export function sanitizeText(text: string): string {
  let out = text;
  for (const w of BLOCKED_WORDS) {
    out = out.replace(new RegExp(`\\b${w}\\b`, 'gi'), '***');
  }
  return out;
}

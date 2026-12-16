export type ReportCategory = 'inappropriate' | 'harassment' | 'spam' | 'impersonation' | 'other';

export interface ReportReasonOption {
  value: ReportCategory;
  label: string;
}

export const REPORT_REASON_OPTIONS: readonly ReportReasonOption[] = [
  { value: 'inappropriate', label: 'Inappropriate or offensive content' },
  { value: 'harassment', label: 'Harassment, slurs, or hate speech' },
  { value: 'spam', label: 'Spam or promotional links' },
  { value: 'impersonation', label: 'Impersonation or misleading info' },
  { value: 'other', label: 'Other' },
] as const;

export const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'mod',
  'moderator',
  'support',
  'staff',
  'lifttrove',
  'official',
  'system',
  'root',
  'help',
  'billing',
  'security',
  'owner',
]);

// Whole-word severe profanity, slurs, hate speech, and sexually explicit terms
// (carefully scoped to avoid false positives on fitness terms like snatch, jerk, mass, pass, classic).
const PROHIBITED_WORD_PATTERNS: readonly RegExp[] = [
  /\b(?:fuck(?:er|ing|ed|s|tard)?|motherfucker(?:s)?|shit(?:ty|head|hole)?|bullshit|bitch(?:es|ing|y)?|asshole(?:s)?|dumbass(?:es)?|jackass(?:es)?|dipshit|cocksucker(?:s)?|cunt(?:s)?|twat(?:s)?|whore(?:s)?|slut(?:s|ty)?|dickhead(?:s)?|prick(?:s)?|wanker(?:s)?|bastard(?:s)?)\b/i,
  /\b(?:nigg(?:er|ers|a|as)|faggot(?:s)?|fag(?:s)?|kike(?:s)?|spic(?:s)?|chink(?:s)?|wetback(?:s)?|tranny|retard(?:ed|s)?)\b/i,
  /\b(?:porn(?:ography)?|hentai|blowjob(?:s)?|handjob(?:s)?|masturbat(?:e|ion|ing)|pedophil(?:e|es|ia)|nazi(?:s)?|hitler|kys)\b/i,
];

const URL_PATTERN = /(?:https?:\/\/|www\.|[a-z0-9-]+\.(?:com|net|org|io|gg|xyz|ru|cn|me|co|ly|link|shop|store)\b)/i;

const LEETSPEAK_MAP: Record<string, string> = {
  '@': 'a',
  '0': 'o',
  '1': 'i',
  '!': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '$': 's',
  '7': 't',
  '8': 'b',
};

export function normalizeModerationText(raw: string): string {
  const stripped = raw
    .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  return stripped
    .split('')
    .map((ch) => LEETSPEAK_MAP[ch] ?? ch)
    .join('');
}

export interface TextModerationOptions {
  fieldLabel: string;
  maxLength?: number;
  blockLinks?: boolean;
  isUsername?: boolean;
}

/**
 * Returns an error message if user-authored text violates moderation/length/link rules,
 * or null if the text is safe to submit.
 */
export function validateCleanText(
  value: string | null | undefined,
  options: TextModerationOptions
): string | null {
  const raw = (value ?? '').trim();
  if (!raw) return null;

  if (options.maxLength && raw.length > options.maxLength) {
    return `${options.fieldLabel} cannot exceed ${options.maxLength} characters.`;
  }

  if (options.blockLinks && URL_PATTERN.test(raw)) {
    return `${options.fieldLabel} cannot contain links or web addresses.`;
  }

  const normalized = normalizeModerationText(raw);
  const candidates = [raw.toLowerCase(), normalized];

  if (options.isUsername) {
    const collapsed = normalized.replace(/[_\s-]+/g, '');
    if (RESERVED_USERNAMES.has(collapsed) || RESERVED_USERNAMES.has(normalized)) {
      return `The username "@${raw}" is reserved.`;
    }
    candidates.push(collapsed);
  }

  for (const candidate of candidates) {
    for (const rx of PROHIBITED_WORD_PATTERNS) {
      if (rx.test(candidate)) {
        return `${options.fieldLabel} contains inappropriate language. Please choose different wording.`;
      }
    }
  }

  return null;
}

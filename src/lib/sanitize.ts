/**
 * Plain-text sanitization and injection-pattern guard for all user-supplied text fields.
 *
 * Guarantees that all text written to Firestore or sent to API routes is clean plain text:
 * - Strips NULL bytes, ASCII control characters, and Unicode Bidi spoofing characters.
 * - Optionally preserves newlines for multiline fields (letters, gift clues, tree greeting),
 *   or flattens newlines to spaces and strips `<` and `>` for single-line fields.
 * - Detects HTML/script/URI/event-handler injection payloads before any write occurs.
 */

export const UNSAFE_PAYLOAD_ERROR = 'Metin alanlarına HTML veya kod eklenemez.';
export const DISALLOWED_SINGLE_LINE_ERROR =
  'Tek satırlık alanlara <, > veya satır sonu karakterleri eklenemez.';

/**
 * NULL bytes, ASCII control chars (\u0000-\u0008, \u000B, \u000C, \u000E-\u001F, \u007F)
 * and Unicode Bidi spoofing override/isolate characters (\u202A-\u202E, \u2066-\u2069).
 * Note: \u0009 (TAB), \u000A (LF), and \u000D (CR) are handled separately according to `allowNewlines`.
 */
// eslint-disable-next-line no-control-regex
const CONTROL_AND_BIDI_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;

/**
 * Patterns mirroring Firestore `isSafePlainText` (plus extended HTML/event guards):
 * - Dangerous HTML tags (allows harmless expressions like `<3`)
 * - Dangerous URI schemes (`javascript:`, `vbscript:`, `data:`)
 * - Inline DOM event handlers (`onerror=`, `onload=`, `onclick=`, etc.)
 * Evaluated after stripping control/bidi characters so split-token bypasses (e.g. `<scr\0ipt`) are caught.
 */
const UNSAFE_PAYLOAD_PATTERNS: readonly RegExp[] = [
  /<\s*\/?\s*(?:script|iframe|svg|img|object|embed|style|link|meta|base|form|input|button|details|marquee|math|template|body|html)\b/i,
  /(?:javascript|vbscript|data)\s*:/i,
  /\bon(?:error|load|click|dblclick|mousedown|mouseup|mouseover|mouseout|mousemove|mouseenter|mouseleave|focus|blur|input|change|submit|reset|keydown|keyup|keypress|toggle|animationstart|transitionend|pointerenter|pointerdown|contextmenu|wheel|drag|drop|copy|cut|paste)\s*=/i,
  /\bsrcdoc\s*=/i,
  /\bexpression\s*\(/i,
];

const SINGLE_LINE_DISALLOWED_REGEX = /[<>\r\n]/;

/**
 * Detects HTML/code injection payloads such as `<script`, `<iframe`, `<svg`, `<img`,
 * `javascript:`, `vbscript:`, `data:`, `onerror=`, etc.
 * Normal text expressions like `<3` return false.
 */
export function containsUnsafePayload(input: string): boolean {
  if (typeof input !== 'string' || input.length === 0) {
    return false;
  }
  const normalized = input.replace(CONTROL_AND_BIDI_REGEX, '');
  return UNSAFE_PAYLOAD_PATTERNS.some((pattern) => pattern.test(normalized));
}

/**
 * Detects characters forbidden in Firestore `isSafeSingleLine` fields (`<`, `>`, `\r`, `\n`).
 */
export function hasDisallowedSingleLineChars(input: string): boolean {
  if (typeof input !== 'string' || input.length === 0) {
    return false;
  }
  const normalized = input.replace(CONTROL_AND_BIDI_REGEX, '');
  return SINGLE_LINE_DISALLOWED_REGEX.test(normalized);
}

/**
 * Sanitizes user-supplied text into clean plain text:
 * 1. Strips NULL bytes, ASCII control chars (\u0000-\u0008, \u000B, \u000C, \u000E-\u001F, \u007F),
 *    and Unicode Bidi spoofing chars (\u202A-\u202E, \u2066-\u2069).
 * 2. When `allowNewlines` is false: replaces newlines (\r\n, \r, \n) and tabs with spaces and
 *    strips `<` and `>` characters.
 *    When `allowNewlines` is true: normalizes \r\n and \r to \n (preserving only newlines)
 *    and replaces tabs with spaces.
 * 3. Applies `.trim()` and truncates to `maxLength` characters.
 */
export function sanitizePlainText(
  input: string,
  maxLength: number,
  allowNewlines = false,
): string {
  if (typeof input !== 'string') {
    return '';
  }

  let cleaned = input.replace(CONTROL_AND_BIDI_REGEX, '');

  if (allowNewlines) {
    cleaned = cleaned.replace(/\r\n?/g, '\n').replace(/\t/g, ' ');
  } else {
    cleaned = cleaned
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/[<>]/g, '');
  }

  cleaned = cleaned.trim();

  if (Number.isFinite(maxLength) && maxLength >= 0 && cleaned.length > maxLength) {
    cleaned = cleaned.slice(0, maxLength).trimEnd();
  }

  return cleaned;
}

export type SanitizeErrorCode = 'UNSAFE_TEXT' | 'SINGLE_LINE_INVALID';

export class SanitizeError extends Error {
  public readonly code: SanitizeErrorCode;

  constructor(code: SanitizeErrorCode, message: string) {
    super(message);
    this.name = 'SanitizeError';
    this.code = code;
  }
}

/**
 * Validates that none of the provided raw user inputs contain unsafe HTML/code payloads.
 * Throws `SanitizeError('UNSAFE_TEXT', UNSAFE_PAYLOAD_ERROR)` if any value fails inspection.
 */
export function assertNoUnsafePayload(...values: Array<string | null | undefined>): void {
  for (const val of values) {
    if (typeof val === 'string' && containsUnsafePayload(val)) {
      throw new SanitizeError('UNSAFE_TEXT', UNSAFE_PAYLOAD_ERROR);
    }
  }
}

/**
 * Validates single-line inputs against both `isSafePlainText` and Firestore's `isSafeSingleLine`
 * rule (no `<`, `>`, `\r`, or `\n`).
 */
export function assertSafeSingleLine(...values: Array<string | null | undefined>): void {
  for (const val of values) {
    if (typeof val !== 'string') continue;
    if (containsUnsafePayload(val)) {
      throw new SanitizeError('UNSAFE_TEXT', UNSAFE_PAYLOAD_ERROR);
    }
    if (hasDisallowedSingleLineChars(val)) {
      throw new SanitizeError('SINGLE_LINE_INVALID', DISALLOWED_SINGLE_LINE_ERROR);
    }
  }
}

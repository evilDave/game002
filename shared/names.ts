/** The longest name a player may have, in characters (an emoji counts as one). */
export const MAX_NAME_LENGTH = 20;

/**
 * A player's name as it will be kept: trimmed, with runs of spaces, tabs and new lines made one
 * space. Undefined if it is not text, is empty, is too long or holds control characters.
 */
export function cleanName(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const name = raw.normalize('NFC').replace(/\s+/gu, ' ').trim();
  if (name.length === 0 || [...name].length > MAX_NAME_LENGTH) return undefined;
  // Control and formatting characters (such as text-direction overrides) are not allowed.
  if (/[\p{Cc}\p{Cf}]/u.test(name)) return undefined;
  return name;
}

/** A name for a player who has not chosen one: "Driver" and four digits. */
export function suggestName(random: () => number): string {
  return `Driver ${1000 + Math.floor(random() * 9000)}`;
}

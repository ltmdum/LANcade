import crypto from 'crypto';

const KEY_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generate a random access key for embedding in invite URLs.
 * @param length Length of the key to generate.
 * @returns Random key string.
 */
export function randomKey(length: number): string {
  const bytes = crypto.randomBytes(length);
  let value = '';
  for (let i = 0; i < length; i += 1) {
    value += KEY_CHARS[bytes[i] % KEY_CHARS.length];
  }
  return value;
}

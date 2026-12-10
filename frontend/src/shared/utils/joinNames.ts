/**
 * Join names for a sentence: "Bob", "Bob and Carol", "Bob, Carol and Dave".
 * @param names The names, in order.
 * @returns The names joined.
 */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

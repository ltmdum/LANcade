interface StatusLineProps {
  message: string;
  className: string;
}

/**
 * A one-line message above a word box ("Accepted.", "Already used by Jane."). It keeps its line
 * when empty, so a message appearing doesn't push the box down while someone is typing.
 * @param props The message and the line's class.
 * @returns Status line element.
 */
export function StatusLine({ message, className }: StatusLineProps) {
  return <p className={className} aria-live="polite">{message || ' '}</p>;
}

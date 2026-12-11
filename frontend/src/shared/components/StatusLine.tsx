import type { InputStatus } from '../utils/inputStatus';
import './StatusLine.css';

interface StatusLineProps {
  message: string;
  className: string;
  /** How the last word went, which colours the message green or red. */
  status?: InputStatus;
}

/**
 * A one-line message above a word box ("Accepted.", "Already used by Jane."): grey, or green after
 * an accepted word and red after a rejected one. It keeps its line when empty, so a message
 * appearing doesn't push the box down while someone is typing.
 * @param props The message, the line's class, and how the last word went.
 * @returns Status line element.
 */
export function StatusLine({ message, className, status }: StatusLineProps) {
  return <p className={`status-line${status ? ` status-line-${status}` : ''} ${className}`} aria-live="polite">{message || '\u00a0'}</p>;
}

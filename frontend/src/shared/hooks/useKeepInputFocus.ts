import { useCallback, useRef, type MouseEvent } from 'react';

/**
 * Keep the on-screen keyboard up while someone submits word after word: a tap on the submit
 * button doesn't take focus from the text box, and focus goes back to the box after submitting.
 * @returns A ref for the text box, a mouse-down handler for the button, and a function to refocus.
 */
export function useKeepInputFocus() {
  const inputRef = useRef<HTMLInputElement>(null);
  const holdFocus = useCallback((event: MouseEvent) => event.preventDefault(), []);
  const refocus = useCallback(() => inputRef.current?.focus(), []);
  return { inputRef, holdFocus, refocus };
}

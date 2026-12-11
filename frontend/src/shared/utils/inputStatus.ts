/** How the last word in a text box went: accepted, rejected, or nothing yet. */
export type InputStatus = 'success' | 'error' | '';

/**
 * The class that outlines a text box green after an accepted word or red after a rejected one.
 * The outline shows while the box keeps focus, so it stays visible with the keyboard up.
 * @param status How the last word went.
 * @returns The class, or '' for no outline.
 */
export function inputStatusClass(status: InputStatus | undefined): string {
  return status ? `input-${status}` : '';
}

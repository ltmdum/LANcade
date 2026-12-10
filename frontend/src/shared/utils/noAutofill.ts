/**
 * Props for every box players type into. Chrome on Android shows a strip of saved passwords,
 * cards and addresses above the keyboard for ordinary text boxes, which covers the box being
 * typed in. It leaves search boxes alone. autoComplete off stops desktop browsers suggesting past
 * entries, and enterKeyHint keeps "Go" on the keyboard's Enter key instead of a magnifying glass.
 */
export const NO_AUTOFILL = { type: 'search', autoComplete: 'off', enterKeyHint: 'go' } as const;

/** NO_AUTOFILL for whole numbers: the number pad, with Done on its Enter key. */
export const NO_AUTOFILL_NUMBER = { ...NO_AUTOFILL, inputMode: 'numeric', enterKeyHint: 'done' } as const;

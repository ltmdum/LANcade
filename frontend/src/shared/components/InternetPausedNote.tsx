import { useState } from 'react';
import { Notice } from './Notice';

/** Remembers, for this tab, that the player has read the note. */
const DISMISSED_KEY = 'internetNoteDismissed';

/**
 * On a beacon: the phone has no internet while it's on the party Wi-Fi, so messages,
 * notifications and app stores don't work. Says so until the player dismisses it.
 * @returns Notice element, or nothing once dismissed.
 */
export function InternetPausedNote() {
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem(DISMISSED_KEY) !== null);
  if (dismissed) return null;
  const dismiss = () => {
    sessionStorage.setItem(DISMISSED_KEY, '1');
    setDismissed(true);
  };
  return <Notice onDismiss={dismiss}>Your phone's internet is paused while you're on the party Wi-Fi.</Notice>;
}

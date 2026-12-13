import type { ReactNode } from 'react';
import './Notice.css';

/** How a notice stands out: accent for good news, warning for bad, danger for worse, neutral otherwise. */
export type NoticeTone = 'accent' | 'warning' | 'danger' | 'neutral';

interface NoticeProps {
  tone?: NoticeTone;
  /** Fade out over 5 seconds, for a notice that goes away on its own. */
  fading?: boolean;
  /** Called when the player dismisses it; without it, the notice can't be dismissed. */
  onDismiss?: () => void;
  children: ReactNode;
}

/**
 * A one-line notice above the game, such as "Dave was ejected.".
 * @param props The tone, whether it fades out, what dismissing it does, and the message.
 * @returns Notice element.
 */
export function Notice({ tone = 'neutral', fading = false, onDismiss, children }: NoticeProps) {
  return (
    <div className={`notice notice-${tone}${fading ? ' notice-fading' : ''}`} role="status">
      {children}
      {onDismiss && <button type="button" className="notice-dismiss" aria-label="Dismiss" onClick={onDismiss}>×</button>}
    </div>
  );
}

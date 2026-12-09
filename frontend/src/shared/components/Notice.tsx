import type { ReactNode } from 'react';
import './Notice.css';

/** How a notice stands out: accent for good news, warning for bad, danger for worse, neutral otherwise. */
export type NoticeTone = 'accent' | 'warning' | 'danger' | 'neutral';

interface NoticeProps {
  tone?: NoticeTone;
  /** Fade out over 5 seconds, for a notice that goes away on its own. */
  fading?: boolean;
  children: ReactNode;
}

/**
 * A one-line notice above the game, such as "Dave was ejected.".
 * @param props The tone, whether it fades out, and the message.
 * @returns Notice element.
 */
export function Notice({ tone = 'neutral', fading = false, children }: NoticeProps) {
  return (
    <div className={`notice notice-${tone}${fading ? ' notice-fading' : ''}`} role="status">
      {children}
    </div>
  );
}

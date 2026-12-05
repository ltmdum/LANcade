import type { ReactNode } from 'react';
import './Notice.css';

/** How a notice stands out: accent for good news, warning for bad, neutral otherwise. */
export type NoticeTone = 'accent' | 'warning' | 'neutral';

interface NoticeProps {
  tone?: NoticeTone;
  children: ReactNode;
}

/**
 * A one-line notice above the game, such as "Dave was ejected.".
 * @param props The tone and the message.
 * @returns Notice element.
 */
export function Notice({ tone = 'neutral', children }: NoticeProps) {
  return (
    <div className={`notice notice-${tone}`} role="status">
      {children}
    </div>
  );
}

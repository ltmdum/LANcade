import { useState } from 'react';
import { InviteQr } from './InviteQr';
import { LineIcon } from './LineIcon';

interface InviteCardProps {
  /** The full link players join with. */
  url: string;
  /** Whether the card starts open: while the Game Master is the only one here. */
  openAtFirst: boolean;
}

/**
 * Share the join link with someone: copies it where the system share sheet isn't available.
 * @param url The join link.
 * @returns What happened, for a short confirmation, or null when the share sheet handled it.
 */
async function shareLink(url: string): Promise<string | null> {
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Join the party', url });
    } catch { /* closed without sharing */ }
    return null;
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'Link copied';
  } catch {
    return url;
  }
}

/**
 * Invite friends: a button that opens in place into a QR code and a Share link button.
 * @param props The join link and whether to start open.
 * @returns Invite card element.
 */
export function InviteCard({ url, openAtFirst }: InviteCardProps) {
  const [choice, setChoice] = useState<boolean | null>(null);
  const [shared, setShared] = useState<string | null>(null);
  const open = choice ?? openAtFirst;

  if (!open) {
    return (
      <button type="button" className="lobby-invite-button" onClick={() => setChoice(true)}>
        <LineIcon name="plus" />Invite friends
      </button>
    );
  }
  return (
    <section className="lobby-card lobby-invite" aria-label="Invite friends">
      <div className="lobby-row">
        <b>Invite friends</b>
        <button type="button" className="lobby-link" onClick={() => setChoice(false)}>Close</button>
      </div>
      <InviteQr url={url} />
      <p className="lobby-sub">Must be on the same Wi-Fi</p>
      <button type="button" className="lobby-invite-button" onClick={async () => setShared(await shareLink(url))}>
        <LineIcon name="share" />Share link
      </button>
      {shared && <p className="lobby-sub" role="status">{shared}</p>}
    </section>
  );
}

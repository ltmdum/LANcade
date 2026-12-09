import { useState } from 'react';
import { InviteQr } from './InviteQr';
import { LineIcon } from './LineIcon';

interface InviteCardProps {
  /** The full link players join with. */
  url: string;
  /** Whether the card starts open: while the Game Master is the only one here. */
  openAtFirst: boolean;
}

/** The app's side of the WebView, present when the page is shown inside the LANcade app. */
interface AppBridge {
  postMessage: (message: string) => void;
}

/**
 * Copy text without the clipboard API, which browsers only offer on secure (https) pages. The
 * LANcade server is plain http on the local network, so this is usually the way that works.
 * @param text What to copy.
 * @returns Whether it was copied.
 */
function copyOnInsecurePage(text: string): boolean {
  const before = document.activeElement as HTMLElement | null;
  const box = document.createElement('textarea');
  box.value = text;
  box.readOnly = true;
  box.className = 'lobby-copy-box';
  document.body.appendChild(box);
  box.focus();
  box.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    box.remove();
    before?.focus();
  }
}

/**
 * Share the join link with someone. Inside the app, the app opens the phone's share sheet; in a
 * browser, the system share sheet where there is one, or else the link is copied.
 * @param url The join link.
 * @returns What happened, for a short confirmation, or null when a share sheet handled it.
 */
async function shareLink(url: string): Promise<string | null> {
  const app = (window as Window & { ReactNativeWebView?: AppBridge }).ReactNativeWebView;
  if (app) {
    app.postMessage(JSON.stringify({ type: 'share-link', url }));
    return null;
  }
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
    return copyOnInsecurePage(url) ? 'Link copied' : url;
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

import { useEffect, useRef, useState } from 'react';
import type { AdminTakeoverState } from '@lancade/shared';
import { claimTakeover, requestTakeover } from '../utils/api';
import { Notice } from './Notice';
import './AdminTakeoverBanner.css';

interface AdminTakeoverBannerProps {
  takeover: AdminTakeoverState;
  /** The current player viewing. */
  playerId: string;
  accessKey: string;
  /** Called with the new admin key once this player has taken over. */
  onBecameAdmin: (adminKey: string) => void;
}

/**
 * Lets a player take over as admin when the admin may be offline: offers it,
 * says who has asked, and once the request is granted, claims the new admin
 * key with the private token the request returned.
 * @param props Take-over state, the viewer and what to do once they are admin.
 * @returns Banner element, or null when there is nothing to show.
 */
export function AdminTakeoverBanner({ takeover, playerId, accessKey, onBecameAdmin }: AdminTakeoverBannerProps) {
  const [token, setToken] = useState<string | null>(null);
  const sawOwnRequest = useRef(false);
  const { request } = takeover;

  /**
   * Try to swap the token for the admin key.
   * @param claimToken The token from the request.
   * @returns True once this player is admin.
   */
  async function claim(claimToken: string): Promise<boolean> {
    const { response, data } = await claimTakeover(claimToken, accessKey);
    if (response.ok) onBecameAdmin(data.key);
    return response.ok;
  }

  /** Ask to take over, becoming admin at once if there was nobody to ask. */
  async function ask() {
    const { response, data } = await requestTakeover(playerId, accessKey);
    if (!response.ok) return;
    setToken(data.token);
    await claim(data.token);
  }

  useEffect(() => {
    if (!token) return;
    if (request?.playerId === playerId) {
      sawOwnRequest.current = true;
    } else if (sawOwnRequest.current && !request) {
      // The admin has answered, or the time to answer ran out.
      sawOwnRequest.current = false;
      claim(token).then((granted) => {
        if (!granted) setToken(null);
      });
    }
  }, [request, token, playerId, accessKey, onBecameAdmin]);

  if (request?.playerId === playerId) return <Notice tone="warning">Asking the admin…</Notice>;
  if (request) return <Notice tone="warning">{request.name} has asked to take over.</Notice>;
  if (!takeover.available) return null;

  return (
    <button type="button" className="admin-takeover-offer" onClick={ask}>
      {takeover.noAdminYet ? 'Tap to become the admin.' : 'The admin may be offline. Tap to take over.'}
    </button>
  );
}

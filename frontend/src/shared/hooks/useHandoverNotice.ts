import { useEffect, useState } from 'react';

const BECAME_ADMIN_KEY = 'becameAdmin';

/**
 * Remember, for the admin page about to load, that this player has just
 * taken over as admin.
 */
export function markBecameAdmin(): void {
  sessionStorage.setItem(BECAME_ADMIN_KEY, '1');
}

/**
 * The one-off notice after a take-over: "You're now the admin." on the new
 * admin's page, or "Alice is now the admin." on the player page the old
 * admin's link now leads to. Each shows once; a reload doesn't repeat it.
 * @param isAdmin Whether this is the admin page.
 * @returns The notice, or null.
 */
export function useHandoverNotice(isAdmin: boolean): string | null {
  const [notice] = useState(() => {
    if (isAdmin) return sessionStorage.getItem(BECAME_ADMIN_KEY) ? "You're now the admin." : null;
    const newAdmin = new URLSearchParams(window.location.search).get('newAdmin');
    return newAdmin ? `${newAdmin} is now the admin.` : null;
  });

  useEffect(() => {
    sessionStorage.removeItem(BECAME_ADMIN_KEY);
    if (window.location.search.includes('newAdmin=')) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  return notice;
}

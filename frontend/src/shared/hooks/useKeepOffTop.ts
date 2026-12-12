import { useEffect } from 'react';

/**
 * Keep the page a pixel taller than the window and scrolled a pixel down. Android's Wi-Fi
 * sign-in window reloads the page on any downward drag that starts at the very top, before the
 * page sees it (even on a number field or a wheel), so this keeps it from ever being at the top.
 * @param enabled Whether to do it: only in captive-portal mode.
 */
export function useKeepOffTop(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return undefined;
    const root = document.documentElement;
    const nudge = () => {
      if (window.scrollY < 1) window.scrollTo(0, 1);
    };
    const fit = () => {
      root.style.setProperty('--window-height', `${window.innerHeight}px`);
      nudge();
    };
    root.classList.add('keep-off-top');
    fit();
    window.addEventListener('resize', fit);
    window.addEventListener('scroll', nudge, { passive: true });
    window.addEventListener('touchend', nudge, { passive: true });
    return () => {
      root.classList.remove('keep-off-top');
      window.removeEventListener('resize', fit);
      window.removeEventListener('scroll', nudge);
      window.removeEventListener('touchend', nudge);
    };
  }, [enabled]);
}

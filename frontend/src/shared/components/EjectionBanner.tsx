import type { EjectionNotice } from '@lancade/shared';
import { Notice } from './Notice';

interface EjectionBannerProps {
  notice: EjectionNotice;
}

/**
 * Banner shown to everyone after the admin ejects a player while the game is
 * underway, so nobody wonders where they went or why the round ended.
 * @param props The ejection to announce.
 * @returns Banner element.
 */
export function EjectionBanner({ notice }: EjectionBannerProps) {
  return (
    <Notice>
      {notice.roundEnded ? `${notice.name} was ejected, so the round ended.` : `${notice.name} was ejected.`}
    </Notice>
  );
}

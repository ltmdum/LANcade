import type { EjectionNotice } from '@lancade/shared';
import { Notice } from './Notice';

const CONSEQUENCE = {
  round: ', so the round ended.',
  game: ', so the game ended. Not enough players.',
};

interface EjectionBannerProps {
  notice: EjectionNotice;
}

/**
 * Banner shown to everyone after the Game Master ejects a player while the game is
 * underway, so nobody wonders where they went or why the round or game ended.
 * @param props The ejection to announce.
 * @returns Banner element.
 */
export function EjectionBanner({ notice }: EjectionBannerProps) {
  return <Notice>{`${notice.name} was ejected${notice.ended ? CONSEQUENCE[notice.ended] : '.'}`}</Notice>;
}

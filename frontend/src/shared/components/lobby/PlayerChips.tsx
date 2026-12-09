import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { PlayerInfo } from '@lancade/shared';
import { PlayerAvatar } from '../PlayerAvatar';
import './PlayerChips.css';

interface PlayerChipsProps {
  players: PlayerInfo[];
  colours: Record<string, number>;
  offlineIds: string[];
  /** Eject a player; left out where nobody may be ejected. */
  onEject?: (playerId: string) => void;
  /** The Game Master's player ID, to label their chip; left out where they aren't among the chips. */
  gameMasterId?: string | null;
}

/** Where the Eject bubble goes: after which chip, and how far across its arrow points. */
interface BubblePlace {
  afterIndex: number;
  centre: number;
}

/**
 * Find where the Eject bubble goes: on its own line after the last chip in the tapped chip's
 * row, pointing up at the tapped chip.
 * @param box The element holding the chips.
 * @param playerId The tapped player.
 * @returns Where to put the bubble, or null if that player's chip is gone.
 */
export function placeBubble(box: HTMLElement, playerId: string): BubblePlace | null {
  const chips = [...box.querySelectorAll<HTMLElement>('[data-chip]')];
  const tapped = chips.find((chip) => chip.dataset.chip === playerId);
  if (!tapped) return null;
  const afterIndex = chips.reduce((last, chip, index) => (chip.offsetTop === tapped.offsetTop ? index : last), 0);
  return { afterIndex, centre: tapped.offsetLeft + tapped.offsetWidth / 2 };
}

/**
 * The bubble with the Eject button, on its own line.
 * @param props Where its arrow points, and what Eject does.
 * @returns Bubble element.
 */
function EjectBubble({ centre, onEject }: { centre: number; onEject: () => void }) {
  return (
    <div className="lobby-bubble-row" style={{ '--bubble-centre': `${centre}px` } as CSSProperties}>
      <span className="lobby-bubble">
        <button type="button" className="lobby-eject" onClick={onEject}>Eject</button>
      </span>
    </div>
  );
}

/**
 * Everyone else here, as chips in their colours, the Game Master labelled. Where ejecting is
 * allowed, tapping one shows an Eject button under it.
 * @param props The players, their colours, who's offline, how to eject, and who the Game Master is.
 * @returns Chips element.
 */
export function PlayerChips({ players, colours, offlineIds, onEject, gameMasterId }: PlayerChipsProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [place, setPlace] = useState<BubblePlace | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  const measure = useCallback(() => {
    const found = selected && boxRef.current ? placeBubble(boxRef.current, selected) : null;
    setPlace(found);
    if (selected && !found) setSelected(null);
  }, [selected]);

  useLayoutEffect(measure, [measure, players]);
  useLayoutEffect(() => {
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure]);

  return (
    <div className="lobby-chips" ref={boxRef}>
      {players.map((player, index) => (
        <ChipWithBubble key={player.id} player={player} colour={colours[player.id]} offline={offlineIds.includes(player.id)} isGameMaster={player.id === gameMasterId}
          selected={selected === player.id} onTap={onEject ? () => setSelected(selected === player.id ? null : player.id) : undefined}
          bubble={place && selected && place.afterIndex === index ? place.centre : null}
          onEject={() => { if (selected) onEject?.(selected); setSelected(null); }} />
      ))}
    </div>
  );
}

interface ChipProps {
  player: PlayerInfo;
  colour?: number;
  offline: boolean;
  isGameMaster: boolean;
  selected: boolean;
  onTap?: () => void;
  /** Where the Eject bubble's arrow points, when the bubble follows this chip. */
  bubble: number | null;
  onEject: () => void;
}

/**
 * One player's chip, followed by the Eject bubble when it belongs after this chip.
 * @param props The player and the chip's state.
 * @returns Chip element, and the bubble when it goes here.
 */
function ChipWithBubble({ player, colour, offline, isGameMaster, selected, onTap, bubble, onEject }: ChipProps) {
  const className = `lobby-chip${selected ? ' lobby-chip-selected' : ''}${offline ? ' lobby-chip-away' : ''}`;
  return (
    <>
      <button type="button" className={className} data-chip={player.id} onClick={onTap} disabled={!onTap} aria-expanded={onTap ? selected : undefined}>
        <PlayerAvatar name={player.name} colour={colour} />
        <span className="lobby-chip-name name-cut">{player.name}</span>
        {isGameMaster && <span className="lobby-chip-game-master">Game Master</span>}
        {offline && <span className="lobby-away">away</span>}
      </button>
      {bubble !== null && <EjectBubble centre={bubble} onEject={onEject} />}
    </>
  );
}

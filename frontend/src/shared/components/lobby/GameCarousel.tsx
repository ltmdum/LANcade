import { useState, type ReactNode } from 'react';
import type { GameCatalogueEntry } from '@lancade/shared';
import { FullGuideLink, GameExplainer } from '../GameExplainer';
import { AllGamesSheet } from './AllGamesSheet';
import { playersLine } from './playersLine';
import { useCarouselRow } from './useCarouselRow';
import './GameCarousel.css';

/** The little the lobby knows of a game before the games arrive. */
export type PlayableGame = Pick<GameCatalogueEntry, 'id' | 'shortName' | 'minPlayers'>;

interface GameCarouselProps {
  /** Every enabled game, in the order they're shown. */
  games: GameCatalogueEntry[];
  /** The next game, on the server. */
  selected: PlayableGame;
  /** How many players are here, to say which games need more. */
  playerCount: number;
  /** The next game's options, to show under the cards. */
  options: ReactNode;
  /** Make a game the next game, resolving to whether the server took it. */
  onChoose: (gameId: string) => Promise<boolean>;
  /** The button that plays a game, for under the options. */
  play: (game: PlayableGame) => ReactNode;
}

/**
 * The next game, as a row of cards the Game Master swipes through (or steps through with the
 * arrows and dots). Whichever card comes to the middle becomes the next game straight away, so
 * its options and Play button show under the cards and everyone's lobby follows along; All games
 * jumps straight to one. The cards only explain the games, so they're all the same height.
 * @param props The games, the one chosen, how many are here, its options, what choosing does, and the Play button.
 * @returns Next game section.
 */
export function GameCarousel(props: GameCarouselProps) {
  const { games, onChoose } = props;
  const selectedGameId = props.selected.id;
  const { row, shown, goTo, onScroll, release } = useCarouselRow(games, selectedGameId, onChoose);
  const [listOpen, setListOpen] = useState(false);

  if (games.length === 0) {
    return (
      <section className="lobby-section" aria-label="Next game">
        <h2 className="lobby-label">Next game</h2>
        <div className="game-carousel-card">
          <span className="how-to-play-name">{props.selected.shortName}</span>
        </div>
        {props.options}
        {props.play(props.selected)}
      </section>
    );
  }
  return (
    <section className="lobby-section" aria-label="Next game">
      <div className="lobby-row">
        <h2 className="lobby-label">{`Next game · ${shown + 1} of ${games.length}`}</h2>
        <button type="button" className="lobby-link" onClick={() => setListOpen(true)}>All games</button>
      </div>
      <div className="game-carousel" ref={row} onScroll={onScroll} onPointerDown={release} onWheel={release}>
        {games.map((game) => (
          <GameCard key={game.id} game={game} who={playersLine(game, props.playerCount)} />
        ))}
      </div>
      <CarouselSteps games={games} shown={shown} onGo={goTo} />
      {props.options}
      {props.play(games[shown])}
      {listOpen && (
        <AllGamesSheet games={games} shown={shown} playerCount={props.playerCount} onClose={() => setListOpen(false)}
          onPick={(index) => { setListOpen(false); goTo(index); }} />
      )}
    </section>
  );
}

interface GameCardProps {
  game: GameCatalogueEntry;
  who: string;
}

/**
 * One game's card: the game explained, with its full guide beside the video.
 * @param props The game, and who it's for.
 * @returns Card element.
 */
function GameCard({ game, who }: GameCardProps) {
  return (
    <article className="game-carousel-card" aria-label={game.shortName}>
      <GameExplainer game={game} who={who} belowLines={<FullGuideLink gameId={game.id} />} />
    </article>
  );
}

/**
 * Step through the games: back and forward arrows, with a dot for each game between them.
 * @param props The games, the one shown, and what moving to one does.
 * @returns Steps element.
 */
function CarouselSteps({ games, shown, onGo }: { games: GameCatalogueEntry[]; shown: number; onGo: (index: number) => void }) {
  return (
    <div className="game-carousel-steps">
      <button type="button" className="game-carousel-arrow" aria-label="Previous game" disabled={shown === 0} onClick={() => onGo(shown - 1)}>‹</button>
      {games.map((game, index) => (
        <button type="button" key={game.id} className="game-carousel-dot" aria-label={game.shortName}
          aria-current={index === shown || undefined} onClick={() => onGo(index)} />
      ))}
      <button type="button" className="game-carousel-arrow" aria-label="Next game" disabled={shown === games.length - 1} onClick={() => onGo(shown + 1)}>›</button>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';

/**
 * Which card is nearest the middle of a scrolled row.
 * @param scrollLeft How far the row is scrolled.
 * @param width The row's visible width.
 * @param cards Each card's left edge and width within the row.
 * @returns The card's index.
 */
export function nearestCard(scrollLeft: number, width: number, cards: { left: number; width: number }[]): number {
  const middle = scrollLeft + width / 2;
  let nearest = 0;
  cards.forEach((card, index) => {
    const best = cards[nearest];
    if (Math.abs(card.left + card.width / 2 - middle) < Math.abs(best.left + best.width / 2 - middle)) nearest = index;
  });
  return nearest;
}

/**
 * Scroll a card to the middle of its row.
 * @param element The row, or null before it's there.
 * @param index The card's index.
 * @param behavior Smooth for a visible move, instant otherwise.
 */
function scrollToCard(element: HTMLElement | null, index: number, behavior: ScrollBehavior): void {
  const card = element?.children[index] as HTMLElement | undefined;
  if (!element || !card) return;
  element.scrollTo({ left: card.offsetLeft - (element.clientWidth - card.offsetWidth) / 2, behavior });
}

/**
 * Which card is in the middle of a row right now.
 * @param element The row, or null before it's there.
 * @returns The card's index, or null with no row.
 */
function middleCard(element: HTMLElement | null): number | null {
  if (!element) return null;
  const cards = Array.from(element.children as HTMLCollectionOf<HTMLElement>, (card) => ({ left: card.offsetLeft, width: card.offsetWidth }));
  return nearestCard(element.scrollLeft, element.clientWidth, cards);
}

/**
 * The scrolling row behind the game carousel. Whichever card comes to the middle, by a swipe or a
 * move to it, is shown and made the next game straight away; the cards a move passes on the way
 * aren't. While a choice is on its way to the server, the row stays put rather than jumping back,
 * and it goes back to the server's next game if the server turns the choice down.
 * @param games The games, one card each, in order.
 * @param selectedGameId The next game, on the server.
 * @param onChoose Make a game the next game, resolving to whether the server took it.
 * @returns The row's ref and handlers, the card shown, and a way to move to a card.
 */
export function useCarouselRow(games: { id: string }[], selectedGameId: string, onChoose: (gameId: string) => Promise<boolean>) {
  const selectedIndex = Math.max(0, games.findIndex((game) => game.id === selectedGameId));
  const row = useRef<HTMLDivElement>(null);
  /** The card an arrow, dot or All games is scrolling to, so the cards it passes aren't chosen on the way. */
  const target = useRef<number | null>(null);
  /** The game chosen here that the server hasn't sent back yet, so the row doesn't jump back meanwhile. */
  const pending = useRef<string | null>(null);
  const latest = useRef({ selectedGameId, selectedIndex });
  latest.current = { selectedGameId, selectedIndex };
  const [shown, setShown] = useState(selectedIndex);

  /** Go back to the server's next game, when it turned a choice down. */
  function showSelected(): void {
    setShown(latest.current.selectedIndex);
    scrollToCard(row.current, latest.current.selectedIndex, 'auto');
  }

  /**
   * Show a card, and make its game the next game if it isn't already.
   * @param index The card's index.
   */
  function show(index: number): void {
    setShown(index);
    const gameId = games[index].id;
    if (gameId === (pending.current ?? latest.current.selectedGameId)) return;
    pending.current = gameId;
    void onChoose(gameId).then((ok) => {
      if (ok || pending.current !== gameId) return;
      pending.current = null;
      showSelected();
    });
  }

  /**
   * Move to a card with the arrows, dots or All games.
   * @param index The card's index.
   */
  function goTo(index: number): void {
    target.current = index === middleCard(row.current) ? null : index;
    scrollToCard(row.current, index, 'smooth');
    show(index);
  }

  /** Follow a swipe: whichever card is nearest the middle is the one shown. */
  function onScroll(): void {
    const index = middleCard(row.current);
    if (index === null) return;
    if (target.current === null) show(index);
    else if (index === target.current) target.current = null;
  }

  // Open on the next game, and follow it when it changes some other way. A game chosen here is
  // already shown, and its move may still be scrolling, so the server taking it changes nothing.
  useEffect(() => {
    if (pending.current === selectedGameId) {
      pending.current = null;
      return;
    }
    if (pending.current) return;
    setShown(selectedIndex);
    if (middleCard(row.current) !== selectedIndex) scrollToCard(row.current, selectedIndex, 'auto');
  }, [selectedGameId, selectedIndex, games.length]);

  /** A finger or wheel on the row takes over from a move that's still scrolling. */
  function release(): void {
    target.current = null;
  }

  return { row, shown, goTo, onScroll, release };
}

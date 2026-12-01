import './WaitingBanner.css';

/**
 * Banner shown to a waiting player: someone who joined while a round was
 * being played, and watches until it ends.
 */
export function WaitingBanner() {
  return (
    <div className="waiting-banner" role="status">
      You'll join at the start of the next round.
    </div>
  );
}

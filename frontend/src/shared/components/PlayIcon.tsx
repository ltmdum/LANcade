import './PlayIcon.css';

/**
 * A play triangle, drawn rather than typed as ▶, which many phones swap for their own emoji.
 * It takes the colour and size of the text around it.
 * @returns Play icon element.
 */
export function PlayIcon() {
  return (
    <svg className="play-icon" viewBox="0 0 12 14" aria-hidden="true">
      <path d="M1 1 L11 7 L1 13 Z" fill="currentColor" />
    </svg>
  );
}

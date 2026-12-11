interface LetterDisplayProps {
  letter: string | null;
  countdown?: string;
  showCountdown?: boolean;
}

/**
 * Display the current letter and optional countdown. While the keyboard is up they share one
 * line, pinned to the top of the screen.
 * @param props Letter display props.
 * @returns Letter display element.
 */
export function LetterDisplay({ letter, countdown, showCountdown = false }: LetterDisplayProps) {
  return (
    <div className="letter-display-group keyboard-pinned">
      <div className="letter-display">{letter || '-'}</div>
      {showCountdown && countdown && <div className="countdown">{countdown}</div>}
    </div>
  );
}

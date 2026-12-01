import './VolumeNotice.css';

/**
 * A waiting message with a reminder to turn the sound on.
 * @param props.message What the player is waiting for.
 * @returns The notice.
 */
export function VolumeNotice({ message = 'Waiting for the game to start...' }: { message?: string }) {
  return ( <>
      <p className="idle">{message}</p>
      <p className="volume-notice">Sound On!</p>
    </>
  );
}

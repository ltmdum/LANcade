import './ConnectionLostBanner.css';

/**
 * Banner shown above any game while the live connection to the host is lost,
 * so players know why nothing is updating and submissions are failing.
 */
export function ConnectionLostBanner() {
  return (
    <div className="connection-lost-banner" role="alert">
      Lost connection to the host. Reconnecting...
    </div>
  );
}

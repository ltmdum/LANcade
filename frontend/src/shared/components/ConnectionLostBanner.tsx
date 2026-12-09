import './ConnectionLostBanner.css';

/**
 * A thin bar across the top of every page while the live connection to the host is lost,
 * so everyone knows why nothing is updating and submissions are failing.
 */
export function ConnectionLostBanner() {
  return (
    <div className="connection-lost-banner" role="alert">
      Lost connection to the host. Reconnecting…
    </div>
  );
}

import { useState } from 'react';
import { askBeaconForAppCode } from '../utils/beacon';
import './AppLinks.css';
import './ConfirmDialog.css';
import appStoreBadge from '../../assets/badges/app-store.svg';
import googlePlayBadge from '../../assets/badges/google-play.png';
import githubMarkBadge from '../../assets/badges/github-mark.svg';

const APP_STORE_URL = 'https://apps.apple.com/us/app/lancade-server/id6794334690';
const GOOGLE_PLAY_URL = 'https://play.google.com/store/apps/details?id=com.lancade.app';
const GITHUB_URL = 'https://github.com/ltmdum/LANcade';
const FEEDBACK_URL = 'https://ltmdum.github.io/LANcade/feedback.html';

interface AppLinksProps {
  /** Heading shown above the links. */
  heading?: string;
  /** In captive-portal mode, ask the beacon for the app's code instead of linking out. */
  captivePortal?: boolean;
}

/**
 * Download/feedback links panel shown when no game is in progress, after a game
 * finishes, or once a player's connection to the server has been lost.
 * Aims to convert players into app downloaders. In captive-portal mode no link can
 * leave the sign-in window, so it offers the beacon's app code instead.
 * @param props Optional heading override, and whether the page is in captive-portal mode.
 */
export function AppLinks({ heading = 'Enjoying the games?', captivePortal = false }: AppLinksProps) {
  return (
    <div className="app-links">
      <h2 className="app-links-heading">{heading}</h2>
      <p className="app-links-subheading">Host your own LANcade parties</p>
      {captivePortal ? <GetAppFromBeacon /> : <StoreAndSiteLinks />}
    </div>
  );
}

/**
 * "Get the LANcade app": asks the beacon to show the app's QR code on its screen, then says
 * where to scan it, or that the beacon couldn't be reached.
 * @returns Button, and its dialog once asked.
 */
function GetAppFromBeacon() {
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<'shown' | 'unreachable' | null>(null);
  const ask = async () => {
    setAsking(true);
    setAnswer((await askBeaconForAppCode(window.location.hostname)) ? 'shown' : 'unreachable');
    setAsking(false);
  };
  return (
    <>
      <button type="button" className="btn btn-primary app-links-get-app" onClick={ask} disabled={asking}>
        Get the LANcade app
      </button>
      {answer && (
        <div className="confirm-overlay" onClick={() => setAnswer(null)}>
          <div className="confirm-popup" role="dialog" aria-label="Get the LANcade app" onClick={(e) => e.stopPropagation()}>
            <h3 className="confirm-popup-title">Get the LANcade app</h3>
            <p className="confirm-popup-message">
              {answer === 'shown'
                ? "Scan the code on the beacon's screen with your camera. It can take up to 15 seconds to appear."
                : "Couldn't reach the beacon. Try again in a moment."}
            </p>
            <div className="confirm-popup-actions">
              <button type="button" className="btn btn-primary" onClick={() => setAnswer(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * The app store badges, the source code on GitHub, and the feedback form.
 * @returns The links.
 */
function StoreAndSiteLinks() {
  return (
    <>
      <div className="app-links-badges">
        <a
          className="app-badge"
          aria-label="Download LANcade from the Apple App Store"
          href={APP_STORE_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          <img src={appStoreBadge} alt="" />
        </a>
        <a
          className="app-badge"
          aria-label="Get LANcade on Google Play"
          href={GOOGLE_PLAY_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          <img src={googlePlayBadge} alt="" />
        </a>
      </div>
      <p className="app-links-secondary">
        Host the full games suite on PC{' '}
        <a
          className="app-links-github"
          aria-label="Get the LANcade source code on GitHub"
          href={GITHUB_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          <img src={githubMarkBadge} alt="" />
        </a>
      </p>
      <p className="app-links-secondary">
        Help us improve LANcade by leaving{' '}
        <a className="app-links-link" href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer">
          feedback or suggestions
        </a>
        .
      </p>
    </>
  );
}

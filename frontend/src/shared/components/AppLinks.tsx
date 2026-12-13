import './AppLinks.css';
import appStoreBadge from '../../assets/badges/app-store.svg';
import googlePlayBadge from '../../assets/badges/google-play.png';
import githubMarkBadge from '../../assets/badges/github-mark.svg';

const APP_STORE_URL = 'https://apps.apple.com/us/app/lancade-server/id6794334690';
const GOOGLE_PLAY_URL = 'https://play.google.com/store/apps/details?id=com.lancade.app';
const GITHUB_URL = 'https://github.com/ltmdum/LANcade';
const FEEDBACK_URL = 'https://ltmdum.github.io/LANcade/feedback.html';
/** Sends each phone to its app store, once it has internet again. */
const APP_PAGE_URL = 'https://ltmdum.github.io/LANcade/app.html';

interface AppLinksProps {
  /** Heading shown above the links. */
  heading?: string;
  /** On an offline host, with no internet: link to the app for later instead. */
  offlineHost?: boolean;
}

/**
 * Download/feedback links panel shown when no game is in progress, after a game
 * finishes, or once a player's connection to the server has been lost.
 * Aims to convert players into app downloaders. On an offline host nothing else loads, so it
 * offers the app page for later instead.
 * @param props Optional heading override, and whether the page comes from an offline host.
 */
export function AppLinks({ heading = 'Enjoying the games?', offlineHost = false }: AppLinksProps) {
  return (
    <div className="app-links">
      <h2 className="app-links-heading">{heading}</h2>
      <p className="app-links-subheading">Host your own LANcade parties</p>
      {offlineHost ? <GetAppLater /> : <StoreAndSiteLinks />}
    </div>
  );
}

/**
 * "Get the LANcade app": the app page, in a new tab, to load once the player has internet again.
 * @returns The link and its note.
 */
function GetAppLater() {
  return (
    <>
      <a className="btn btn-primary app-links-get-app" href={APP_PAGE_URL} target="_blank" rel="noopener noreferrer">
        Get the LANcade app
      </a>
      <p className="app-links-secondary">It'll open once you have internet again.</p>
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

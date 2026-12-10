import iconImg from '../../assets/icon.png';

/** Which header a page has. */
export type AppHeaderProps =
  /** The Game Master's lobby. */
  | { kind: 'gameMaster' }
  /** Someone who hasn't joined yet. */
  | { kind: 'join' }
  /** A player waiting in the lobby. */
  | { kind: 'party' }
  /** A game being played: its name, and what this round is about. */
  | { kind: 'playing'; gameName: string; category: string }
  /** Anywhere else, such as a finished game: its name and slogan. */
  | { kind: 'game'; label: string; gameName: string; slogan: string; hasGame: boolean };

/**
 * The LANcade logo with a small label, as the top of a page.
 * @param props The label.
 * @returns Label element.
 */
function LogoLabel({ label }: { label: string }) {
  return (
    <p className="app-header-label">
      <img src={iconImg} alt="" className="app-header-icon" />
      {label}
    </p>
  );
}

/**
 * The top of every page, which changes with what the page is for.
 * @param props Which header, and what it shows.
 * @returns Header element.
 */
export function AppHeader(props: AppHeaderProps) {
  switch (props.kind) {
    case 'gameMaster':
      return <header className="app-header"><LogoLabel label="Game Master" /></header>;
    case 'party':
      return <header className="app-header"><LogoLabel label="LANcade" /></header>;
    case 'join':
      return (
        <header className="app-header app-header-join">
          <img src={iconImg} alt="" className="app-header-join-icon" />
          <h1 className="app-header-title">Join the party</h1>
        </header>
      );
    case 'playing':
      return (
        <header className="app-header app-header-playing">
          <p className="app-header-label">{props.gameName}</p>
          <h1 className="app-header-title-small">{props.category}</h1>
        </header>
      );
    case 'game':
      return (
        <header className="app-header">
          <LogoLabel label={props.label} />
          <h1 className="app-header-title">{props.gameName}</h1>
          {props.slogan && <p className="app-header-description">{props.slogan}</p>}
          {!props.hasGame && <p className="app-header-description">Pick a game and start playing.</p>}
        </header>
      );
  }
}

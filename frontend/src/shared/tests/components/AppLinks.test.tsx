import { afterEach, describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AppLinks } from '../../components/AppLinks';

describe('AppLinks', () => {
  it('renders the heading and subheading', () => {
    render(<AppLinks />);
    expect(screen.getByText('Enjoying the games?')).toBeInTheDocument();
    expect(screen.getByText('Host your own LANcade parties')).toBeInTheDocument();
  });

  it('renders the heading as a heading element', () => {
    render(<AppLinks />);
    const heading = screen.getByText('Enjoying the games?');
    expect(heading.tagName).toBe('H2');
  });

  it('renders a custom heading when one is given', () => {
    render(<AppLinks heading="Did you enjoy the games?" />);
    expect(screen.getByRole('heading', { name: 'Did you enjoy the games?' })).toBeInTheDocument();
    expect(screen.queryByText('Enjoying the games?')).toBeNull();
  });

  it('renders both store badge links with the right destinations', () => {
    render(<AppLinks />);
    const appStore = screen.getByLabelText('Download LANcade from the Apple App Store');
    const googlePlay = screen.getByLabelText('Get LANcade on Google Play');
    expect(appStore).toHaveAttribute('href', 'https://apps.apple.com/us/app/lancade-server/id6794334690');
    expect(googlePlay).toHaveAttribute('href', 'https://play.google.com/store/apps/details?id=com.lancade.app');
    expect(appStore).toHaveAttribute('target', '_blank');
    expect(googlePlay).toHaveAttribute('target', '_blank');
  });

  it('renders the repo and feedback links', () => {
    render(<AppLinks />);
    const links = screen.getAllByRole('link');
    const hrefs = links.map((link) => link.getAttribute('href'));
    expect(hrefs).toContain('https://github.com/ltmdum/LANcade');
    expect(hrefs).toContain('https://ltmdum.github.io/LANcade/feedback.html');
  });
});

afterEach(() => vi.unstubAllGlobals());

/**
 * Show the links in captive-portal mode, with the beacon answering as given, and ask for the app.
 * @param answer What the beacon's portal does with the request.
 * @returns The stubbed fetch.
 */
function askForTheApp(answer: () => Promise<Response>) {
  const fetchMock = vi.fn(answer);
  vi.stubGlobal('fetch', fetchMock);
  render(<AppLinks captivePortal />);
  fireEvent.click(screen.getByRole('button', { name: 'Get the LANcade app' }));
  return fetchMock;
}

describe('AppLinks in captive-portal mode', () => {
  it('leaves out every link out of the sign-in window: the stores, GitHub and feedback', () => {
    render(<AppLinks captivePortal />);
    expect(screen.getByRole('heading', { name: 'Enjoying the games?' })).toBeInTheDocument();
    expect(screen.queryAllByRole('link')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Get the LANcade app' })).toBeInTheDocument();
  });

  it("asks the beacon's portal to show the app's code, then says where to scan it without promising it's there yet", async () => {
    const fetchMock = askForTheApp(async () => new Response(null, { status: 204 }));
    const dialog = await screen.findByRole('dialog', { name: 'Get the LANcade app' });
    expect(fetchMock).toHaveBeenCalledWith(`http://${window.location.hostname}/app`, { method: 'POST' });
    expect(dialog).toHaveTextContent("Scan the code on the beacon's screen with your camera.");
    expect(dialog).toHaveTextContent('It can take up to 15 seconds to appear.');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it("says the beacon couldn't be reached when the request fails", async () => {
    askForTheApp(async () => { throw new TypeError('Failed to fetch'); });
    expect(await screen.findByRole('dialog', { name: 'Get the LANcade app' })).toHaveTextContent("Couldn't reach the beacon. Try again in a moment.");
  });

  it("says the beacon couldn't be reached when it refuses", async () => {
    askForTheApp(async () => new Response(null, { status: 500 }));
    expect(await screen.findByRole('dialog', { name: 'Get the LANcade app' })).toHaveTextContent("Couldn't reach the beacon.");
  });

  it('asks once at a time', async () => {
    let answer!: (response: Response) => void;
    const fetchMock = askForTheApp(() => new Promise((resolve) => { answer = resolve; }));
    expect(screen.getByRole('button', { name: 'Get the LANcade app' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Get the LANcade app' }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    answer(new Response(null, { status: 204 }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Get the LANcade app' })).toBeEnabled());
  });
});

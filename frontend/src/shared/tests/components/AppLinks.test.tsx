import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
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

describe('AppLinks on a beacon, where the party Wi-Fi has no internet', () => {
  it('only links to the app page, in a new tab, for once the player is off the party Wi-Fi', () => {
    render(<AppLinks beacon />);
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('href', 'https://ltmdum.github.io/LANcade/app.html');
    expect(links[0]).toHaveAttribute('target', '_blank');
    expect(screen.getByText("It'll open once you're off the party Wi-Fi.")).toBeInTheDocument();
    expect(screen.queryByText('Leave the party Wi-Fi to get your internet back.')).toBeNull();
  });
});

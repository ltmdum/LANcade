import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { InviteCard } from '../../../components/lobby/InviteCard';
import { qrPath } from '../../../components/lobby/InviteQr';

const URL = 'http://192.168.1.5:3000/p/AB12CD34';

describe('InviteCard', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
  });

  it('starts open while the Game Master is alone, with the QR code and the Wi-Fi line', () => {
    render(<InviteCard url={URL} openAtFirst />);
    expect(screen.getByRole('img', { name: 'QR code for the join link' })).toBeInTheDocument();
    expect(screen.getByText('Must be on the same Wi-Fi')).toBeInTheDocument();
  });

  it('starts closed once others are here, and opens in place', () => {
    render(<InviteCard url={URL} openAtFirst={false} />);
    expect(screen.queryByRole('img')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Invite friends' }));
    expect(screen.getByRole('img', { name: 'QR code for the join link' })).toBeInTheDocument();
  });

  it('stays the way the Game Master left it', () => {
    const { rerender } = render(<InviteCard url={URL} openAtFirst />);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    rerender(<InviteCard url={URL} openAtFirst />);
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('shares the link with the system share sheet where there is one', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    render(<InviteCard url={URL} openAtFirst />);
    fireEvent.click(screen.getByRole('button', { name: 'Share link' }));
    await vi.waitFor(() => expect(share).toHaveBeenCalledWith({ title: 'Join the party', url: URL }));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('copies the link where there is no share sheet', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, share: undefined, clipboard: { writeText } });
    render(<InviteCard url={URL} openAtFirst />);
    fireEvent.click(screen.getByRole('button', { name: 'Share link' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Link copied');
    expect(writeText).toHaveBeenCalledWith(URL);
  });

  it('shows the link when it can be neither shared nor copied', async () => {
    vi.stubGlobal('navigator', { ...navigator, share: undefined, clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } });
    render(<InviteCard url={URL} openAtFirst />);
    fireEvent.click(screen.getByRole('button', { name: 'Share link' }));
    expect(await screen.findByRole('status')).toHaveTextContent(URL);
  });
});

describe('qrPath', () => {
  it('draws a square code with its three finder patterns', () => {
    const { d, size } = qrPath(URL);
    expect(size).toBeGreaterThanOrEqual(21);
    expect((size - 17) % 4).toBe(0);
    expect(d.startsWith('M0 0h1v1h-1z')).toBe(true);
    expect(d).toContain(`M${size - 1} 0h1v1h-1z`);
    expect(d).toContain(`M0 ${size - 1}h1v1h-1z`);
  });
});

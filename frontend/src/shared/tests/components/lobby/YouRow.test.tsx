import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { YouRow } from '../../../components/lobby/YouRow';

const sam = { id: 'p1', name: 'Sam' };
const base = { playing: { isPlaying: true, onChange: () => {} }, suggestedName: 'Sam', accessKey: 'KEY', onNameSaved: () => {} };

/**
 * Answer the join request.
 * @param status HTTP status.
 * @param body JSON body.
 */
function respond(status: number, body: object = {}) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body }));
}

describe('YouRow', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows your name in your colour', () => {
    const { container } = render(<YouRow {...base} you={sam} colour={3} />);
    expect(screen.getByText('Sam')).toBeInTheDocument();
    expect(container.querySelector('.player-avatar')).toHaveClass('player-avatar-3');
  });

  it('switches between Playing and Watching', () => {
    const onPlayingChange = vi.fn();
    render(<YouRow {...base} you={sam} playing={{ isPlaying: true, onChange: onPlayingChange }} />);
    expect(screen.getByRole('button', { name: 'Playing' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Watching' }));
    expect(onPlayingChange).toHaveBeenCalledWith(false);
    fireEvent.click(screen.getByRole('button', { name: 'Playing' }));
    expect(onPlayingChange).toHaveBeenLastCalledWith(true);
  });

  it('gives a player no Playing or Watching, which only the Game Master has', () => {
    render(<YouRow {...base} you={sam} playing={undefined} />);
    expect(screen.getByRole('button', { name: 'Change your name' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Playing or watching' })).toBeNull();
  });

  it('says so while watching', () => {
    render(<YouRow {...base} playing={{ isPlaying: false, onChange: () => {} }} />);
    expect(screen.getByText("You're watching. Switch to Playing to join in.")).toBeInTheDocument();
    expect(screen.queryByLabelText('Your name')).toBeNull();
  });

  it('joins a Game Master who plays under the name they type', async () => {
    respond(200, { playerId: 'p9', name: 'Kai' });
    const onNameSaved = vi.fn();
    render(<YouRow {...base} suggestedName="" onNameSaved={onNameSaved} />);
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Kai' } });
    fireEvent.click(screen.getByRole('button', { name: 'Join' }));
    await vi.waitFor(() => expect(onNameSaved).toHaveBeenCalledWith('p9', 'Kai'));
  });

  it('says why joining failed', async () => {
    respond(409);
    render(<YouRow {...base} />);
    fireEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That name is taken. Pick another.');
  });

  it('changes your name in a sheet', async () => {
    respond(200, { playerId: 'p1', name: 'Sammy' });
    const onNameSaved = vi.fn();
    render(<YouRow {...base} you={sam} onNameSaved={onNameSaved} />);
    fireEvent.click(screen.getByRole('button', { name: 'Change your name' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Your name' }), { target: { value: 'Sammy' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await vi.waitFor(() => expect(onNameSaved).toHaveBeenCalledWith('p1', 'Sammy'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the sheet open when the name is taken', async () => {
    respond(409, { reason: 'name_taken' });
    render(<YouRow {...base} you={sam} />);
    fireEvent.click(screen.getByRole('button', { name: 'Change your name' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That name is taken. Pick another.');
    expect(screen.getByRole('dialog', { name: 'Your name' })).toBeInTheDocument();
  });

  it('stops names at 20 characters', () => {
    render(<YouRow {...base} you={sam} />);
    fireEvent.click(screen.getByRole('button', { name: 'Change your name' }));
    expect(screen.getByRole('searchbox', { name: 'Your name' })).toHaveAttribute('maxLength', '20');
  });
});

import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { StartButton, startBlockedBy } from '../../../components/lobby/StartButton';

/**
 * Answer the start request.
 * @param status HTTP status.
 */
function respond(status: number) {
  const fetchMock = vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => ({}) });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('StartButton', () => {
  afterEach(() => vi.unstubAllGlobals());
  const base = { label: 'Play Quick Fire', ready: true, onChoose: async () => true, accessKey: 'KEY', durationMs: 90000, blockedBy: '', onUnauthorized: () => {}, onStarted: () => {} };

  it('starts the round with its length', async () => {
    const fetchMock = respond(200);
    const onStarted = vi.fn();
    render(<StartButton {...base} onStarted={onStarted} />);
    fireEvent.click(screen.getByRole('button', { name: 'Play Quick Fire' }));
    await vi.waitFor(() => expect(onStarted).toHaveBeenCalled());
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ durationMs: 90000 });
  });

  it("can't be pressed while something is missing, and says what", () => {
    render(<StartButton {...base} blockedBy="Quick Fire needs 1 more player" />);
    expect(screen.getByRole('button', { name: 'Play Quick Fire' })).toBeDisabled();
    expect(screen.getByText('Quick Fire needs 1 more player')).toBeInTheDocument();
  });

  it('says when starting failed', async () => {
    respond(409);
    render(<StartButton {...base} />);
    fireEvent.click(screen.getByRole('button', { name: 'Play Quick Fire' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not start. Try again.');
  });

  it('says when the server could not be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    render(<StartButton {...base} />);
    fireEvent.click(screen.getByRole('button', { name: 'Play Quick Fire' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not start. Try again.');
  });

  it('hands a refused key back', async () => {
    respond(401);
    const onUnauthorized = vi.fn();
    render(<StartButton {...base} onUnauthorized={onUnauthorized} />);
    fireEvent.click(screen.getByRole('button', { name: 'Play Quick Fire' }));
    await vi.waitFor(() => expect(onUnauthorized).toHaveBeenCalled());
  });
});

describe('StartButton for a game that is not the next game yet', () => {
  afterEach(() => vi.unstubAllGlobals());
  const base = { label: 'Play Telepathy', ready: false, accessKey: 'KEY', durationMs: 90000, blockedBy: '', onUnauthorized: () => {}, onStarted: () => {} };

  it('chooses the game first, then starts once the server has it', async () => {
    const fetchMock = respond(200);
    const onChoose = vi.fn(async () => true);
    const onStarted = vi.fn();
    const { rerender } = render(<StartButton {...base} onChoose={onChoose} onStarted={onStarted} />);
    fireEvent.click(screen.getByRole('button', { name: 'Play Telepathy' }));
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Play Telepathy' })).toBeDisabled());
    expect(onChoose).toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();

    rerender(<StartButton {...base} ready durationMs={60000} onChoose={onChoose} onStarted={onStarted} />);
    await vi.waitFor(() => expect(onStarted).toHaveBeenCalled());
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ durationMs: 60000 });
  });

  it("doesn't start when the game couldn't be chosen", async () => {
    const fetchMock = respond(200);
    const onChoose = vi.fn(async () => false);
    const { rerender } = render(<StartButton {...base} onChoose={onChoose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Play Telepathy' }));
    await vi.waitFor(() => expect(onChoose).toHaveBeenCalled());
    rerender(<StartButton {...base} ready onChoose={onChoose} />);
    expect(screen.getByRole('button', { name: 'Play Telepathy' })).toBeEnabled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('startBlockedBy', () => {
  it('counts the players still needed', () => {
    expect(startBlockedBy('Double Bluff', 1, 3, false)).toBe('Double Bluff needs 2 more players');
    expect(startBlockedBy('Quick Fire', 1, 2, false)).toBe('Quick Fire needs 1 more player');
  });

  it('asks a Game Master who plays to add their name first', () => {
    expect(startBlockedBy('Quick Fire', 3, 2, true)).toBe('Add your name above to play, or switch to Watching');
  });

  it('is clear once everyone needed is here', () => {
    expect(startBlockedBy('Quick Fire', 2, 2, false)).toBe('');
  });
});

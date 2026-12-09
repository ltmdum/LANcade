import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { JoinForm } from '../../../components/lobby/JoinForm';

const mockFetch = vi.fn();

/**
 * Render the form with these props changed.
 * @param props Props to change.
 * @returns The render result.
 */
function renderForm(props: Partial<Parameters<typeof JoinForm>[0]> = {}) {
  return render(<JoinForm accessKey="KEY123" playerName="" playerId="" onNameSaved={() => {}} {...props} />);
}

/**
 * Answer the join request.
 * @param status HTTP status.
 * @param body JSON body.
 */
function respond(status: number, body: object = {}) {
  mockFetch.mockResolvedValueOnce({ ok: status < 400, status, json: () => Promise.resolve(body) });
}

describe('JoinForm', () => {
  beforeEach(() => {
    mockFetch.mockReset();
    vi.stubGlobal('fetch', mockFetch);
    localStorage.clear();
  });

  afterEach(() => vi.unstubAllGlobals());

  it('starts with the name last used on this device, and stops names at 20 characters', () => {
    renderForm({ playerName: 'Alice' });
    expect(screen.getByLabelText('Your name')).toHaveValue('Alice');
    expect(screen.getByLabelText('Your name')).toHaveAttribute('maxLength', '20');
  });

  it('asks for a name before sending anything', async () => {
    renderForm();
    fireEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a name to join.');
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('needs an invite link', async () => {
    renderForm({ accessKey: '', playerName: 'Alice' });
    fireEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Open this app from a valid invite link.');
  });

  it('joins under the name typed and remembers it on this device', async () => {
    respond(200, { playerId: 'new-id', name: 'Kai' });
    const onNameSaved = vi.fn();
    renderForm({ onNameSaved });
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Kai' } });
    fireEvent.click(screen.getByRole('button', { name: 'Join' }));

    await waitFor(() => expect(onNameSaved).toHaveBeenCalledWith('new-id', 'Kai'));
    expect(mockFetch).toHaveBeenCalledWith('/api/players/join', expect.objectContaining({
      body: JSON.stringify({ name: 'Kai', playerId: null, key: 'KEY123' }),
    }));
    expect(localStorage.getItem('playerId')).toBe('new-id');
    expect(localStorage.getItem('playerName')).toBe('Kai');
  });

  it("rejoins as this device's player", async () => {
    respond(200, { playerId: 'old-id', name: 'Alice' });
    renderForm({ playerName: 'Alice', playerId: 'old-id' });
    fireEvent.click(screen.getByRole('button', { name: 'Join' }));

    await waitFor(() => expect(mockFetch).toHaveBeenCalledWith('/api/players/join', expect.objectContaining({
      body: JSON.stringify({ name: 'Alice', playerId: 'old-id', key: 'KEY123' }),
    })));
  });

  it('says when the name is taken', async () => {
    respond(409);
    renderForm({ playerName: 'Alice' });
    fireEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That name is taken. Pick another.');
  });

  it('says when the invite link is no longer valid', async () => {
    respond(401);
    renderForm({ playerName: 'Alice' });
    fireEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid invite link.');
  });
});

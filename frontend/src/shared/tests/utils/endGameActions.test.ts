import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createEndGameState, handleEndGame, type HandleEndGameOptions } from '../../utils/endGameActions';

// Replace the api module so handleEndGame sees our stub via its own import
vi.mock('../../utils/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/api')>()),
  endGame: vi.fn(),
}));
import { endGame } from '../../utils/api';

/**
 * Options for ending the game, with spies for every callback.
 * @param accessKey The Game Master's key.
 * @returns The options.
 */
function options(accessKey = 'GKEY'): HandleEndGameOptions & { [K in 'setShowConfirmation' | 'setStatus' | 'setIsEnding' | 'onUnauthorized' | 'onEnded']: ReturnType<typeof vi.fn> } {
  return { accessKey, setShowConfirmation: vi.fn(), setStatus: vi.fn(), setIsEnding: vi.fn(), onUnauthorized: vi.fn(), onEnded: vi.fn() };
}

/**
 * Have the server answer the request to end the game.
 * @param status The response's status.
 * @param reason Why it refused, if it did.
 */
function answer(status: number, reason?: string): void {
  const response = { ok: status < 400, status } as Response;
  vi.mocked(endGame).mockResolvedValue(status < 400
    ? { ok: true, response, data: { ok: true } }
    : { ok: false, response, data: reason ? { ok: false, reason } : { error: 'refused' } });
}

describe('end game actions', () => {
  beforeEach(() => {
    vi.mocked(endGame).mockReset();
  });

  it('starts with no confirmation showing and nothing ending', () => {
    expect(createEndGameState()).toEqual({ showConfirmation: false, status: '', isEnding: false });
  });

  it('ends the game, closing the confirmation', async () => {
    answer(200);
    const opts = options();
    expect(await handleEndGame(opts)).toEqual({ success: true, statusMessage: 'Game ended.' });
    expect(opts.setShowConfirmation).toHaveBeenCalledWith(false);
    expect(opts.setIsEnding).toHaveBeenLastCalledWith(false);
    expect(opts.onEnded).toHaveBeenCalled();
  });

  it('needs the Game Master key', async () => {
    expect(await handleEndGame(options(''))).toEqual({ success: false, statusMessage: 'Game Master access required.' });
    expect(endGame).not.toHaveBeenCalled();
  });

  it('hands an unrecognised key back to be dealt with', async () => {
    answer(401);
    const opts = options();
    expect(await handleEndGame(opts)).toEqual({ success: false, statusMessage: '' });
    expect(opts.onUnauthorized).toHaveBeenCalled();
  });

  it('says when there is no game to end, or it could not be ended', async () => {
    answer(409, 'not_active');
    expect(await handleEndGame(options())).toEqual({ success: false, statusMessage: 'No active game to end.' });
    answer(500);
    expect(await handleEndGame(options())).toEqual({ success: false, statusMessage: 'Could not end the game.' });
  });

  it("says it couldn't end the game when the server can't be reached", async () => {
    vi.mocked(endGame).mockRejectedValue(new Error('offline'));
    const opts = options();
    expect(await handleEndGame(opts)).toEqual({ success: false, statusMessage: 'Could not end the game.' });
    expect(opts.setIsEnding).toHaveBeenLastCalledWith(false);
  });
});

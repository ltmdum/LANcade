import { describe, it, expect, vi, beforeEach } from 'vitest';
import { validateWordForSubmit, handleWordSubmission } from '../../utils/wordSubmission';

// Replace the api module so handleWordSubmission sees our stub via its own import
vi.mock('../../utils/api', () => ({
  submitWord: vi.fn(),
}));
import { submitWord as mockSubmitWord } from '../../utils/api';

describe('validateWordForSubmit', () => {
  it('returns valid result when word starts with correct letter', () => {
    const result = validateWordForSubmit('Apple', 'A');
    expect(result.valid).toBe(true);
    expect(result.trimmedWord).toBe('Apple');
    expect(result.errorMessage).toBeUndefined();
  });

  it('is case-insensitive for letter matching', () => {
    const result = validateWordForSubmit('apple', 'A');
    expect(result.valid).toBe(true);
    expect(result.trimmedWord).toBe('apple');
  });

  it('trims whitespace from word', () => {
    const result = validateWordForSubmit('  Apple  ', 'A');
    expect(result.valid).toBe(true);
    expect(result.trimmedWord).toBe('Apple');
  });

  it('returns invalid result when word starts with wrong letter', () => {
    const result = validateWordForSubmit('Banana', 'A');
    expect(result.valid).toBe(false);
    expect(result.errorMessage).toBe('Word must start with A.');
    expect(result.trimmedWord).toBeUndefined();
  });

  it('handles lowercase expected letter', () => {
    const result = validateWordForSubmit('Apple', 'a');
    expect(result.valid).toBe(true);
    expect(result.trimmedWord).toBe('Apple');
  });

  it('returns error message with the expected letter', () => {
    const result = validateWordForSubmit('Xylophone', 'Z');
    expect(result.valid).toBe(false);
    expect(result.errorMessage).toBe('Word must start with Z.');
  });
});

describe('handleWordSubmission', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  /**
   * Wire the mocked submitWord to resolve with a given status and body.
   * @param status HTTP status code.
   * @param body Response body object.
   */
  function stubSubmitWord(status: number, body: Record<string, unknown>) {
    const ok = status >= 200 && status < 300;
    (mockSubmitWord as ReturnType<typeof vi.fn>).mockResolvedValue({ ok, response: { ok, status }, data: body });
  }

  it('formats the already_used_by_self message with the original word and category', async () => {
    stubSubmitWord(400, {
      ok: false,
      reason: 'already_used_by_self',
      blockedWord: 'Apple',
      blockedCategory: 'Foods',
    });

    const result = await handleWordSubmission('Apple', {
      playerId: 'p1',
      accessKey: 'KEY123',
      letter: 'A',
      category: 'Animals',
    });

    expect(result.success).toBe(false);
    expect(result.statusMessage).toBe(
      "Honk! You've already used Apple for Foods, you silly goose!"
    );
  });

  it('passes accessKey as the third argument to submitWord', async () => {
    stubSubmitWord(200, { ok: true });

    await handleWordSubmission('Apple', {
      playerId: 'p1',
      accessKey: 'KEY123',
      letter: 'A',
      category: 'Animals',
    });

    expect(mockSubmitWord).toHaveBeenCalledWith('p1', 'Apple', 'KEY123', 'Animals');
  });

  const config = { playerId: 'p1', accessKey: 'KEY123', letter: 'A' };

  it.each([
    [{ reason: 'already_used_by_self', blockedWord: 'Apple' }, "Honk! You've already used Apple, you silly goose!"],
    [{ reason: 'duplicate', blockedByName: 'Jo' }, 'Already used by Jo.'],
    [{ reason: 'duplicate' }, 'Already used by another player.'],
    [{ reason: 'used_in_previous_game', blockedWord: 'Apple' }, '"Apple" was used in a previous game.'],
    [{ reason: 'used_in_previous_game' }, 'That word was used in a previous game.'],
    [{ reason: 'invalid_letter' }, 'Word must start with A.'],
    [{ reason: 'invalid_letters' }, 'Word uses letters that are not on the grid.'],
    [{ reason: 'time_up' }, 'Time is up.'],
    [{ reason: 'something_else' }, 'Word rejected.'],
  ])('says why the server turned a word down (%o)', async (body, message) => {
    stubSubmitWord(400, { ok: false, ...body });
    expect(await handleWordSubmission('Apple', config)).toEqual({ success: false, statusMessage: message });
  });

  it('accepts a word the server takes', async () => {
    stubSubmitWord(200, { ok: true });
    expect(await handleWordSubmission('  Apple ', config)).toEqual({ success: true, statusMessage: 'Accepted.' });
    expect(mockSubmitWord).toHaveBeenCalledWith('p1', 'Apple', 'KEY123', undefined);
  });

  it("doesn't send a word that starts with the wrong letter", async () => {
    expect(await handleWordSubmission('Banana', config)).toEqual({ success: false, statusMessage: 'Word must start with A.' });
    expect(mockSubmitWord).not.toHaveBeenCalled();
  });

  it("uses the game's own check when it has one", async () => {
    const validate = vi.fn(() => ({ valid: false, errorMessage: 'Not on the grid.' }));
    expect(await handleWordSubmission('Apple', { ...config, validate })).toEqual({ success: false, statusMessage: 'Not on the grid.' });
    expect(validate).toHaveBeenCalledWith('Apple');
  });

  it("says it couldn't submit when the request fails", async () => {
    (mockSubmitWord as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('offline'));
    expect(await handleWordSubmission('Apple', config)).toEqual({ success: false, statusMessage: 'Unable to submit.' });
  });
});

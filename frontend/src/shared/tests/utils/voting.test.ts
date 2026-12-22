import { describe, it, expect, vi, beforeEach } from 'vitest';
import { handleVoteSubmit, type VoteSubmitConfig } from '../../utils/voting';

// Replace the api module so handleVoteSubmit sees our stub via its own import
vi.mock('../../utils/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/api')>()),
  submitVotes: vi.fn(),
}));
import { submitVotes } from '../../utils/api';

const config: VoteSubmitConfig = {
  playerId: 'p1',
  accessKey: 'KEY',
  payload: { downvotedWordIds: ['w1', 'w2'] },
  errorMessages: { notEligible: "You can't vote", alreadyVoted: 'Already voted', failed: 'Try again' },
  successMessage: 'Votes in',
};

/**
 * Have the server answer a vote.
 * @param ok Whether it took the vote.
 * @param reason Why it didn't, if it didn't.
 */
function answer(ok: boolean, reason = ''): void {
  const response = { ok } as Response;
  vi.mocked(submitVotes).mockResolvedValue(ok ? { ok, response, data: { ok } } : { ok, response, data: { ok, reason } });
}

describe('handleVoteSubmit', () => {
  beforeEach(() => {
    vi.mocked(submitVotes).mockReset();
  });

  it("sends the player's votes and says they're in", async () => {
    answer(true);
    expect(await handleVoteSubmit(config)).toEqual({ success: true, statusMessage: 'Votes in' });
    expect(submitVotes).toHaveBeenCalledWith('p1', { downvotedWordIds: ['w1', 'w2'] }, 'KEY');
  });

  it('says why the server turned the votes down', async () => {
    for (const [reason, message] of [['not_participant', "You can't vote"], ['not_eligible', "You can't vote"], ['already_voted', 'Already voted'], ['closed', 'Try again']]) {
      answer(false, reason);
      expect(await handleVoteSubmit(config)).toEqual({ success: false, statusMessage: message });
    }
  });

  it("says to try again when the server can't be reached", async () => {
    vi.mocked(submitVotes).mockRejectedValue(new Error('offline'));
    expect(await handleVoteSubmit(config)).toEqual({ success: false, statusMessage: 'Try again' });
  });
});

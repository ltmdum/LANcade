import { describe, it, expect } from 'vitest';
import type { CategoryClashState } from '@lancade/shared';
import { fixtureDir, get, join, moveClock, openEvents, post, startGame, startServer } from '../index.js';

describe('the API-suite harness', () => {
  it('starts a game past its countdown, with the word lists a test gives it', async () => {
    const server = await startServer({ WORDS_DATA_DIR: fixtureDir({ 'answer-words-9.json': '["ABCDEFGHI"]' }) });
    await join(server, 'Ada');

    const state = await startGame(server, 'ninedash');

    expect(state.lifecycleStage).toBe('playing');
    expect([...(state as CategoryClashState).round.letters!].sort()).toEqual([...'ABCDEFGHI']);
  });

  it("hears the handover on the Game Master's page when a player takes over", async () => {
    const server = await startServer();
    const ada = await join(server, 'Ada');
    const page = await openEvents(server, { key: server.gameMasterKey, page: 'page-1' });
    await moveClock(server, 20_000);

    await post(server, '/api/takeover/request', { key: server.playerKey, playerId: ada.playerId });
    await post(server, '/api/takeover/answer', { key: server.gameMasterKey, accept: true });

    expect(await page.waitForHandover()).toEqual({ playerUrl: `/p/${server.playerKey}?newGameMaster=Ada` });
  });

  it('fails a JSON reply whose payload key has no type in the payload table', async () => {
    const server = await startServer();

    await expect(get(server, '/api/unmapped')).rejects.toThrow('No payload type for GET /api/unmapped 404');
  });
});

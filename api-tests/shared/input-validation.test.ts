import { describe, it, expect } from 'vitest';
import { gameMaster, join, post, refusal, startServer } from '../harness/index.js';

describe('input validation', () => {
  it('takes a name of up to 20 characters without its outer spaces, and refuses any other', async () => {
    const server = await startServer();
    const joinAs = (name: unknown) => post(server, '/api/players/join', { key: server.playerKey, name });

    expect(await join(server, '  Bob  ')).toMatchObject({ name: 'Bob' });
    // Every character JavaScript's trim drops, and no other.
    const outer = '\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a'
      + '\u2028\u2029\u202f\u205f\u3000\ufeff';
    expect(await join(server, `${outer}\u0085Zoë\u180e${outer}`)).toMatchObject({ name: '\u0085Zoë\u180e' });
    expect(await join(server, 'A'.repeat(20))).toMatchObject({ name: 'A'.repeat(20) });
    for (const [name, error] of [
      [123, 'name_invalid_type'], [null, 'name_invalid_type'], [undefined, 'name_invalid_type'],
      ['', 'name_empty'], ['   ', 'name_empty'], ['B'.repeat(21), 'input_too_long'],
    ]) {
      expect(await joinAs(name), String(name)).toEqual({ status: 400, body: { error } });
    }
  });

  it('passes a word of up to 100 characters on to the game, and refuses any other', async () => {
    const server = await startServer();
    const { playerId } = await join(server, 'Ada');
    const submit = (word: unknown) => post(server, '/api/round/submit', { key: server.playerKey, playerId, word });

    // Telepathy takes no words, so a word that passes the check gets the game's own refusal.
    for (const word of ['hello', 'a'.repeat(100)]) {
      expect(await submit(word)).toEqual(refusal('not_supported'));
    }
    for (const [word, error] of [[42, 'word_invalid_type'], ['', 'word_empty'], ['a'.repeat(101), 'input_too_long']]) {
      expect(await submit(word), String(word)).toEqual({ status: 400, body: { error } });
    }
  });

  it('adds a custom category of up to 50 characters, and refuses any other', async () => {
    const server = await startServer();
    await gameMaster(server, 'game', { gameId: 'quickfire' });

    const add = (name: unknown) => gameMaster(server, 'category', { addCustom: name });

    for (const name of ['Snacks', 'C'.repeat(50)]) {
      expect(await add(name)).toEqual({ status: 200, body: { ok: true, category: name } });
    }
    const refused = [[42, 'category_invalid_type'], ['   ', 'category_empty'], ['C'.repeat(51), 'input_too_long']];
    for (const [name, error] of refused) {
      expect(await add(name), String(name)).toEqual({ status: 400, body: { error } });
    }
  });
});

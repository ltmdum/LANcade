// Multicat is the game that offers several categories a round, so its Game Master's choice is played here.
import { describe, it, expect } from 'vitest';
import type { CategoriesChosen, CategorySettings } from '@lancade/shared';
import { gameMaster, getState, startServer, type TestServer } from '../../harness/index.js';
import { beginRound, refusal } from './cases.js';
import { openLobby, type CategoryClashServerState } from './helpers.js';

/**
 * Read the category settings, as `GET /api/state` gives them.
 * @param server The server, with Multicat chosen.
 * @returns The settings.
 */
async function categorySettings(server: TestServer): Promise<CategorySettings> {
  return ((await getState(server)) as CategoryClashServerState).settings;
}

describe('multi-category manager', () => {
  it('starts with the first three categories, takes a choice of known ones in the order given but not one with none, and holds it through the round', async () => {
    const server = await startServer();
    const { events } = await openLobby(server, 'multicat', ['Ada', 'Bo']);
    const settings = await categorySettings(server);
    const [first, second, third, fourth] = settings.categories;

    expect(settings).toMatchObject({ selectedCategories: [first, second, third], selectedCategory: first, categoryMode: 'multi' });
    expect(await gameMaster(server, 'category', { categories: [] })).toEqual(refusal({ reason: 'empty' }));
    expect(await gameMaster(server, 'category', { categories: ['Nope'] })).toEqual(refusal({ reason: 'empty' }));
    expect(await gameMaster(server, 'category', { categories: [fourth, 'Nope', second, fourth] })).toEqual({
      status: 200, body: { ok: true, categories: [fourth, second] },
    });
    expect((await beginRound(server, events)).categories).toEqual([fourth, second]);

    for (const change of [{ categories: [first] }, { random: true, count: 2 }, { addCustom: 'Custom' }]) {
      expect(await gameMaster(server, 'category', change), JSON.stringify(change)).toEqual(refusal({ reason: 'round_active' }));
    }
    expect(await categorySettings(server)).toMatchObject({ categories: settings.categories, selectedCategories: [fourth, second] });
  });

  it('picks as many different categories as asked for at random', async () => {
    const server = await startServer();
    await openLobby(server, 'multicat', ['Ada', 'Bo']);
    const { categories } = await categorySettings(server);

    const { status, body } = await gameMaster<CategoriesChosen>(server, 'category', { random: true, count: 2 });
    expect(status).toBe(200);
    expect(new Set(body.categories).size).toBe(2);
    expect(categories).toEqual(expect.arrayContaining(body.categories));
    expect((await categorySettings(server)).selectedCategories).toEqual(body.categories);
  });

  it('adds a custom category to the list and to the choice, and refuses one already in the list', async () => {
    const server = await startServer();
    await openLobby(server, 'multicat', ['Ada', 'Bo']);
    const { categories, selectedCategories } = await categorySettings(server);

    expect(await gameMaster(server, 'category', { addCustom: 'My Custom' })).toEqual({ status: 200, body: { ok: true, category: 'My Custom' } });
    expect(await categorySettings(server)).toMatchObject({
      categories: [...categories, 'My Custom'], selectedCategories: [...selectedCategories!, 'My Custom'],
    });
    for (const name of ['My Custom', categories[0]]) {
      expect(await gameMaster(server, 'category', { addCustom: name }), name).toEqual(refusal({ reason: 'duplicate' }));
    }
  });
});

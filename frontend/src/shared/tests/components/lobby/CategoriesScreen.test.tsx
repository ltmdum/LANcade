import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { CategorySettings } from '@lancade/shared';
import { CategoriesScreen, orderCategories } from '../../../components/lobby/CategoriesScreen';

const single: CategorySettings = { categories: ['Animals', 'Bands', 'Cars'], selectedCategory: 'Bands' };
const multi: CategorySettings = { ...single, selectedCategory: '', selectedCategories: ['Animals', 'Cars'], categoryMode: 'multi' };
let fetchMock: ReturnType<typeof vi.fn>;

/**
 * Show the screen for these settings.
 * @param settings Category settings.
 */
function renderScreen(settings: CategorySettings) {
  const props = { settings, accessKey: 'GKEY', onUnauthorized: vi.fn(), onBack: vi.fn() };
  render(<CategoriesScreen {...props} />);
  return props;
}

/** Every request body sent, in order. */
const bodies = () => fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body));

describe('CategoriesScreen', () => {
  beforeEach(() => {
    fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('asks for one category in single-category games, ticking the chosen one', () => {
    renderScreen(single);
    expect(screen.getByRole('heading', { name: 'Category' })).toBeInTheDocument();
    expect(screen.getByText('Pick one')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bands ✓' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('picks a category', async () => {
    renderScreen(single);
    fireEvent.click(screen.getByRole('button', { name: /Cars/ }));
    await waitFor(() => expect(bodies()).toEqual([{ category: 'Cars', key: 'GKEY' }]));
  });

  it('counts the picked categories in games with several, and toggles them', async () => {
    renderScreen(multi);
    expect(screen.getByText('2 picked')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Bands/ }));
    fireEvent.click(screen.getByRole('button', { name: /Cars/ }));
    await waitFor(() => expect(bodies()).toEqual([
      { categories: ['Animals', 'Cars', 'Bands'], key: 'GKEY' },
      { categories: ['Animals'], key: 'GKEY' },
    ]));
  });

  it('says to keep at least one category', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 400, json: async () => ({ reason: 'empty' }) });
    renderScreen({ ...multi, selectedCategories: ['Animals'] });
    fireEvent.click(screen.getByRole('button', { name: /Animals/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Keep at least one category');
  });

  it('lists the picked categories first, then the rest, each in alphabetical order', () => {
    renderScreen({ ...multi, categories: ['Cars', 'Zoo', 'animals', 'Bands', 'Drinks'], selectedCategories: ['Zoo', 'Bands'] });
    const names = screen.getAllByRole('button', { pressed: undefined }).filter((button) => button.hasAttribute('aria-pressed'))
      .map((button) => button.textContent?.replace('✓', ''));
    expect(names).toEqual(['Bands', 'Zoo', 'animals', 'Cars', 'Drinks']);
  });

  it('keeps the picked ones first while searching', () => {
    renderScreen({ ...multi, categories: ['Cars', 'Cartoons', 'Animals'], selectedCategories: ['Cartoons'] });
    fireEvent.change(screen.getByLabelText('Search categories'), { target: { value: 'car' } });
    const names = screen.getAllByRole('button').filter((button) => button.hasAttribute('aria-pressed')).map((button) => button.textContent?.replace('✓', ''));
    expect(names).toEqual(['Cartoons', 'Cars']);
  });

  it('searches as you type', () => {
    renderScreen(single);
    fireEvent.change(screen.getByLabelText('Search categories'), { target: { value: 'an' } });
    expect(screen.getByRole('button', { name: /Animals/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Bands/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Cars/ })).toBeNull();
  });

  it('adds a typed category and picks it', async () => {
    renderScreen(single);
    fireEvent.change(screen.getByLabelText('Search categories'), { target: { value: 'Snacks' } });
    fireEvent.click(screen.getByRole('button', { name: /Add "Snacks"/ }));
    await waitFor(() => expect(bodies()).toEqual([{ addCustom: 'Snacks', key: 'GKEY' }, { category: 'Snacks', key: 'GKEY' }]));
    expect(screen.getByLabelText('Search categories')).toHaveValue('');
  });

  it('adds a typed category to the picked ones in games with several', async () => {
    renderScreen(multi);
    fireEvent.change(screen.getByLabelText('Search categories'), { target: { value: 'Snacks' } });
    fireEvent.click(screen.getByRole('button', { name: /Add "Snacks"/ }));
    await waitFor(() => expect(bodies()[1]).toEqual({ categories: ['Animals', 'Cars', 'Snacks'], key: 'GKEY' }));
  });

  it('does not offer to add a category that is already there', () => {
    renderScreen(single);
    fireEvent.change(screen.getByLabelText('Search categories'), { target: { value: 'animals' } });
    expect(screen.queryByRole('button', { name: /Add/ })).toBeNull();
  });

  it('says when a category could not be added', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 409, json: async () => ({ reason: 'duplicate' }) });
    renderScreen(single);
    fireEvent.change(screen.getByLabelText('Search categories'), { target: { value: 'Snacks' } });
    fireEvent.click(screen.getByRole('button', { name: /Add "Snacks"/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That category is already there');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('lets Surprise me pick as many categories as are picked now', async () => {
    renderScreen(multi);
    fireEvent.click(screen.getByRole('button', { name: 'Surprise me' }));
    await waitFor(() => expect(bodies()).toEqual([{ random: true, count: 2, key: 'GKEY' }]));
  });

  it('lets Surprise me pick three when none are picked', async () => {
    renderScreen({ ...multi, selectedCategories: [] });
    fireEvent.click(screen.getByRole('button', { name: 'Surprise me' }));
    await waitFor(() => expect(bodies()).toEqual([{ random: true, count: 3, key: 'GKEY' }]));
  });

  it('lets Surprise me pick one for single-category games', async () => {
    renderScreen(single);
    fireEvent.click(screen.getByRole('button', { name: 'Surprise me' }));
    await waitFor(() => expect(bodies()).toEqual([{ random: true, key: 'GKEY' }]));
  });

  it('says when the server could not be reached', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));
    renderScreen(single);
    fireEvent.click(screen.getByRole('button', { name: /Cars/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not change that. Try again.');
  });

  it('says when a change was refused for another reason', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 409, json: async () => ({ reason: 'round_active' }) });
    renderScreen(single);
    fireEvent.click(screen.getByRole('button', { name: /Cars/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not change that. Try again.');
  });

  it('hands a refused key back without a message', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 401, json: async () => ({}) });
    const props = renderScreen(single);
    fireEvent.click(screen.getByRole('button', { name: /Cars/ }));
    await waitFor(() => expect(props.onUnauthorized).toHaveBeenCalled());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('goes back to the options', () => {
    const props = renderScreen(single);
    fireEvent.click(screen.getByRole('button', { name: '‹ Options' }));
    expect(props.onBack).toHaveBeenCalled();
  });
});

describe('orderCategories', () => {
  it('puts the picked categories first, sorting both groups alphabetically, ignoring case', () => {
    expect(orderCategories(['b', 'D', 'a', 'C'], ['D', 'b'])).toEqual(['b', 'D', 'a', 'C']);
  });

  it('puts categories starting with a number after the rest, in each group', () => {
    expect(orderCategories(['7 Letter Words', 'Bands', '6 Letter Words', 'Animals', '8 Letter Words'], ['8 Letter Words', 'Bands']))
      .toEqual(['Bands', '8 Letter Words', 'Animals', '6 Letter Words', '7 Letter Words']);
  });

  it('leaves out nothing and repeats nothing', () => {
    expect(orderCategories(['Cars', 'Animals'], [])).toEqual(['Animals', 'Cars']);
  });
});

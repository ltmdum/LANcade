import { useEffect, useState } from 'react';
import type { CategorySettings } from '@lancade/shared';
import { addCustomCategory, refusalReason, selectCategories, selectCategory, selectRandomCategory } from '../../utils/api';
import { compareCategories } from './gameOptions';
import { NO_AUTOFILL } from '../../utils/noAutofill';

interface CategoriesScreenProps {
  settings: CategorySettings;
  accessKey: string;
  onUnauthorized: () => void;
  /** Back to the lobby. */
  onBack: () => void;
}

/** How many categories Surprise me picks for a game with several when none are picked. */
const SURPRISE_COUNT = 3;

/**
 * Put the picked categories first, then the rest, each group in listing order (see
 * compareCategories), so everything picked is in one place to unpick.
 * @param categories The categories to list.
 * @param picked The ones picked.
 * @returns The categories in order.
 */
export function orderCategories(categories: string[], picked: string[]): string[] {
  const chosen = categories.filter((category) => picked.includes(category)).sort(compareCategories);
  const rest = categories.filter((category) => !picked.includes(category)).sort(compareCategories);
  return [...chosen, ...rest];
}

/** A category change sent to the server. */
type CategoryChange = ReturnType<typeof selectCategory>;

/**
 * Send a category change, and say what went wrong if it didn't work.
 * @param request The change.
 * @param onUnauthorized Called when the key was refused.
 * @returns A message for the Game Master, or "" when it worked.
 */
async function send(request: CategoryChange, onUnauthorized: () => void): Promise<string> {
  try {
    const reply = await request;
    if (reply.response.status === 401) onUnauthorized();
    if (reply.ok || reply.response.status === 401) return '';
    const reason = refusalReason(reply.data);
    if (reason === 'empty') return 'Keep at least one category';
    if (reason === 'duplicate') return 'That category is already there';
    return 'Could not change that. Try again.';
  } catch {
    return 'Could not change that. Try again.';
  }
}

/**
 * The categories to play with: search, pick, add your own, or let Surprise me pick. The picked
 * ones are listed first.
 * @param props The category settings and how to go back.
 * @returns Categories screen element.
 */
export function CategoriesScreen({ settings, accessKey, onUnauthorized, onBack }: CategoriesScreenProps) {
  const [query, setQuery] = useState('');
  const [problem, setProblem] = useState('');
  const multi = settings.categoryMode === 'multi';
  const picked = multi ? settings.selectedCategories ?? [] : [settings.selectedCategory];
  const typed = query.trim();
  const shown = orderCategories(settings.categories, picked).filter((category) => category.toLowerCase().includes(typed.toLowerCase()));
  const exists = settings.categories.some((category) => category.toLowerCase() === typed.toLowerCase());
  useEffect(() => { document.documentElement.scrollTop = 0; }, []);

  const run = async (request: CategoryChange) => {
    const message = await send(request, onUnauthorized);
    setProblem(message);
    return message === '';
  };

  function pick(category: string) {
    if (!multi) return run(selectCategory(category, accessKey));
    const next = picked.includes(category) ? picked.filter((name) => name !== category) : [...picked, category];
    return run(selectCategories(next, accessKey));
  }

  async function add() {
    if (await run(addCustomCategory(typed, accessKey))) {
      setQuery('');
      if (!multi || !picked.includes(typed)) await pick(typed);
    }
  }

  return (
    <div className="lobby">
      <div className="lobby-row">
        <button type="button" className="lobby-link" onClick={onBack}>‹ Lobby</button>
        <button type="button" className="lobby-link" onClick={() => run(selectRandomCategory(accessKey, multi ? picked.length || SURPRISE_COUNT : undefined))}>Surprise me</button>
      </div>
      <div>
        <h1 className="lobby-title">{multi ? 'Categories' : 'Category'}</h1>
        <p className="lobby-sub">{multi ? `${picked.length} picked` : 'Pick one'}</p>
      </div>
      <input {...NO_AUTOFILL} className="lobby-input" aria-label="Search categories" placeholder="Search, or type your own…" value={query}
        maxLength={50} onChange={(event) => setQuery(event.target.value)} />
      {problem && <p className="lobby-error" role="alert">{problem}</p>}
      <div className="lobby-card lobby-rows">
        {typed && !exists && (
          <div><button type="button" className="lobby-option-row" onClick={add}><span>Add "{typed}"</span><span className="lobby-tick">＋</span></button></div>
        )}
        {shown.map((category) => (
          <div key={category}>
            <button type="button" className="lobby-option-row" aria-pressed={picked.includes(category)} onClick={() => pick(category)}>
              <span>{category}</span>
              <span className="lobby-tick">{picked.includes(category) ? '✓' : ''}</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

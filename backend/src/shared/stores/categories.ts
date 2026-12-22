import builtInCategories from '../../../../data/categories.json' with { type: 'json' };

/** The categories every category game offers: the built-in ones, then this session's custom ones. */
export const categories: string[] = [...builtInCategories];

/**
 * Remove the custom categories added during a session, keeping the built-in ones.
 */
export function clearCustomCategories(): void {
  categories.length = builtInCategories.length;
}

import type { HoldKind, InventoryItem } from '@betadraft3d/types';

export const HOLD_KINDS: HoldKind[] = ['jug', 'crimp', 'sloper', 'pinch', 'pocket', 'volume'];

export interface LibraryFilter {
  kind: HoldKind | 'all';
  /** Hex colour, or 'all'. */
  color: string;
  /** Hide items with nothing left to place. */
  availableOnly: boolean;
  /** Free-text match on design name, kind or colour name. */
  search: string;
}

export const EMPTY_FILTER: LibraryFilter = { kind: 'all', color: 'all', availableOnly: false, search: '' };

export function filterInventory(items: InventoryItem[], f: LibraryFilter): InventoryItem[] {
  const q = f.search.trim().toLowerCase();
  return items.filter(it =>
    (f.kind === 'all' || it.design.kind === f.kind) &&
    (f.color === 'all' || it.color === f.color) &&
    (!f.availableOnly || it.available > 0) &&
    (!q || `${it.design.name} ${it.design.kind} ${it.colorName}`.toLowerCase().includes(q)),
  );
}

/** Distinct colours in the inventory, for the colour filter swatches. */
export function inventoryColors(items: InventoryItem[]): { color: string; colorName: string }[] {
  const seen = new Map<string, string>();
  for (const it of items) if (!seen.has(it.color)) seen.set(it.color, it.colorName);
  return [...seen].map(([color, colorName]) => ({ color, colorName })).sort((a, b) => a.colorName.localeCompare(b.colorName));
}

/**
 * Order the (already filtered) inventory as setters will browse it.
 *
 * The API returns items grouped by kind, then design name, then colour name.
 * Return a NEW array — `items` is React state and must not be mutated.
 *
 * Fields you can sort on: it.available, it.quantity, it.onWall,
 * it.design.kind / .name / .size ('xs' | 's' | 'm' | 'l' | 'xl'), it.colorName.
 */
export function sortInventory(items: InventoryItem[]): InventoryItem[] {
  // TODO(you): decide what a setter should see first. Currently: API order.
  return [...items];
}

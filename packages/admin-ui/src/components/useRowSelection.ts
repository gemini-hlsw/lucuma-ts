import { useMemo, useState } from 'react';

/**
 * Single-row selection for a filtered admin table (sc-10137). Untouched, it is
 * the first row; a selected row that `rows` no longer holds falls back to the
 * first row; an explicit deselect (`null`) selects nothing, so it never snaps
 * back. `rows` is the filtered list the table is given, in that order (a column
 * sort inside the table doesn't reorder it); rows match on `key`, the `dataKey`.
 * `initialId` selects a row from the start (a deep link, read once on mount).
 * Under a link nothing falls back to the first row. A selection that `rows` does
 * not hold (the linked row before it arrives, or a picked row a filter then
 * hides) selects nothing, so an editor beneath never opens a row nobody chose.
 */
export function useRowSelection<K extends string, T extends Readonly<Record<K, string>>>(
  rows: readonly T[],
  key: K,
  initialId?: string,
): readonly [T | null, (id: string | null) => void] {
  const [selectedId, setSelectedId] = useState<string | null | undefined>(initialId);

  const selected = useMemo(() => {
    if (selectedId === null) return null;
    const fallback = initialId === undefined ? (rows[0] ?? null) : null;
    return rows.find((r) => r[key] === selectedId) ?? fallback;
  }, [rows, key, selectedId, initialId]);

  return [selected, setSelectedId];
}

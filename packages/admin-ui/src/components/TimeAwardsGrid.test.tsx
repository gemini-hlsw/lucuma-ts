import { type JSX, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import type { Allocation } from '@/gql/types';
import { renderWithContext } from '@/test/render';

import { TimeAwardsGrid } from './TimeAwardsGrid';

/** The grid as its pages use it: controlled by allocation state. */
function Harness({ initial }: { readonly initial: readonly Allocation[] }): JSX.Element {
  const [allocations, setAllocations] = useState(initial);
  return <TimeAwardsGrid allocations={allocations} onChange={setAllocations} />;
}

describe(TimeAwardsGrid, () => {
  it('keeps a category row visible when its only allocation is zeroed', async () => {
    // Regression: zeroing the last non-zero cell dropped the allocation and
    // with it the whole category row, losing the reviewer's place mid-edit.
    const screen = await renderWithContext(<Harness initial={[{ category: 'US', scienceBand: 'BAND1', hours: 3 }]} />);
    const cell = screen.getByRole('spinbutton').first();
    await userEvent.fill(cell, '0');
    await userEvent.tab();
    // The row cell reads `<strong>US</strong> United States`.
    await expect.element(screen.getByText('US United States')).toBeInTheDocument();
  });

  it('totals the hours to the hundredth (sc-11161)', async () => {
    const screen = await renderWithContext(
      <Harness
        initial={[
          { category: 'US', scienceBand: 'BAND1', hours: 1.23 },
          { category: 'CA', scienceBand: 'BAND1', hours: 0.01 },
        ]}
      />,
    );
    // Band 1's total and the grand total.
    await expect.poll(() => screen.getByRole('cell', { name: '1.24', exact: true }).all().length).toBe(2);
    // Canada's band-1 cell (named by its input) and its row total.
    await expect.poll(() => screen.getByRole('cell', { name: '0.01', exact: true }).all().length).toBe(2);
  });

  it('totals a half hundredth as its cell shows it (sc-11161)', async () => {
    const screen = await renderWithContext(
      <Harness initial={[{ category: 'US', scienceBand: 'BAND1', hours: 1.285 }]} />,
    );
    await expect.element(screen.getByRole('spinbutton').first()).toHaveValue('1.29');
    // The row's, the band's and the grand total; toFixed(2) gives 1.28.
    await expect.poll(() => screen.getByRole('cell', { name: '1.29', exact: true }).all().length).toBe(3);
  });

  it('leaves an exact value alone when its cell is only visited (sc-11161)', async () => {
    const onChange = vi.fn();
    const screen = await renderWithContext(
      <TimeAwardsGrid allocations={[{ category: 'US', scienceBand: 'BAND1', hours: 1.285 }]} onChange={onChange} />,
    );
    const cells = screen.getByRole('spinbutton');
    await userEvent.click(cells.first());
    await userEvent.tab();
    await expect.element(cells.nth(1)).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.fill(cells.first(), '2');
    await userEvent.tab();
    expect(onChange).toHaveBeenCalledExactlyOnceWith([{ category: 'US', scienceBand: 'BAND1', hours: 2 }]);
  });

  it('offers the non-partner categories and adds a Calibration row (sc-9670)', async () => {
    const screen = await renderWithContext(<Harness initial={[]} />);
    // Calibration is a time-accounting category, not an SSO partner — it must
    // now be selectable so staff can allocate observatory calibration time.
    // Open the PrimeReact dropdown via its trigger, then pick Calibration.
    await userEvent.click(screen.container.querySelector('.p-dropdown-trigger')!);
    await userEvent.click(screen.getByText('CAL — Calibration'));
    await userEvent.click(screen.getByRole('button', { name: 'Add', exact: true }));
    // The new row renders with the category's abbreviation and description.
    await expect.element(screen.getByText('CAL Calibration')).toBeInTheDocument();
  });
});

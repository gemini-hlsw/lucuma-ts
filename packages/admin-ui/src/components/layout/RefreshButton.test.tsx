import type { TypedDocumentNode } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import type { MockLink } from '@apollo/client/testing';
import { parse } from 'graphql';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import { RefreshButton } from '@/components/layout/RefreshButton';
import { renderWithContext } from '@/test/render';

// A stand-in query, so the button is tested apart from any one view. Parsed
// rather than tagged: the GraphQL lint checks tagged documents against the ODB
// schema, which has no such field.
const NAMES = parse('query Names { names }') as TypedDocumentNode<{ names: string[] }>;

/** A view like the Admin tables: a live query, and a filter held as view state. */
function FilteredNames() {
  const { data } = useQuery(NAMES);
  const [filter, setFilter] = useState('');
  return (
    <>
      <input aria-label="Filter" value={filter} onChange={(e) => setFilter(e.target.value)} />
      <ul>
        {data?.names
          .filter((n) => n.includes(filter))
          .map((n) => (
            <li key={n}>{n}</li>
          ))}
      </ul>
    </>
  );
}

const answer = (names: string[]): MockLink.MockedResponse => ({
  request: { query: NAMES },
  result: { data: { names } },
});

describe(RefreshButton, () => {
  it('re-queries the view and keeps its filter applied (sc-11848)', async () => {
    const screen = await renderWithContext(
      <>
        <RefreshButton />
        <FilteredNames />
      </>,
      { mocks: [answer(['Hopper DD', 'Lovelace Q']), answer(['Hopper DD', 'Renamed DD', 'Turing Q'])] },
    );
    await expect.element(screen.getByText('Lovelace Q')).toBeInTheDocument();
    await userEvent.fill(screen.getByRole('textbox', { name: 'Filter' }), 'DD');
    await expect.element(screen.getByText('Lovelace Q')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    await expect.element(screen.getByText('Renamed DD')).toBeInTheDocument();
    await expect.element(screen.getByRole('textbox', { name: 'Filter' })).toHaveValue('DD');
    // The second answer's non-matching row stays filtered out.
    await expect.element(screen.getByText('Turing Q')).not.toBeInTheDocument();
  });
});

import type { JSX } from 'react';

import { exploreProgramUrl } from '@/lib/explore';

/** A program or proposal reference label, linked to Explore in a new tab.
 *  An unreferenced row shows its internal id in the reference's place, which
 *  isn't a valid Explore path, so that falls back to plain text (sc-10159). */
export function ExploreLink({ reference, id }: { reference: string; id: string }): JSX.Element {
  return reference === id ? (
    <>{reference}</>
  ) : (
    <a href={exploreProgramUrl(reference)} target="_blank" rel="noreferrer">
      {reference}
    </a>
  );
}

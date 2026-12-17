import { describe, expect, it } from 'vitest';

import { exploreProgramUrl } from '@/lib/explore';
import { renderWithContext } from '@/test/render';

import { ExploreLink } from './ExploreLink';

describe(ExploreLink, () => {
  it('links a reference to Explore in a new tab', async () => {
    const screen = await renderWithContext(<ExploreLink reference="G-2027B-0042-D" id="p-42" />);
    const link = screen.getByRole('link', { name: 'G-2027B-0042-D' });
    await expect.element(link).toHaveAttribute('href', exploreProgramUrl('G-2027B-0042-D'));
    await expect.element(link).toHaveAttribute('target', '_blank');
  });

  it('shows an unreferenced row’s id as plain text', async () => {
    const screen = await renderWithContext(<ExploreLink reference="p-42" id="p-42" />);
    await expect.element(screen.getByText('p-42')).toBeInTheDocument();
    await expect.element(screen.getByRole('link')).not.toBeInTheDocument();
  });
});

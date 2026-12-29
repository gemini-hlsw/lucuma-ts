import type { MockedResponseOf } from '@gemini-hlsw/lucuma-common-ui/testing';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import { CONFLICTS_QUERY, similarModeTypes } from '@/gql/odb/conflicts';
import type { ChangeRequest } from '@/gql/types';
import { currentObservingNight } from '@/lib/semester';
import { file, noArchiveDuplications, observation, snapshot, storedMock } from '@/test/archiveDuplications';
import { renderWithContext } from '@/test/render';

import { ConfigurationRequestReview } from './ConfigurationRequestReview';

function request(id: string, overrides: Partial<ChangeRequest> = {}): ChangeRequest {
  return {
    id,
    programId: 'p-1',
    programReference: 'G-2027B-0042-DD',
    programTitle: 'A proposal',
    pi: 'Grace Hopper',
    status: 'REQUESTED',
    justification: 'Please observe.',
    feedback: '',
    createdAt: '2027-06-01T12:30:00Z',
    site: 'NORTH',
    ra: '02:39:12',
    dec: '+10:50:49',
    raDeg: 39.8,
    decDeg: 10.8,
    modeType: 'GMOS_NORTH_LONG_SLIT',
    instrument: 'GMOS-N',
    conditions: 'IQ70/CC70/SB80/WV80',
    observationIds: ['o-1'],
    observations: [],
    ...overrides,
  };
}

/** The conflict check runs once a request is selected; an empty result keeps the
 *  sub-table quiet so the test can focus on the approve/deny flow. */
const emptyConflicts = (): MockedResponseOf<typeof CONFLICTS_QUERY> => ({
  request: {
    query: CONFLICTS_QUERY,
    variables: {
      modeTypes: [...similarModeTypes('GMOS_NORTH_LONG_SLIT')].sort(),
      today: currentObservingNight(),
    },
  },
  maxUsageCount: Infinity,
  result: {
    data: {
      configurationRequests: { __typename: 'ConfigurationRequestSelectResult', matches: [] },
      observations: { __typename: 'ObservationSelectResult', matches: [] },
    },
  },
});

async function setup(onResolve = vi.fn().mockResolvedValue(true)) {
  const screen = await renderWithContext(
    <ConfigurationRequestReview
      requests={[request('cr-1'), request('cr-2')]}
      programLabel="G-2027B-0042-DD"
      observationsById={new Map()}
      resetKey="p-1"
      saving={false}
      onResolve={onResolve}
    />,
    { mocks: [emptyConflicts(), noArchiveDuplications()] },
  );
  return { screen, onResolve };
}

describe(ConfigurationRequestReview, () => {
  it('checks the selected requests’ observations against the archive', async () => {
    const screen = await renderWithContext(
      <ConfigurationRequestReview
        requests={[request('cr-1', { observationIds: ['o-7'] }), request('cr-2', { observationIds: ['o-8'] })]}
        programLabel="G-2027B-0042-DD"
        observationsById={new Map()}
        resetKey="p-1"
        saving={false}
        onResolve={vi.fn()}
      />,
      {
        mocks: [
          emptyConflicts(),
          storedMock(
            ['o-7'],
            [observation('o-7', snapshot('CHECKED', [file('N1.fits', 'GN-2024A-Q-1-2', 'PASS', 4)]))],
          ),
        ],
      },
    );

    await userEvent.click(screen.getByRole('checkbox', { name: 'Row Selected cr-1' }).last());

    await expect.element(screen.getByRole('row', { name: /cr-1.*GN-2024A-Q-1-2/ })).toBeInTheDocument();
  });

  it('shows no decision panel until a request is selected', async () => {
    const { screen } = await setup();
    await expect.element(screen.getByText('cr-1')).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
  });

  it('approves the selected requests through onResolve and clears the selection', async () => {
    const onResolve = vi.fn().mockResolvedValue(true);
    const { screen } = await setup(onResolve);

    // The row checkbox, not select-all; the role matches wrapper and input, so take the input.
    await userEvent.click(screen.getByRole('checkbox', { name: 'Row Selected cr-1' }).last());

    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await expect.poll(() => onResolve.mock.calls.length).toBe(1);
    // The seeded boilerplate goes out as the PI response.
    expect(onResolve).toHaveBeenCalledWith(['cr-1'], 'APPROVED', expect.stringContaining('have been approved'));

    // A successful resolve clears the draft, so the action panel disappears.
    await expect.element(screen.getByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
  });

  it('resolves without a response when the box is cleared', async () => {
    const onResolve = vi.fn().mockResolvedValue(true);
    const { screen } = await setup(onResolve);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Row Selected cr-1' }).last());
    await userEvent.click(screen.getByRole('button', { name: 'Deny' }));
    await userEvent.clear(screen.getByRole('textbox'));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await expect.poll(() => onResolve.mock.calls.length).toBe(1);
    expect(onResolve).toHaveBeenCalledWith(['cr-1'], 'DENIED', null);
  });

  it('keeps the draft and reports a failed resolve', async () => {
    const onResolve = vi.fn().mockRejectedValue(new Error('ODB unavailable'));
    const { screen } = await setup(onResolve);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Row Selected cr-1' }).last());
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await expect.element(screen.getByText('Update failed')).toBeVisible();
    // The reviewer's decision and selection survive, so they can retry.
    await expect.element(screen.getByRole('button', { name: 'Confirm' })).toBeVisible();
  });

  it('drops the draft when the request set changes', async () => {
    function Harness() {
      const [key, setKey] = useState('p-1');
      return (
        <>
          <button onClick={() => setKey('p-2')}>switch</button>
          <ConfigurationRequestReview
            requests={[request('cr-1')]}
            programLabel="G-2027B-0042-DD"
            observationsById={new Map()}
            resetKey={key}
            saving={false}
            onResolve={vi.fn().mockResolvedValue(true)}
          />
        </>
      );
    }
    const screen = await renderWithContext(<Harness />, { mocks: [emptyConflicts(), noArchiveDuplications()] });

    await userEvent.click(screen.getByRole('checkbox', { name: 'Row Selected cr-1' }).last());
    await expect.element(screen.getByRole('button', { name: 'Approve' })).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'switch' }));

    await expect.element(screen.getByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
  });

  it('names the program by its reference in the outcome toast', async () => {
    const screen = await renderWithContext(
      <ConfigurationRequestReview
        requests={[request('cr-1')]}
        programLabel="p-1"
        programReference="G-2027B-0042-DD"
        observationsById={new Map()}
        resetKey="p-1"
        saving={false}
        onResolve={vi.fn().mockResolvedValue(true)}
      />,
      { mocks: [emptyConflicts(), noArchiveDuplications()] },
    );
    await userEvent.click(screen.getByRole('checkbox', { name: 'Row Selected cr-1' }).last());
    await userEvent.click(screen.getByRole('button', { name: 'Deny' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await expect.element(screen.getByText('1 request in G-2027B-0042-DD')).toBeVisible();
  });

  it('keeps the current draft when an earlier resolve lands late', async () => {
    let finish: () => void = () => undefined;
    const slow = vi.fn().mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
    function Harness() {
      const [key, setKey] = useState('p-1');
      return (
        <>
          <button onClick={() => setKey('p-2')}>switch</button>
          <ConfigurationRequestReview
            requests={[request('cr-1')]}
            programLabel="G-2027B-0042-DD"
            observationsById={new Map()}
            resetKey={key}
            saving={false}
            onResolve={slow}
          />
        </>
      );
    }
    const screen = await renderWithContext(<Harness />, { mocks: [emptyConflicts(), noArchiveDuplications()] });

    // Start a resolve for the first program, move to the second, and start a draft there.
    await userEvent.click(screen.getByRole('checkbox', { name: 'Row Selected cr-1' }).last());
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await userEvent.click(screen.getByRole('button', { name: 'switch' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Row Selected cr-1' }).last());
    await userEvent.click(screen.getByRole('button', { name: 'Deny' }));

    finish();
    // Wait for its toast, so the check below can't pass by running first.
    await expect.element(screen.getByText('1 request in G-2027B-0042-DD')).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Confirm' })).toBeVisible();
  });

  it('keeps a new draft on the same program when an earlier resolve lands late', async () => {
    let finish: () => void = () => undefined;
    const slow = vi.fn().mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
    function Harness() {
      const [key, setKey] = useState('p-1');
      return (
        <>
          <button onClick={() => setKey('p-2')}>switch</button>
          <button onClick={() => setKey('p-1')}>back</button>
          <ConfigurationRequestReview
            requests={[request('cr-1')]}
            programLabel="G-2027B-0042-DD"
            observationsById={new Map()}
            resetKey={key}
            saving={false}
            onResolve={slow}
          />
        </>
      );
    }
    const screen = await renderWithContext(<Harness />, { mocks: [emptyConflicts(), noArchiveDuplications()] });

    // Start a resolve, go to the other program and back, and start a new draft.
    await userEvent.click(screen.getByRole('checkbox', { name: 'Row Selected cr-1' }).last());
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await userEvent.click(screen.getByRole('button', { name: 'switch' }));
    await userEvent.click(screen.getByRole('button', { name: 'back' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Row Selected cr-1' }).last());
    await userEvent.click(screen.getByRole('button', { name: 'Deny' }));

    finish();
    // Wait for its toast, so the check below can't pass by running first.
    await expect.element(screen.getByText('1 request in G-2027B-0042-DD')).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Confirm' })).toBeVisible();
  });
});

import { gql } from '@apollo/client';
import { afterEach, describe, expect, it } from 'vitest';

import { client } from './ApolloConfigs';

describe('the ODB cache', () => {
  afterEach(() => client.cache.reset());

  it("keeps a call's Gemini fields when another view reads fewer of them (sc-12124)", () => {
    const type = gql`
      fragment CallType on CallForProposals {
        gemini {
          type
        }
      }
    `;
    const id = 'CallForProposals:c-1';
    const gemini = { __typename: 'GeminiCallProperties' };
    client.cache.writeFragment({
      id,
      fragment: type,
      data: { __typename: 'CallForProposals', gemini: { ...gemini, type: 'FAST_TURNAROUND' } },
    });
    client.cache.writeFragment({
      id,
      fragment: gql`
        fragment CallPeriod on CallForProposals {
          gemini {
            proprietaryMonths
          }
        }
      `,
      data: { __typename: 'CallForProposals', gemini: { ...gemini, proprietaryMonths: 6 } },
    });
    expect(client.cache.readFragment({ id, fragment: type })).toMatchObject({ gemini: { type: 'FAST_TURNAROUND' } });
  });
});

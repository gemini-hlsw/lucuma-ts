import type { Band } from '@gql/odb/gen/graphql';

import type { OdbSourceProfile } from '@/types';

import { extractMagnitude } from './bands';

function profile(...brightnesses: [Band, string][]): OdbSourceProfile {
  return {
    __typename: 'SourceProfile',
    point: {
      __typename: 'SpectralDefinitionIntegrated',
      bandNormalized: {
        __typename: 'BandNormalizedIntegrated',
        brightnesses: brightnesses.map(([band, value]) => ({ __typename: 'BandBrightnessIntegrated', band, value })),
      },
    },
  };
}

describe(extractMagnitude, () => {
  it('uses the brightness in the requested band', () => {
    expect(extractMagnitude(profile(['GAIA', '12.1'], ['R', '11.5']), 'R')).toEqual({ name: 'R', value: 11.5 });
  });

  it('prefers GAIA without a requested band', () => {
    expect(extractMagnitude(profile(['R', '11.5'], ['GAIA', '12.1']))).toEqual({ name: 'G', value: 12.1 });
  });

  it('uses the band closest to 600 nm without GAIA', () => {
    // V (550 nm) is closer to 600 nm than R (670 nm) and J (1250 nm)
    expect(extractMagnitude(profile(['J', '9'], ['R', '11'], ['V', '12']))).toEqual({ name: 'V', value: 12 });
    expect(extractMagnitude(profile(['GAIA_BP', '13'], ['SLOAN_Z', '10']))).toEqual({ name: 'G_BP', value: 13 });
  });

  it('has no magnitude without a brightness', () => {
    expect(extractMagnitude(profile())).toEqual({ name: undefined, value: undefined });
    expect(extractMagnitude(undefined)).toEqual({ name: undefined, value: undefined });
    expect(extractMagnitude(profile(['GAIA', '12.1']), 'K')).toEqual({ name: undefined, value: undefined });
  });
});

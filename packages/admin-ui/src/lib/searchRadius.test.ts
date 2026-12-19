import { describe, expect, it } from 'vitest';

import { searchRadiusArcsec } from './searchRadius';

describe(searchRadiusArcsec, () => {
  it('is half the largest field-of-view dimension', () => {
    expect(searchRadiusArcsec('GMOS_SOUTH_LONG_SLIT')).toBe(165); // half the 5.5′ GMOS field
    expect(searchRadiusArcsec('FLAMINGOS_2_LONG_SLIT')).toBe(183); // 6.1′ circle / 2
  });

  it('floors the radius at 60″ for small-aperture configurations', () => {
    expect(searchRadiusArcsec('GHOST_IFU')).toBe(60);
    expect(searchRadiusArcsec('ALOPEKE_SPECKLE')).toBe(60);
    expect(searchRadiusArcsec('GNIRS_LONG_SLIT')).toBe(60); // 99″ slit / 2 < floor
  });

  it('uses the floor for modes without a listed field', () => {
    expect(searchRadiusArcsec('VISITOR_NORTH')).toBe(60);
    expect(searchRadiusArcsec(null)).toBe(60);
  });
});

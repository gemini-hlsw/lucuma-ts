import {
  createAltairInstrument,
  createCalParams,
  createConfiguration,
  createInstrumentConfig,
  createRotator,
  createTarget,
} from '@/test/create';
import type { AltairInstrument, Configuration } from '@/types';

import { createTcsConfigInput, createUpdateSelectedTargetVariables } from './inputs';

describe(createTcsConfigInput, () => {
  const create = ({
    configuration = createConfiguration(),
    altair,
  }: { configuration?: Configuration; altair?: AltairInstrument } = {}) =>
    createTcsConfigInput(
      createInstrumentConfig(),
      createRotator(),
      createTarget(),
      createTarget({ type: 'OIWFS' }),
      createTarget({ type: 'PWFS1' }),
      createTarget({ type: 'PWFS2' }),
      createCalParams(),
      configuration,
      createTarget({ type: 'AOWFS', name: 'AOWFS star' }),
      altair,
    );

  it('should track probes in nod A chop A and nod B chop B for Normal Guiding', () => {
    const normalTracking = { nodAchopA: true, nodAchopB: false, nodBchopA: false, nodBchopB: true };

    const input = create();

    expect(input.oiwfs?.tracking).toEqual(normalTracking);
    expect(input.pwfs1?.tracking).toEqual(normalTracking);
    expect(input.pwfs2?.tracking).toEqual(normalTracking);
  });

  it('should not track the probe when its guiding is Off', () => {
    const input = create({ configuration: createConfiguration({ p1GuidingType: 'OFF' }) });

    expect(input.pwfs1?.tracking).toEqual({ nodAchopA: false, nodAchopB: false, nodBchopA: false, nodBchopB: false });
    expect(input.oiwfs?.tracking.nodAchopA).toBe(true);
    expect(input.pwfs2?.tracking.nodAchopA).toBe(true);
  });

  describe('Altair', () => {
    it('should send the Altair configuration and AOWFS target when the observation uses Altair', () => {
      const input = create({
        altair: createAltairInstrument({ mode: 'NGS', fieldLens: 'IN', guideStarMagnitude: 11.5, force: true }),
      });

      expect(input.altair).toStrictEqual({
        mode: 'NGS',
        fieldLens: 'IN',
        ndFilter: 'OUT',
        guideStarMagnitude: 11.5,
        seeing: 0.8,
        windSpeed: 20,
        beamSplitter: 'BS_850_2500',
        deployAdc: true,
        adjustAdc: true,
        force: true,
      });
      expect(input.aowfs?.target.name).toBe('AOWFS star');
      expect(input.aowfs?.tracking.nodAchopA).toBe(true);
    });

    it('should select the field lens automatically for a stored Out position in a laser mode', () => {
      const input = create({ altair: createAltairInstrument({ mode: 'LGS', fieldLens: 'OUT' }) });

      expect(input.altair?.fieldLens).toBeNull();
    });

    it('should not track the AOWFS when its guiding is Off', () => {
      const input = create({
        altair: createAltairInstrument({ mode: 'NGS' }),
        configuration: createConfiguration({ aoGuidingType: 'OFF' }),
      });

      expect(input.aowfs?.tracking).toEqual({ nodAchopA: false, nodAchopB: false, nodBchopA: false, nodBchopB: false });
    });

    it('should send neither Altair nor the AOWFS target when the observation does not use Altair', () => {
      const input = create({ altair: createAltairInstrument({ mode: null }) });

      expect(input.altair).toBeUndefined();
      expect(input.aowfs).toBeUndefined();
    });
  });
});

describe(createUpdateSelectedTargetVariables, () => {
  it('should select the AOWFS target without changing the guider target', () => {
    expect(createUpdateSelectedTargetVariables(1, 'AOWFS', 7)).toStrictEqual({ pk: 1, selectedAoTarget: 7 });
  });
});

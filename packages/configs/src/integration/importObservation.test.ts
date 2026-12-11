import type { ImportObservationInput } from '../graphql/gen/types.generated.ts';
import { INITIAL_ALTAIR_INSTRUMENT } from '../prisma/queries/init/instruments.ts';
import { test } from './setup.ts';

describe('importObservation', () => {
  const query = `#graphql
    mutation doImportObservation($input: ImportObservationInput!) {
      importObservation(input: $input) {
        rotator {
          pk
        }
        configuration {
          pk
        }
      }
    }`;

  test('imports rotator and configuration data', async ({ executeGraphql, prisma }) => {
    const response = await executeGraphql({
      query,
      variables: {
        input: {
          configurationPk: 1,
          guideLoopPk: 1,
          observation: {
            id: 'o-123',
            title: 'obs title',
            subtitle: 'obs subtitle',
            reference: undefined,
            instrument: 'GMOS_NORTH',
          },
          targets: {
            base: [],
            oiwfs: [],
            pwfs1: [],
            pwfs2: [],
            aowfs: [],
          },
          rotator: { pk: 1, angle: 1.1, tracking: 'TRACKING' },
        } satisfies ImportObservationInput,
      },
    });

    expect(await prisma.rotator.findUnique({ where: { pk: 1 } })).toStrictEqual({
      pk: 1,
      tracking: 'TRACKING',
      angle: 1.1,
    });
    expect(await prisma.configuration.findUnique({ where: { pk: 1 } })).toStrictEqual({
      pk: 1,
      baffleMode: 'AUTO',
      centralBaffle: null,
      deployableBaffle: null,
      obsId: 'o-123',
      obsInstrument: 'GMOS_NORTH',
      obsReference: null,
      programLabel: null,
      obsSubtitle: 'obs subtitle',
      obsTitle: 'obs title',
      oiGuidingType: 'NORMAL',
      p1GuidingType: 'NORMAL',
      p2GuidingType: 'NORMAL',
      aoGuidingType: 'NORMAL',
      selectedAoTarget: null,
      selectedGuiderTarget: null,
      selectedOiTarget: null,
      selectedP1Target: null,
      selectedP2Target: null,
      selectedTarget: null,
      fpu: null,
    });
    expect(response.data).toStrictEqual({
      importObservation: {
        configuration: { pk: 1 },
        rotator: { pk: 1 },
      },
    });
  });

  test('imports targets', async ({ executeGraphql, prisma }) => {
    const response = await executeGraphql({
      query,
      variables: {
        input: {
          configurationPk: 1,
          guideLoopPk: 1,
          observation: {
            id: 'o-456',
            title: 'obs title 2',
            subtitle: 'obs subtitle 2',
            reference: 'ref-456',
            programLabel: 'G-2026B-ENG-GMOSS-01',
            instrument: 'GMOS_SOUTH',
          },
          targets: {
            base: [
              {
                id: 't-1',
                name: 'Base Target',
                type: 'SCIENCE',
                sidereal: {
                  coord1: 10,
                  coord2: 20,
                },
              },
              {
                id: 't-2',
                name: 'Base Nonsidereal Target',
                type: 'BLINDOFFSET',
                nonsidereal: {
                  des: '2024 AB',
                  keyType: 'MAJOR_BODY',
                },
              },
            ],
            oiwfs: [
              {
                id: 't-3',
                name: 'OIWFS Target',
                type: 'OIWFS',
                sidereal: {
                  coord1: 30,
                  coord2: 40,
                },
              },
            ],
            pwfs1: [],
            pwfs2: [],
            aowfs: [],
          },
          rotator: { pk: 1, angle: 2.2, tracking: 'TRACKING' },
        } satisfies ImportObservationInput,
      },
    });

    expect(
      await prisma.target.findMany({
        select: {
          id: true,
          name: true,
          type: true,
          sidereal: { select: { coord1: true, coord2: true } },
          nonsidereal: { select: { des: true, keyType: true } },
        },
      }),
    ).toStrictEqual([
      { id: 't-1', name: 'Base Target', type: 'SCIENCE', sidereal: { coord1: 10, coord2: 20 }, nonsidereal: null },
      {
        id: 't-2',
        name: 'Base Nonsidereal Target',
        type: 'BLINDOFFSET',
        sidereal: null,
        nonsidereal: { des: '2024 AB', keyType: 'MAJOR_BODY' },
      },
      { id: 't-3', name: 'OIWFS Target', type: 'OIWFS', sidereal: { coord1: 30, coord2: 40 }, nonsidereal: null },
    ]);
    expect(await prisma.configuration.findUnique({ where: { pk: 1 } })).toStrictEqual({
      pk: 1,
      baffleMode: 'AUTO',
      centralBaffle: null,
      deployableBaffle: null,
      obsId: 'o-456',
      obsInstrument: 'GMOS_SOUTH',
      obsReference: 'ref-456',
      programLabel: 'G-2026B-ENG-GMOSS-01',
      obsSubtitle: 'obs subtitle 2',
      obsTitle: 'obs title 2',
      oiGuidingType: 'NORMAL',
      p1GuidingType: 'NORMAL',
      p2GuidingType: 'NORMAL',
      aoGuidingType: 'NORMAL',
      selectedAoTarget: null,
      selectedGuiderTarget: 3,
      selectedOiTarget: 3,
      selectedP1Target: null,
      selectedP2Target: null,
      // The blind offset target is selected over the science target
      selectedTarget: 2,
      fpu: null,
    });
    expect(await prisma.guideLoop.findUnique({ where: { pk: 1 } })).toStrictEqual({
      pk: 1,
      m2TipTiltEnable: true,
      m2TipTiltSource: 'OIWFS',
      m2FocusEnable: true,
      m2FocusSource: 'OIWFS',
      m2TipTiltFocusLink: true,
      m2ComaEnable: false,
      m1CorrectionsEnable: true,
      m2ComaM1CorrectionsSource: 'OIWFS',
      mountOffload: true,
      daytimeMode: true,
      probeTracking: 'NONE',
      lightPath: 'Sky ➡ AO ➡ AC',
    });
    expect(response.data).toStrictEqual({
      importObservation: {
        configuration: { pk: 1 },
        rotator: { pk: 1 },
      },
    });
  });

  test('sets guide correction source from selected PWFS guider', async ({ executeGraphql, prisma }) => {
    await executeGraphql({
      query,
      variables: {
        input: {
          configurationPk: 1,
          guideLoopPk: 1,
          observation: {
            id: 'o-900',
            title: 'obs title 900',
            subtitle: 'obs subtitle 900',
            reference: 'ref-900',
            instrument: 'GMOS_NORTH',
          },
          targets: {
            base: [],
            oiwfs: [],
            pwfs1: [
              {
                id: 't-900',
                name: 'PWFS1 Target',
                sidereal: {
                  coord1: 10,
                  coord2: 20,
                },
              },
            ],
            pwfs2: [],
            aowfs: [],
          },
          rotator: { pk: 1, angle: 3.1, tracking: 'TRACKING' },
        } satisfies ImportObservationInput,
      },
    });

    expect(await prisma.guideLoop.findUnique({ where: { pk: 1 } })).toStrictEqual({
      pk: 1,
      m2TipTiltEnable: true,
      m2TipTiltSource: 'PWFS1',
      m2FocusEnable: true,
      m2FocusSource: 'PWFS1',
      m2TipTiltFocusLink: true,
      m2ComaEnable: true,
      m1CorrectionsEnable: true,
      m2ComaM1CorrectionsSource: 'PWFS1',
      mountOffload: true,
      daytimeMode: true,
      probeTracking: 'NONE',
      lightPath: 'Sky ➡ AO ➡ AC',
    });
  });

  test('disables guide corrections when no guider targets are selected', async ({ executeGraphql, prisma }) => {
    await executeGraphql({
      query,
      variables: {
        input: {
          configurationPk: 1,
          guideLoopPk: 1,
          observation: {
            id: 'o-800',
            title: 'obs title 800',
            subtitle: 'obs subtitle 800',
            reference: 'ref-800',
            instrument: 'GMOS_NORTH',
          },
          targets: {
            base: [
              {
                id: 't-800',
                name: 'Base Target Only',
                type: 'SCIENCE',
                sidereal: {
                  coord1: 10,
                  coord2: 20,
                },
              },
            ],
            oiwfs: [],
            pwfs1: [],
            pwfs2: [],
            aowfs: [],
          },
          rotator: { pk: 1, angle: 2.5, tracking: 'TRACKING' },
        } satisfies ImportObservationInput,
      },
    });

    expect(await prisma.guideLoop.findUnique({ where: { pk: 1 } })).toStrictEqual({
      pk: 1,
      m2TipTiltEnable: false,
      m2TipTiltSource: '',
      m2FocusEnable: false,
      m2FocusSource: '',
      m2TipTiltFocusLink: true,
      m2ComaEnable: false,
      m1CorrectionsEnable: false,
      m2ComaM1CorrectionsSource: '',
      mountOffload: true,
      daytimeMode: true,
      probeTracking: 'NONE',
      lightPath: 'Sky ➡ AO ➡ AC',
    });
  });

  test('disables guide corrections when multiple guider types are selected', async ({ executeGraphql, prisma }) => {
    await executeGraphql({
      query,
      variables: {
        input: {
          configurationPk: 1,
          guideLoopPk: 1,
          observation: {
            id: 'o-850',
            title: 'obs title 850',
            subtitle: 'obs subtitle 850',
            reference: 'ref-850',
            instrument: 'GMOS_NORTH',
          },
          targets: {
            base: [],
            oiwfs: [
              {
                id: 't-4',
                name: 'OIWFS Target',
                sidereal: {
                  coord1: 10,
                  coord2: 20,
                },
              },
            ],
            pwfs1: [
              {
                id: 't-5',
                name: 'PWFS1 Target',
                sidereal: {
                  coord1: 30,
                  coord2: 40,
                },
              },
            ],
            pwfs2: [],
            aowfs: [],
          },
          rotator: { pk: 1, angle: 2.7, tracking: 'TRACKING' },
        } satisfies ImportObservationInput,
      },
    });

    expect(await prisma.guideLoop.findUnique({ where: { pk: 1 } })).toStrictEqual({
      pk: 1,
      m2TipTiltEnable: false,
      m2TipTiltSource: '',
      m2FocusEnable: false,
      m2FocusSource: '',
      m2TipTiltFocusLink: true,
      m2ComaEnable: false,
      m1CorrectionsEnable: false,
      m2ComaM1CorrectionsSource: '',
      mountOffload: true,
      daytimeMode: true,
      probeTracking: 'NONE',
      lightPath: 'Sky ➡ AO ➡ AC',
    });
  });

  test('sets guide correction source to PWFS2 when selected', async ({ executeGraphql, prisma }) => {
    await executeGraphql({
      query,
      variables: {
        input: {
          configurationPk: 1,
          guideLoopPk: 1,
          observation: {
            id: 'o-950',
            title: 'obs title 950',
            subtitle: 'obs subtitle 950',
            reference: 'ref-950',
            instrument: 'GMOS_NORTH',
          },
          targets: {
            base: [],
            oiwfs: [],
            pwfs1: [],
            pwfs2: [
              {
                id: 't-950',
                name: 'PWFS2 Target',
                sidereal: {
                  coord1: 50,
                  coord2: 60,
                },
              },
            ],
            aowfs: [],
          },
          rotator: { pk: 1, angle: 3.5, tracking: 'TRACKING' },
        } satisfies ImportObservationInput,
      },
    });

    expect(await prisma.guideLoop.findUnique({ where: { pk: 1 } })).toStrictEqual({
      pk: 1,
      m2TipTiltEnable: true,
      m2TipTiltSource: 'PWFS2',
      m2FocusEnable: true,
      m2FocusSource: 'PWFS2',
      m2TipTiltFocusLink: true,
      m2ComaEnable: true,
      m1CorrectionsEnable: true,
      m2ComaM1CorrectionsSource: 'PWFS2',
      mountOffload: true,
      daytimeMode: true,
      probeTracking: 'NONE',
      lightPath: 'Sky ➡ AO ➡ AC',
    });
  });

  test('imports the Altair configuration and AOWFS target', async ({ executeGraphql, prisma }) => {
    await prisma.altairInstrument.update({
      where: { pk: 1 },
      data: { seeing: 0.5, windSpeed: 12, beamSplitter: 'BS_589', deployAdc: false, adjustAdc: false, force: true },
    });

    await executeGraphql({
      query,
      variables: {
        input: {
          configurationPk: 1,
          guideLoopPk: 1,
          observation: {
            id: 'o-1000',
            title: 'obs title 1000',
            instrument: 'GNIRS',
          },
          targets: {
            base: [],
            oiwfs: [],
            pwfs1: [],
            pwfs2: [],
            aowfs: [{ id: 't-1000', name: 'AOWFS Target', magnitude: 12.5, sidereal: { coord1: 70, coord2: 80 } }],
          },
          rotator: { pk: 1, angle: 0, tracking: 'TRACKING' },
          altair: { pk: 1, mode: 'NGS', fieldLens: 'IN', ndFilter: 'IN' },
        } satisfies ImportObservationInput,
      },
    });

    const aoTarget = await prisma.target.findFirst({ where: { type: 'AOWFS' } });
    expect(aoTarget).toMatchObject({ id: 't-1000', name: 'AOWFS Target' });
    expect(await prisma.configuration.findUnique({ where: { pk: 1 } })).toMatchObject({
      selectedAoTarget: aoTarget?.pk,
    });
    expect(await prisma.altairInstrument.findUnique({ where: { pk: 1 } })).toStrictEqual({
      pk: 1,
      ...INITIAL_ALTAIR_INSTRUMENT,
      mode: 'NGS',
      fieldLens: 'IN',
      ndFilter: 'IN',
      guideStarMagnitude: 12.5,
    });
  });

  test('resets the Altair guide star magnitude without a single AOWFS target', async ({ executeGraphql, prisma }) => {
    await prisma.altairInstrument.update({ where: { pk: 1 }, data: { guideStarMagnitude: 8 } });
    const aowfsTarget = (id: string, magnitude: number) => ({
      id,
      name: `AOWFS Target ${id}`,
      magnitude,
      sidereal: { coord1: 70, coord2: 80 },
    });

    await executeGraphql({
      query,
      variables: {
        input: {
          configurationPk: 1,
          guideLoopPk: 1,
          observation: { id: 'o-1050', title: 'obs title 1050', instrument: 'GNIRS' },
          targets: {
            base: [],
            oiwfs: [],
            pwfs1: [],
            pwfs2: [],
            aowfs: [aowfsTarget('t-1050', 12.5), aowfsTarget('t-1051', 13.5)],
          },
          rotator: { pk: 1, angle: 0, tracking: 'TRACKING' },
          altair: { pk: 1, mode: 'NGS' },
        } satisfies ImportObservationInput,
      },
    });

    expect(await prisma.configuration.findUnique({ where: { pk: 1 } })).toMatchObject({ selectedAoTarget: null });
    expect(await prisma.altairInstrument.findUnique({ where: { pk: 1 } })).toMatchObject({
      guideStarMagnitude: INITIAL_ALTAIR_INSTRUMENT.guideStarMagnitude,
      // The observation uses Altair without an explicit field lens, so it is selected automatically
      fieldLens: null,
    });
  });

  test('resets Altair to its defaults when the observation does not use Altair', async ({ executeGraphql, prisma }) => {
    await prisma.altairInstrument.update({
      where: { pk: 1 },
      data: { mode: 'LGS', fieldLens: 'IN', ndFilter: 'IN', seeing: 0.5, guideStarMagnitude: 8, force: true },
    });

    await executeGraphql({
      query,
      variables: {
        input: {
          configurationPk: 1,
          guideLoopPk: 1,
          observation: { id: 'o-1100', title: 'obs title 1100', instrument: 'GMOS_NORTH' },
          targets: { base: [], oiwfs: [], pwfs1: [], pwfs2: [], aowfs: [] },
          rotator: { pk: 1, angle: 0, tracking: 'TRACKING' },
          altair: { pk: 1 },
        } satisfies ImportObservationInput,
      },
    });

    expect(await prisma.altairInstrument.findUnique({ where: { pk: 1 } })).toStrictEqual({
      pk: 1,
      ...INITIAL_ALTAIR_INSTRUMENT,
    });
  });

  test('deletes temporary instruments', async ({ executeGraphql, prisma }) => {
    await prisma.instrument.create({
      data: {
        name: 'GMOS_NORTH',
        isTemporary: true,
        issPort: 2,
        extraParams: {},
      },
    });

    await executeGraphql({
      query,
      variables: {
        input: {
          configurationPk: 1,
          guideLoopPk: 1,
          observation: {
            id: 'o-789',
            title: 'obs title 3',
            subtitle: 'obs subtitle 3',
            reference: 'ref-789',
            instrument: 'GMOS_NORTH',
          },
          targets: {
            base: [],
            oiwfs: [],
            pwfs1: [],
            pwfs2: [],
            aowfs: [],
          },
          rotator: { pk: 1, angle: 3.3, tracking: 'TRACKING' },
        } satisfies ImportObservationInput,
      },
    });

    const instruments = await prisma.instrument.findMany({ where: { isTemporary: true } });
    expect(instruments).toHaveLength(0);
  });
});

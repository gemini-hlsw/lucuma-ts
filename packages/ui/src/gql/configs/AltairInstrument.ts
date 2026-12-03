import { skipToken, useMutation, useQuery } from '@apollo/client/react';
import { useServerConfigValue } from '@gql/server/ServerConfiguration';

import { graphql } from './gen';

export const ALTAIR_INSTRUMENT_FRAGMENT = graphql(`
  fragment AltairInstrumentItem on AltairInstrument {
    pk
    mode
    fieldLens
    ndFilter
    guideStarMagnitude
    seeing
    windSpeed
    beamSplitter
    deployAdc
    adjustAdc
    force
  }
`);

export const GET_ALTAIR_INSTRUMENT = graphql(`
  query AltairInstrument {
    altairInstrument {
      ...AltairInstrumentItem
    }
  }
`);

/**
 * The Altair instrument of the site. Only Gemini North has Altair, so at other sites the query is skipped
 * and the data is undefined.
 */
export function useAltairInstrument() {
  const { site } = useServerConfigValue();
  const hasAltair = site === 'GN';
  const { data, loading } = useQuery(
    GET_ALTAIR_INSTRUMENT,
    hasAltair ? { context: { clientName: 'navigateConfigs' } } : skipToken,
  );
  return { data: hasAltair ? data?.altairInstrument : undefined, loading, hasAltair };
}

export const UPDATE_ALTAIR_INSTRUMENT = graphql(`
  mutation UpdateAltairInstrument(
    $pk: PosInt!
    $mode: AltairMode
    $fieldLens: FieldLens
    $ndFilter: AltairNdFilter
    $guideStarMagnitude: Float
    $seeing: Float
    $windSpeed: Float
    $beamSplitter: AltairBeamSplitter
    $deployAdc: Boolean
    $adjustAdc: Boolean
    $force: Boolean
  ) {
    updateAltairInstrument(
      pk: $pk
      mode: $mode
      fieldLens: $fieldLens
      ndFilter: $ndFilter
      guideStarMagnitude: $guideStarMagnitude
      seeing: $seeing
      windSpeed: $windSpeed
      beamSplitter: $beamSplitter
      deployAdc: $deployAdc
      adjustAdc: $adjustAdc
      force: $force
    ) {
      ...AltairInstrumentItem
    }
  }
`);

export function useUpdateAltairInstrument() {
  const altairInstrument = useAltairInstrument().data;
  return useMutation(UPDATE_ALTAIR_INSTRUMENT, {
    context: { clientName: 'navigateConfigs' },
    optimisticResponse: (vars, { IGNORE }) =>
      altairInstrument
        ? {
            updateAltairInstrument: {
              ...altairInstrument,
              ...vars,
            } as typeof altairInstrument,
          }
        : IGNORE,
  });
}

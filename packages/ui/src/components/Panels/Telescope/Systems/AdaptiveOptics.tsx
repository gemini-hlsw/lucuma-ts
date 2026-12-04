import { isNotNullish, NumberInput, when } from '@gemini-hlsw/lucuma-common-ui';
import { useAltairInstrument, useUpdateAltairInstrument } from '@gql/configs/AltairInstrument';
import { useGemsInstrument, useUpdateGemsInstrument } from '@gql/configs/GemsInstrument';
import type {
  AltairBeamSplitter,
  AltairMode,
  FieldLens,
  UpdateAltairInstrumentMutationVariables,
  UpdateGemsInstrumentMutationVariables,
} from '@gql/configs/gen/graphql';
import { altairFieldLens } from '@Telescope/Targets/inputs';
import { Checkbox } from 'primereact/checkbox';
import { Dropdown } from 'primereact/dropdown';

import type { GemsInstrument } from '@/types';

import { Title } from '../../../Shared/Title/Title';

export function GeMS({ canEdit }: { canEdit: boolean }) {
  const state = useGemsInstrument().data?.gemsInstrument ?? ({} as GemsInstrument);
  const [updateGemsInstrument, { loading }] = useUpdateGemsInstrument();

  async function modifyGemsInstrument<T extends keyof UpdateGemsInstrumentMutationVariables>(
    name: T,
    value: NonNullable<UpdateGemsInstrumentMutationVariables[T]>,
  ) {
    if (isNotNullish(state.pk)) await updateGemsInstrument({ variables: { pk: state.pk, [name]: value } });
  }

  return (
    <div className="ao-gems under-construction">
      <Title title="GeMS" />
      <div className="body">
        <label htmlFor="adc" className="label">
          ADC
        </label>
        <Checkbox
          inputId="adc"
          disabled={!canEdit || loading}
          checked={state.adc}
          onChange={() => modifyGemsInstrument('adc', !state.adc)}
        />
        <label htmlFor="beamsplitter" className="label">
          Beamsplitter
        </label>
        <Dropdown
          inputId="beamsplitter"
          disabled={!canEdit}
          loading={loading}
          value={state.beamsplitter}
          options={['400 nm', '550 nm', '700nm', '850 nm', '1000 nm']}
          onChange={(e) => modifyGemsInstrument('beamsplitter', e.value as string)}
          placeholder="Select a beamsplitter"
        />
        <label htmlFor="asometric-mode" className="label">
          Astrometric mode
        </label>
        <Dropdown
          inputId="asometric-mode"
          disabled={!canEdit}
          loading={loading}
          value={state.astrometricMode}
          options={['Best', 'Average']}
          onChange={(e) => modifyGemsInstrument('astrometricMode', e.value as string)}
          placeholder="Select a mode"
        />
      </div>
    </div>
  );
}

const altairModeLabels = {
  NGS: 'NGS',
  LGS: 'LGS',
  LGS_P1: 'LGS + PWFS1',
} satisfies Record<AltairMode, string>;

const beamSplitterOptions = [
  { label: '589 nm', value: 'BS_589' },
  { label: '850-2500 nm', value: 'BS_850_2500' },
  { label: '850-5000 nm', value: 'BS_850_5000' },
] satisfies { label: string; value: AltairBeamSplitter }[];

type FieldLensOption = FieldLens | 'AUTO';

const fieldLensOptions = [
  { label: 'Auto', value: 'AUTO' },
  { label: 'In', value: 'IN' },
  { label: 'Out', value: 'OUT' },
] satisfies { label: string; value: FieldLensOption }[];

export function Altair({ canEdit }: { canEdit: boolean }) {
  const { data, loading: altairInstrumentLoading } = useAltairInstrument();
  const [updateAltairInstrument, { loading: updateLoading }] = useUpdateAltairInstrument();

  async function modifyAltairInstrument<T extends Exclude<keyof UpdateAltairInstrumentMutationVariables, 'pk'>>(
    name: T,
    value: UpdateAltairInstrumentMutationVariables[T],
  ) {
    if (isNotNullish(data)) await updateAltairInstrument({ variables: { pk: data.pk, [name]: value } });
  }

  const loading = altairInstrumentLoading || updateLoading;
  const disabled = !canEdit || loading;

  // The laser modes always use the field lens
  const isLgs = data?.mode === 'LGS' || data?.mode === 'LGS_P1';

  return (
    <div className="ao-altair">
      <Title title="Altair" />
      <div className="body">
        <span className="label">Mode</span>
        <span data-testid="altair-mode" title="Taken from the observation">
          {data?.mode ? altairModeLabels[data.mode] : 'Off'}
        </span>
        <label htmlFor="beam-splitter" className="label">
          Beam splitter
        </label>
        <Dropdown
          inputId="beam-splitter"
          loading={loading}
          disabled={disabled}
          value={data?.beamSplitter}
          options={beamSplitterOptions}
          onChange={(e) => modifyAltairInstrument('beamSplitter', e.value as AltairBeamSplitter)}
          placeholder="Select a beam splitter"
        />
        <label htmlFor="star-mag" className="label">
          Star Mag
        </label>
        <NumberInput
          inputId="star-mag"
          disabled={disabled}
          value={data?.guideStarMagnitude}
          maxFractionDigits={2}
          onValueChange={(e) => when(e.value, (v) => modifyAltairInstrument('guideStarMagnitude', v))}
        />
        <label htmlFor="field-lens" className="label">
          Field Lens
        </label>
        <Dropdown
          inputId="field-lens"
          loading={loading}
          disabled={disabled}
          value={when(data, altairFieldLens) ?? 'AUTO'}
          options={isLgs ? fieldLensOptions.filter((o) => o.value !== 'OUT') : fieldLensOptions}
          onChange={(e) => modifyAltairInstrument('fieldLens', e.value === 'AUTO' ? null : (e.value as FieldLens))}
        />
        <label htmlFor="seeing" className="label">
          Seeing r0
        </label>
        <NumberInput
          inputId="seeing"
          disabled={disabled}
          value={data?.seeing}
          maxFractionDigits={2}
          onValueChange={(e) => when(e.value, (v) => modifyAltairInstrument('seeing', v))}
        />
        <label htmlFor="nd-filter" className="label">
          ND filter
        </label>
        <Checkbox
          inputId="nd-filter"
          disabled={disabled}
          checked={data?.ndFilter === 'IN'}
          onChange={(e) => modifyAltairInstrument('ndFilter', e.checked ? 'IN' : 'OUT')}
        />
        <label htmlFor="wind-speed" className="label">
          Wind speed
        </label>
        <NumberInput
          inputId="wind-speed"
          disabled={disabled}
          value={data?.windSpeed}
          maxFractionDigits={2}
          suffix=" m/s"
          onValueChange={(e) => when(e.value, (v) => modifyAltairInstrument('windSpeed', v))}
        />
        <label htmlFor="deploy-adc" className="label">
          Deploy ADC
        </label>
        <Checkbox
          inputId="deploy-adc"
          disabled={disabled}
          checked={data?.deployAdc ?? false}
          onChange={(e) => modifyAltairInstrument('deployAdc', e.checked)}
        />
        <label htmlFor="force" className="label">
          Force
        </label>
        <Checkbox
          inputId="force"
          disabled={disabled}
          checked={data?.force ?? false}
          onChange={(e) => modifyAltairInstrument('force', e.checked)}
        />
        <label htmlFor="adjust-adc" className="label">
          Adjust ADC
        </label>
        <Checkbox
          inputId="adjust-adc"
          disabled={disabled}
          checked={data?.adjustAdc ?? false}
          onChange={(e) => modifyAltairInstrument('adjustAdc', e.checked)}
        />
      </div>
    </div>
  );
}

import { useImportObservation } from '@Contexts/Variables/Modals/OdbImport/useImportObservation';
import { isNullish, List, useToastApi } from '@gemini-hlsw/lucuma-common-ui';
import { observingNightAt } from '@gemini-hlsw/lucuma-core';
import { useConfiguration } from '@gql/configs/Configuration';
import { useObservationById } from '@gql/odb/Observation';
import { useRefreshEphemerisFiles } from '@gql/server/Ephemeris';
import { useServerConfigValue } from '@gql/server/ServerConfiguration';
import { Title, TitleDropdown } from '@Shared/Title/Title';
import { Button } from 'primereact/button';
import { Divider } from 'primereact/divider';

import { useCanEdit } from '@/components/atoms/auth';
import { useSetCatalogVisible } from '@/components/atoms/catalog';
import { useSetOdbVisible } from '@/components/atoms/odb';

interface ParamsInterface {
  prevPanel: () => void;
  nextPanel: () => void;
}

export function TelescopeTitle({ prevPanel, nextPanel }: ParamsInterface) {
  const { site } = useServerConfigValue();
  const canEdit = useCanEdit();
  const setOdbVisible = useSetOdbVisible();
  const setCatalogVisible = useSetCatalogVisible();

  const { data: configurationData, loading: configurationLoading } = useConfiguration();
  const configuration = configurationData?.configuration;
  const [importObservation, { loading: importLoading }] = useImportObservation();
  const [getObservation, { loading: getObservationLoading }] = useObservationById();
  const [refreshEphemerisFiles, { loading: refreshLoading }] = useRefreshEphemerisFiles();

  const toast = useToastApi();

  async function reimportObservation() {
    if (!configuration?.obsId) return;
    const { data } = await getObservation({
      context: { clientName: 'odb' },
      variables: {
        obsId: configuration?.obsId,
      },
    });

    if (data?.observation) {
      await importObservation(data.observation);
      toast.success(
        'Observation reimported',
        `Observation ${data.observation.id} (ref ${configuration.obsReference ?? 'unknown'}) has been reimported successfully.`,
      );
    } else {
      toast.error(
        'Reimport failed',
        `Observation ${configuration?.obsId} (ref ${configuration.obsReference ?? 'unknown'}) could not be found in the ODB.`,
      );
    }
  }

  async function refreshEphemerides() {
    const observingNight = observingNightAt(site, new Date());

    const { data } = await refreshEphemerisFiles({ variables: { observingNight } });
    if (data?.refreshEphemerisFiles.result === 'SUCCESS') {
      toast.success('Success', `Ephemerides refreshed (for ${observingNight})`);
    }
  }

  const loading = importLoading || getObservationLoading || configurationLoading || refreshLoading;

  return (
    <Title title="TELESCOPE SETUP" prevPanel={prevPanel} nextPanel={nextPanel}>
      <TitleDropdown icon={<List />}>
        <Button
          disabled={!canEdit}
          text
          severity="info"
          label="Import new observation from ODB"
          onClick={() => setOdbVisible(true)}
        />
        <Button
          disabled={!canEdit || loading || isNullish(configuration?.obsId)}
          text
          severity="info"
          label="Reimport current observation from ODB"
          onClick={reimportObservation}
        />
        <Button
          disabled={!canEdit}
          text
          severity="info"
          label="Import from catalog"
          onClick={() => setCatalogVisible(true)}
        />
        <Button
          disabled={!canEdit || loading}
          text
          severity="info"
          label="Refresh TCS ephemerides"
          onClick={refreshEphemerides}
        />
        <Divider />
        <Button
          disabled={!canEdit}
          text
          severity="warning"
          className="p-button-text under-construction"
          label="Edit targets"
        />
      </TitleDropdown>
    </Title>
  );
}

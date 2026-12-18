import { atom, useAtomValue } from 'jotai';

export const wsIsConnectedAtom = atom(false);

export const useWsIsConnectedValue = () => useAtomValue(wsIsConnectedAtom);

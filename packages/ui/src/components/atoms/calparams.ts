import { useAtom, useSetAtom } from 'jotai';

import { atomWithToggle } from './atomWithToggle';

const calParamsVisibleAtom = atomWithToggle(false);
export const useCalParamsVisible = () => useAtom(calParamsVisibleAtom);
export const useSetCalParamsVisible = () => useSetAtom(calParamsVisibleAtom);

const calParamsHistoryAtom = atomWithToggle(false);
export const useCalParamsHistoryVisible = () => useAtom(calParamsHistoryAtom);
export const useSetCalParamsHistoryVisible = () => useSetAtom(calParamsHistoryAtom);

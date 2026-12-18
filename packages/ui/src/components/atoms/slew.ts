import { atom, useAtom, useSetAtom } from 'jotai';

export const slewVisibleAtom = atom(false);
export const useSlewVisible = () => useAtom(slewVisibleAtom);
export const useSetSlewVisible = () => useSetAtom(slewVisibleAtom);

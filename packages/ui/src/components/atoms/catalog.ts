import { atom, useAtom, useSetAtom } from 'jotai';

export const catalogVisibleAtom = atom(false);
export const useCatalogVisible = () => useAtom(catalogVisibleAtom);
export const useSetCatalogVisible = () => useSetAtom(catalogVisibleAtom);

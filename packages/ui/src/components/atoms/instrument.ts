import { atom, useAtom, useSetAtom } from 'jotai';

export const importInstrumentAtom = atom(false);
export const useImportInstrument = () => useAtom(importInstrumentAtom);
export const useSetImportInstrument = () => useSetAtom(importInstrumentAtom);

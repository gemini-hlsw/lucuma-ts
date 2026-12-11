-- AlterTable: the default beam splitter of Altair is 850-5000 nm
ALTER TABLE "AltairInstrument" ALTER COLUMN "beamSplitter" SET DEFAULT 'BS_850_5000';

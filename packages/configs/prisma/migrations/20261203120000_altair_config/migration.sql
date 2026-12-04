-- CreateEnum
CREATE TYPE "AltairMode" AS ENUM ('NGS', 'LGS', 'LGS_P1');

-- CreateEnum
CREATE TYPE "FieldLens" AS ENUM ('IN', 'OUT');

-- CreateEnum
CREATE TYPE "AltairNdFilter" AS ENUM ('IN', 'OUT');

-- CreateEnum
CREATE TYPE "AltairBeamSplitter" AS ENUM ('BS_589', 'BS_850_2500', 'BS_850_5000');

-- AlterEnum
ALTER TYPE "TargetType" ADD VALUE 'AOWFS';

-- AlterTable
ALTER TABLE "Configuration" ADD COLUMN     "selectedAoTarget" INTEGER,
ADD COLUMN     "aoGuidingType" "GuidingType" NOT NULL DEFAULT 'NORMAL';

-- AlterTable: replace the placeholder Altair parameters with the ones of the TCS Altair configuration
ALTER TABLE "AltairInstrument" DROP COLUMN "beamsplitter",
DROP COLUMN "startMagnitude",
DROP COLUMN "forceMode",
DROP COLUMN "ndFilter",
DROP COLUMN "fieldLens",
DROP COLUMN "lgs",
ADD COLUMN     "mode" "AltairMode",
ADD COLUMN     "fieldLens" "FieldLens",
ADD COLUMN     "ndFilter" "AltairNdFilter" NOT NULL DEFAULT 'OUT',
ADD COLUMN     "guideStarMagnitude" DOUBLE PRECISION NOT NULL DEFAULT 10.0,
ADD COLUMN     "beamSplitter" "AltairBeamSplitter" NOT NULL DEFAULT 'BS_850_2500',
ADD COLUMN     "force" BOOLEAN NOT NULL DEFAULT false;

-- Drop the defaults that only fill the existing rows
ALTER TABLE "AltairInstrument" ALTER COLUMN "guideStarMagnitude" DROP DEFAULT,
ALTER COLUMN "force" DROP DEFAULT;

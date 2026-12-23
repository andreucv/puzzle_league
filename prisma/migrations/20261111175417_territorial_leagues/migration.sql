/*
  Warnings:

  - You are about to drop the column `leagueId` on the `competition` table. All the data in the column will be lost.
  - You are about to drop the `league_points` table. If the table is not empty, all the data it contains will be lost.
  - A unique constraint covering the columns `[territoryCode]` on the table `league` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `scoringMethod` to the `league` table without a default value. This is not possible if the table is not empty.
  - Added the required column `territoryCode` to the `league` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "ScoringMethod" AS ENUM ('SINGULARMENTS_TIME_GAP');

-- CreateEnum
CREATE TYPE "LeagueStatus" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "LeagueCompetitionStatus" AS ENUM ('INCLUDED', 'OPTED_OUT', 'EXCLUDED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'LEAGUE_COMPETITION_INCLUDED';
ALTER TYPE "NotificationType" ADD VALUE 'LEAGUE_COMPETITION_EXCLUDED';

-- DropForeignKey
ALTER TABLE "competition" DROP CONSTRAINT "competition_leagueId_fkey";

-- DropForeignKey
ALTER TABLE "league_points" DROP CONSTRAINT "league_points_leagueId_fkey";

-- DropForeignKey
ALTER TABLE "league_points" DROP CONSTRAINT "league_points_userId_fkey";

-- DropIndex
DROP INDEX "competition_leagueId_idx";

-- AlterTable
ALTER TABLE "competition" DROP COLUMN "leagueId";

-- AlterTable
ALTER TABLE "league" ADD COLUMN     "image_cld_id" TEXT,
ADD COLUMN     "scoringMethod" "ScoringMethod" NOT NULL,
ADD COLUMN     "status" "LeagueStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "territoryCode" TEXT NOT NULL;

-- DropTable
DROP TABLE "league_points";

-- CreateTable
CREATE TABLE "league_competition" (
    "id" TEXT NOT NULL,
    "leagueId" TEXT NOT NULL,
    "competitionId" INTEGER NOT NULL,
    "season" INTEGER NOT NULL,
    "status" "LeagueCompetitionStatus" NOT NULL DEFAULT 'INCLUDED',
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "league_competition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "league_season" (
    "id" TEXT NOT NULL,
    "leagueId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "scoringMethod" "ScoringMethod" NOT NULL,
    "calculatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "league_season_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "league_entry_points" (
    "id" TEXT NOT NULL,
    "leagueId" TEXT NOT NULL,
    "season" INTEGER NOT NULL,
    "entryId" TEXT NOT NULL,
    "userId" TEXT,
    "externalParticipantId" TEXT,
    "attendancePoints" INTEGER NOT NULL DEFAULT 0,
    "timePoints" INTEGER NOT NULL DEFAULT 0,
    "counted" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "league_entry_points_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "league_standing" (
    "id" TEXT NOT NULL,
    "leagueId" TEXT NOT NULL,
    "season" INTEGER NOT NULL,
    "userId" TEXT,
    "externalParticipantId" TEXT,
    "position" INTEGER NOT NULL,
    "totalPoints" INTEGER NOT NULL DEFAULT 0,
    "attendancePoints" INTEGER NOT NULL DEFAULT 0,
    "timePoints" INTEGER NOT NULL DEFAULT 0,
    "competitionsCount" INTEGER NOT NULL DEFAULT 0,
    "wins" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "league_standing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "league_participant_opt_out" (
    "leagueId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "league_participant_opt_out_pkey" PRIMARY KEY ("leagueId","userId")
);

-- CreateIndex
CREATE INDEX "league_competition_competitionId_idx" ON "league_competition"("competitionId");

-- CreateIndex
CREATE INDEX "league_competition_leagueId_season_status_idx" ON "league_competition"("leagueId", "season", "status");

-- CreateIndex
CREATE UNIQUE INDEX "league_competition_leagueId_competitionId_key" ON "league_competition"("leagueId", "competitionId");

-- CreateIndex
CREATE UNIQUE INDEX "league_season_leagueId_year_key" ON "league_season"("leagueId", "year");

-- CreateIndex
CREATE INDEX "league_entry_points_leagueId_season_userId_idx" ON "league_entry_points"("leagueId", "season", "userId");

-- CreateIndex
CREATE INDEX "league_entry_points_leagueId_season_externalParticipantId_idx" ON "league_entry_points"("leagueId", "season", "externalParticipantId");

-- CreateIndex
CREATE UNIQUE INDEX "league_entry_points_leagueId_entryId_userId_key" ON "league_entry_points"("leagueId", "entryId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "league_entry_points_leagueId_entryId_externalParticipantId_key" ON "league_entry_points"("leagueId", "entryId", "externalParticipantId");

-- CreateIndex
CREATE INDEX "league_standing_leagueId_season_position_idx" ON "league_standing"("leagueId", "season", "position");

-- CreateIndex
CREATE UNIQUE INDEX "league_standing_leagueId_season_userId_key" ON "league_standing"("leagueId", "season", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "league_standing_leagueId_season_externalParticipantId_key" ON "league_standing"("leagueId", "season", "externalParticipantId");

-- CreateIndex
CREATE UNIQUE INDEX "league_territoryCode_key" ON "league"("territoryCode");

-- AddForeignKey
ALTER TABLE "league_competition" ADD CONSTRAINT "league_competition_leagueId_fkey" FOREIGN KEY ("leagueId") REFERENCES "league"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "league_competition" ADD CONSTRAINT "league_competition_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "competition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "league_season" ADD CONSTRAINT "league_season_leagueId_fkey" FOREIGN KEY ("leagueId") REFERENCES "league"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "league_entry_points" ADD CONSTRAINT "league_entry_points_leagueId_fkey" FOREIGN KEY ("leagueId") REFERENCES "league"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "league_entry_points" ADD CONSTRAINT "league_entry_points_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "entry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "league_entry_points" ADD CONSTRAINT "league_entry_points_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "league_entry_points" ADD CONSTRAINT "league_entry_points_externalParticipantId_fkey" FOREIGN KEY ("externalParticipantId") REFERENCES "external_participant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "league_standing" ADD CONSTRAINT "league_standing_leagueId_fkey" FOREIGN KEY ("leagueId") REFERENCES "league"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "league_standing" ADD CONSTRAINT "league_standing_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "league_standing" ADD CONSTRAINT "league_standing_externalParticipantId_fkey" FOREIGN KEY ("externalParticipantId") REFERENCES "external_participant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "league_participant_opt_out" ADD CONSTRAINT "league_participant_opt_out_leagueId_fkey" FOREIGN KEY ("leagueId") REFERENCES "league"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "league_participant_opt_out" ADD CONSTRAINT "league_participant_opt_out_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterEnum
ALTER TYPE "PrayerRequestStatus" ADD VALUE 'CHECKED';

-- AlterTable
ALTER TABLE "prayer_requests" ADD COLUMN     "claimed_at" TIMESTAMP(3),
ADD COLUMN     "claimed_by" TEXT;

-- AlterTable
ALTER TABLE "small_groups" ADD COLUMN     "is_exclusive" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "testimonies" ADD COLUMN     "archived_at" TIMESTAMP(3),
ADD COLUMN     "read_at" TIMESTAMP(3),
ALTER COLUMN "status" SET DEFAULT 'APPROVED';

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "device_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "ref_id" TEXT,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notifications_device_id_created_at_idx" ON "notifications"("device_id", "created_at");

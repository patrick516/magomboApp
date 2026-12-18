/*
  Warnings:

  - You are about to drop the column `facebook_live_video_id` on the `live_sessions` table. All the data in the column will be lost.
  - You are about to drop the column `rtmp_ingest_url` on the `live_sessions` table. All the data in the column will be lost.
  - You are about to drop the column `stream_url` on the `live_sessions` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "live_sessions" DROP COLUMN "facebook_live_video_id",
DROP COLUMN "rtmp_ingest_url",
DROP COLUMN "stream_url",
ADD COLUMN     "facebook_video_url" TEXT;

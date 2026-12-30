-- AlterTable
ALTER TABLE "admins" ADD COLUMN     "invited_by" TEXT,
ADD COLUMN     "must_change_password" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "role" TEXT NOT NULL DEFAULT 'ADMIN';

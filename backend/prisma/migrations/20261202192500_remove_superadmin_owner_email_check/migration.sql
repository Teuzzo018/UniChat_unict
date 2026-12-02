-- Remove hardcoded owner email check constraint while preserving single SUPERADMIN uniqueness.
ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "User_superadmin_owner_email_check";

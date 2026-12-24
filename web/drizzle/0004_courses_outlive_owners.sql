ALTER TABLE "course" DROP CONSTRAINT "course_owner_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "course" ALTER COLUMN "owner_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "course" ADD CONSTRAINT "course_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
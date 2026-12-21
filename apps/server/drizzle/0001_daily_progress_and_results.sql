CREATE TABLE "daily_progress" (
	"user_id" uuid NOT NULL,
	"puzzle_date" date NOT NULL,
	"attempts_used" smallint DEFAULT 0 NOT NULL,
	"won_at_attempt" smallint,
	"first_started_at" timestamp with time zone,
	"won_at" timestamp with time zone,
	"win_ms" integer,
	"power_up_used" boolean DEFAULT false NOT NULL,
	CONSTRAINT "daily_progress_user_id_puzzle_date_pk" PRIMARY KEY("user_id","puzzle_date")
);
--> statement-breakpoint
CREATE TABLE "game_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_type" text NOT NULL,
	"mode" text NOT NULL,
	"counted" boolean NOT NULL,
	"puzzle_date" date,
	"seat0_user_id" uuid,
	"seat1_user_id" uuid,
	"winner_seat" smallint,
	"forfeited_by" smallint,
	"settings" jsonb NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "daily_progress" ADD CONSTRAINT "daily_progress_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_results" ADD CONSTRAINT "game_results_seat0_user_id_users_id_fk" FOREIGN KEY ("seat0_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_results" ADD CONSTRAINT "game_results_seat1_user_id_users_id_fk" FOREIGN KEY ("seat1_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "daily_progress_leaderboard_idx" ON "daily_progress" USING btree ("puzzle_date","win_ms");--> statement-breakpoint
CREATE INDEX "game_results_seat0_idx" ON "game_results" USING btree ("seat0_user_id");--> statement-breakpoint
CREATE INDEX "game_results_seat1_idx" ON "game_results" USING btree ("seat1_user_id");
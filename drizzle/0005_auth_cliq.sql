CREATE TABLE `airtable_pull` (
	`id` text PRIMARY KEY NOT NULL,
	`value` text
);
--> statement-breakpoint
CREATE TABLE `auth_sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created` integer NOT NULL,
	`expires` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `auth_sessions_user` ON `auth_sessions` (`user_id`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`name` text,
	`picture` text,
	`role` text DEFAULT 'owner' NOT NULL,
	`created` integer NOT NULL,
	`last_login` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);--> statement-breakpoint
ALTER TABLE `gifts` ADD `ref_key` text;--> statement-breakpoint
ALTER TABLE `gifts` ADD `receipt_name` text;--> statement-breakpoint
ALTER TABLE `gifts` ADD `receipt_fils` integer;--> statement-breakpoint
ALTER TABLE `gifts` ADD `receipt_date` text;--> statement-breakpoint
ALTER TABLE `gifts` ADD `auto` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `gifts_ref_key_unique` ON `gifts` (`ref_key`);--> statement-breakpoint
ALTER TABLE `settings` ADD `owner_user` text;
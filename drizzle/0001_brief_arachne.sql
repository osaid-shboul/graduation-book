CREATE TABLE `airtable_sync` (
	`id` text PRIMARY KEY NOT NULL,
	`stamp` text,
	`lease` text,
	`expires` integer DEFAULT 0 NOT NULL,
	`synced_at` integer
);

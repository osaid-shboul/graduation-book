CREATE TABLE `gifts` (
	`page` text PRIMARY KEY NOT NULL,
	`recipient` text NOT NULL,
	`reference` text NOT NULL,
	`receipt` text NOT NULL,
	`status` text NOT NULL,
	`fils` integer,
	`confirmed` text,
	FOREIGN KEY (`page`) REFERENCES `pages`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `gifts_confirmed_unique` ON `gifts` (`confirmed`);--> statement-breakpoint
CREATE TABLE `pages` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`name` text NOT NULL,
	`content` text NOT NULL,
	`published` integer NOT NULL,
	`hidden` integer NOT NULL,
	`revision` integer NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`content` text NOT NULL,
	`revision` integer NOT NULL
);

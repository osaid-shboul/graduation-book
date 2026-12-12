ALTER TABLE `pages` ADD `book_key` text DEFAULT 'book' NOT NULL;--> statement-breakpoint
ALTER TABLE `pages` ADD `deleted` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `pages_book_created` ON `pages` (`book_key`,`created`);--> statement-breakpoint
ALTER TABLE `settings` ADD `slug` text DEFAULT 'book' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `settings_slug_unique` ON `settings` (`slug`);
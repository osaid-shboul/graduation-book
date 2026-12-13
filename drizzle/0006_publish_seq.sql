ALTER TABLE `pages` ADD `publish_seq` integer;--> statement-breakpoint
ALTER TABLE `pages` ADD `published_at` integer;--> statement-breakpoint
WITH ranked AS (
	SELECT `id`, ROW_NUMBER() OVER (PARTITION BY `book_key` ORDER BY `created`, `id`) AS `seq`
	FROM `pages`
	WHERE `published` = 1
)
UPDATE `pages`
SET `publish_seq` = (SELECT `seq` FROM `ranked` WHERE `ranked`.`id` = `pages`.`id`),
	`published_at` = COALESCE(`published_at`, `created`)
WHERE `published` = 1 AND `publish_seq` IS NULL;--> statement-breakpoint
CREATE INDEX `pages_book_order` ON `pages` (`book_key`, `publish_seq`, `id`);--> statement-breakpoint
CREATE UNIQUE INDEX `pages_book_publish_seq` ON `pages` (`book_key`, `publish_seq`) WHERE `publish_seq` IS NOT NULL;

CREATE TABLE `installs` (
	`visitor_hash` text PRIMARY KEY NOT NULL,
	`platform` text NOT NULL,
	`first_opened_at` integer NOT NULL,
	`last_opened_at` integer NOT NULL
);

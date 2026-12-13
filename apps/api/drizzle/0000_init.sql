CREATE TABLE `passport_versions` (
	`passport_id` text NOT NULL,
	`version` integer NOT NULL,
	`data` text NOT NULL,
	`registry_checksum` text NOT NULL,
	`change_note` text,
	`created_at` text NOT NULL,
	PRIMARY KEY(`passport_id`, `version`),
	FOREIGN KEY (`passport_id`) REFERENCES `passports`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `passports` (
	`id` text PRIMARY KEY NOT NULL,
	`producer_id` text NOT NULL,
	`product_name` text NOT NULL,
	`category` text NOT NULL,
	`batch_code` text NOT NULL,
	`tar_id` text NOT NULL,
	`chain_id` integer NOT NULL,
	`contract_address` text NOT NULL,
	`current_version` integer NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`producer_id`) REFERENCES `producers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `passports_tar_id_unique` ON `passports` (`tar_id`);--> statement-breakpoint
CREATE TABLE `producers` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`village` text NOT NULL,
	`municipality` text NOT NULL,
	`product_types` text NOT NULL,
	`instagram` text
);
--> statement-breakpoint
CREATE TABLE `tar_profiles` (
	`chain_id` integer PRIMARY KEY NOT NULL,
	`root_tar_id` text NOT NULL,
	`profile_tar_id` text NOT NULL,
	`created_at` text NOT NULL
);

ALTER TABLE `key_value_pairs` ADD `type` text DEFAULT 'string' NOT NULL;--> statement-breakpoint
ALTER TABLE `key_value_pairs` ADD `secret` integer DEFAULT false NOT NULL;
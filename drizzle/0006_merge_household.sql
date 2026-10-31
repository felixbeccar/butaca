-- Merge Felix's and Ceci's accounts into one household account ("home").
INSERT OR IGNORE INTO `users` (`id`, `name`, `email`)
VALUES ('home', 'Felix & Ceci', (SELECT group_concat(`email`, ',') FROM `users` WHERE `id` IN ('felix', 'ceci') AND `email` IS NOT NULL));
--> statement-breakpoint
-- One entry per title. Status: whatever was set most recently. Rating: the
-- average of our ratings, rounded up. Notes: both, joined.
INSERT OR REPLACE INTO `entries` (`user_id`, `title_id`, `status`, `rating`, `note`, `recommended_by`, `source`, `added_at`, `watched_at`, `updated_at`)
SELECT
  'home',
  e.`title_id`,
  (SELECT e2.`status` FROM `entries` e2 WHERE e2.`title_id` = e.`title_id` AND e2.`user_id` IN ('felix', 'ceci') ORDER BY e2.`updated_at` DESC LIMIT 1),
  CASE WHEN count(e.`rating`) = 0 THEN NULL ELSE CAST(avg(e.`rating`) + 0.5 AS INTEGER) END,
  group_concat(e.`note`, ' / '),
  max(e.`recommended_by`),
  min(e.`source`),
  min(e.`added_at`),
  max(e.`watched_at`),
  max(e.`updated_at`)
FROM `entries` e
WHERE e.`user_id` IN ('felix', 'ceci')
GROUP BY e.`title_id`;
--> statement-breakpoint
UPDATE `inbound_emails` SET `user_id` = 'home' WHERE `user_id` IN ('felix', 'ceci');
--> statement-breakpoint
UPDATE `tv_pairings` SET `user_id` = 'home' WHERE `user_id` IN ('felix', 'ceci');
--> statement-breakpoint
UPDATE `pending_titles` SET `user_ids` = '["home"]';
--> statement-breakpoint
UPDATE `settings` SET `key` = 'recs:home' WHERE `key` = 'recs:both' AND NOT EXISTS (SELECT 1 FROM `settings` WHERE `key` = 'recs:home');
--> statement-breakpoint
DELETE FROM `settings` WHERE `key` IN ('recs:felix', 'recs:ceci', 'recs:both');
--> statement-breakpoint
DELETE FROM `entries` WHERE `user_id` IN ('felix', 'ceci');
--> statement-breakpoint
DELETE FROM `users` WHERE `id` IN ('felix', 'ceci');

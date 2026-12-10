CREATE TABLE `game_stats` (
	`event_id` text PRIMARY KEY NOT NULL,
	`season` integer NOT NULL,
	`week` integer NOT NULL,
	`status` text NOT NULL CHECK (`status` IN ('pending', 'complete')),
	`payload` text,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	CHECK ((`status` = 'pending' AND `payload` IS NULL) OR (`status` = 'complete' AND `payload` IS NOT NULL))
);
CREATE INDEX `game_stats_season_week_idx` ON `game_stats` (`season`, `week`);
CREATE INDEX `game_stats_status_idx` ON `game_stats` (`status`);

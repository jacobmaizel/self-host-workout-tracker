ALTER TABLE `sets` ADD COLUMN `warmup` integer DEFAULT 0 NOT NULL CONSTRAINT `valid_warmup` CHECK (`warmup` IN (0, 1));

ALTER TABLE bookings
    ADD COLUMN purpose VARCHAR(500) NOT NULL DEFAULT '';

ALTER TABLE equipment
    ADD COLUMN photo_url VARCHAR(500) NULL,
    ADD COLUMN specifications TEXT NULL,
    ADD COLUMN safety_rules TEXT NULL,
    ADD COLUMN location VARCHAR(120) NULL;

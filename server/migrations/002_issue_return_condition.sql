ALTER TABLE issues
    ADD COLUMN return_condition VARCHAR(20) NOT NULL DEFAULT 'ok';

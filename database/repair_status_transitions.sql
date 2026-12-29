CREATE TABLE IF NOT EXISTS REPAIR_STATUS_TRANSITION(
    from_status repair_status NOT NULL,
    to_status repair_status NOT NULL,
    PRIMARY KEY (from_status, to_status),
    CHECK (from_status <> to_status)
);

INSERT INTO REPAIR_STATUS_TRANSITION(from_status, to_status) VALUES
    ('WAITING', 'IN_REPAIR'),
    ('WAITING', 'REJECTED'),
    ('IN_REPAIR', 'FINISHED')
ON CONFLICT (from_status, to_status) DO NOTHING;

CREATE OR REPLACE FUNCTION enforce_repair_status_transition() RETURNS trigger AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.rep_status <> 'WAITING' THEN
            RAISE EXCEPTION 'A repair must start in WAITING status'
                USING ERRCODE = '23514';
        END IF;
    ELSIF NEW.rep_status IS DISTINCT FROM OLD.rep_status
        AND NOT EXISTS (
            SELECT 1
            FROM REPAIR_STATUS_TRANSITION
            WHERE from_status = OLD.rep_status
              AND to_status = NEW.rep_status
        ) THEN
        RAISE EXCEPTION 'Invalid repair status transition: % -> %',
            OLD.rep_status, NEW.rep_status
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS repair_status_transition_guard ON REPAIR;
CREATE TRIGGER repair_status_transition_guard
    BEFORE INSERT OR UPDATE OF rep_status ON REPAIR
    FOR EACH ROW
    EXECUTE FUNCTION enforce_repair_status_transition();

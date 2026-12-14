CREATE TABLE users (
    id uuid PRIMARY KEY,
    display_name varchar(40) NOT NULL
        CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 40),
    is_guest boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE trips (
    id uuid PRIMARY KEY,
    name varchar(80) NOT NULL
        CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
    start_date date NOT NULL,
    end_date date NOT NULL,
    time_zone text NOT NULL,
    owner_member_id uuid NOT NULL,
    version integer NOT NULL DEFAULT 1 CHECK (version > 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    archived_at timestamptz,
    CONSTRAINT trips_date_range_check CHECK (start_date <= end_date)
);

CREATE TABLE trip_members (
    id uuid PRIMARY KEY,
    trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE RESTRICT,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    status text NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'inactive')),
    joined_at timestamptz NOT NULL DEFAULT now(),
    left_at timestamptz,
    version integer NOT NULL DEFAULT 1 CHECK (version > 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT trip_members_trip_id_id_unique UNIQUE (trip_id, id),
    CONSTRAINT trip_members_trip_user_unique UNIQUE (trip_id, user_id),
    CONSTRAINT trip_members_status_dates_check CHECK (
        (status = 'active' AND left_at IS NULL)
        OR (status = 'inactive' AND left_at IS NOT NULL)
    )
);

ALTER TABLE trips
    ADD CONSTRAINT trips_owner_member_fk
    FOREIGN KEY (id, owner_member_id)
    REFERENCES trip_members (trip_id, id)
    DEFERRABLE INITIALLY DEFERRED;

CREATE INDEX trip_members_user_status_idx
    ON trip_members (user_id, status, trip_id);

CREATE FUNCTION check_trip_owner_is_active()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    target_trip_id uuid;
    target_owner_member_id uuid;
    owner_status text;
BEGIN
    IF TG_TABLE_NAME = 'trips' THEN
        IF TG_OP = 'DELETE' THEN
            target_trip_id := OLD.id;
        ELSE
            target_trip_id := NEW.id;
        END IF;
    ELSIF TG_OP = 'DELETE' THEN
        target_trip_id := OLD.trip_id;
    ELSE
        target_trip_id := NEW.trip_id;
    END IF;

    SELECT t.owner_member_id
    INTO target_owner_member_id
    FROM trips AS t
    WHERE t.id = target_trip_id;

    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    SELECT tm.status
    INTO owner_status
    FROM trip_members AS tm
    WHERE tm.trip_id = target_trip_id
      AND tm.id = target_owner_member_id;

    IF owner_status IS DISTINCT FROM 'active' THEN
        RAISE EXCEPTION
            'Trip % must have an active owner membership',
            target_trip_id
            USING ERRCODE = '23514',
                  CONSTRAINT = 'trips_owner_must_be_active';
    END IF;

    RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER trips_owner_active_check
AFTER INSERT OR UPDATE OR DELETE ON trips
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION check_trip_owner_is_active();

CREATE CONSTRAINT TRIGGER trip_members_owner_active_check
AFTER INSERT OR UPDATE OR DELETE ON trip_members
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION check_trip_owner_is_active();

CREATE TABLE trip_invites (
    id uuid PRIMARY KEY,
    trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE RESTRICT,
    created_by_member_id uuid NOT NULL,
    code_hash bytea NOT NULL UNIQUE CHECK (octet_length(code_hash) = 32),
    max_uses smallint NOT NULL DEFAULT 1 CHECK (max_uses = 1),
    used_at timestamptz,
    used_by_user_id uuid REFERENCES users(id) ON DELETE RESTRICT,
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT trip_invites_trip_member_fk
        FOREIGN KEY (trip_id, created_by_member_id)
        REFERENCES trip_members (trip_id, id) ON DELETE RESTRICT,
    CONSTRAINT trip_invites_use_state_check CHECK (
        (used_at IS NULL AND used_by_user_id IS NULL)
        OR (used_at IS NOT NULL AND used_by_user_id IS NOT NULL)
    ),
    CONSTRAINT trip_invites_expiration_check CHECK (expires_at > created_at)
);

CREATE INDEX trip_invites_trip_expiration_idx
    ON trip_invites (trip_id, expires_at)
    WHERE revoked_at IS NULL AND used_at IS NULL;

CREATE TABLE itinerary_stops (
    id uuid PRIMARY KEY,
    trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE RESTRICT,
    created_by_member_id uuid NOT NULL,
    day_number integer NOT NULL CHECK (day_number > 0),
    position integer NOT NULL CHECK (position >= 0),
    name varchar(120) NOT NULL
        CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
    note varchar(2000) NOT NULL DEFAULT ''
        CHECK (char_length(note) <= 2000),
    scheduled_at timestamptz,
    latitude numeric(9, 6),
    longitude numeric(9, 6),
    status text NOT NULL DEFAULT 'planned'
        CHECK (status IN ('planned', 'in_progress', 'completed', 'skipped')),
    version integer NOT NULL DEFAULT 1 CHECK (version > 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    deleted_at timestamptz,
    CONSTRAINT itinerary_stops_trip_id_id_unique UNIQUE (trip_id, id),
    CONSTRAINT itinerary_stops_creator_fk
        FOREIGN KEY (trip_id, created_by_member_id)
        REFERENCES trip_members (trip_id, id) ON DELETE RESTRICT,
    CONSTRAINT itinerary_stops_location_check CHECK (
        (latitude IS NULL AND longitude IS NULL)
        OR (
            latitude IS NOT NULL
            AND longitude IS NOT NULL
            AND latitude BETWEEN -90 AND 90
            AND longitude BETWEEN -180 AND 180
        )
    )
);

CREATE UNIQUE INDEX itinerary_stops_active_position_unique
    ON itinerary_stops (trip_id, day_number, position)
    WHERE deleted_at IS NULL;

CREATE INDEX itinerary_stops_trip_day_idx
    ON itinerary_stops (trip_id, day_number, position)
    WHERE deleted_at IS NULL;

CREATE TABLE expenses (
    id uuid PRIMARY KEY,
    trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE RESTRICT,
    stop_id uuid,
    created_by_member_id uuid NOT NULL,
    payer_member_id uuid NOT NULL,
    title varchar(120) NOT NULL
        CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
    amount_vnd bigint NOT NULL CHECK (amount_vnd > 0),
    occurred_at timestamptz NOT NULL,
    version integer NOT NULL DEFAULT 1 CHECK (version > 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    deleted_at timestamptz,
    CONSTRAINT expenses_trip_id_id_unique UNIQUE (trip_id, id),
    CONSTRAINT expenses_creator_fk
        FOREIGN KEY (trip_id, created_by_member_id)
        REFERENCES trip_members (trip_id, id) ON DELETE RESTRICT,
    CONSTRAINT expenses_payer_fk
        FOREIGN KEY (trip_id, payer_member_id)
        REFERENCES trip_members (trip_id, id) ON DELETE RESTRICT,
    CONSTRAINT expenses_stop_fk
        FOREIGN KEY (trip_id, stop_id)
        REFERENCES itinerary_stops (trip_id, id) ON DELETE RESTRICT
);

CREATE INDEX expenses_trip_occurred_idx
    ON expenses (trip_id, occurred_at DESC, id)
    WHERE deleted_at IS NULL;

CREATE INDEX expenses_creator_idx
    ON expenses (trip_id, created_by_member_id)
    WHERE deleted_at IS NULL;

CREATE TABLE expense_allocations (
    trip_id uuid NOT NULL,
    expense_id uuid NOT NULL,
    member_id uuid NOT NULL,
    amount_vnd bigint NOT NULL CHECK (amount_vnd >= 0),
    PRIMARY KEY (expense_id, member_id),
    CONSTRAINT expense_allocations_expense_fk
        FOREIGN KEY (trip_id, expense_id)
        REFERENCES expenses (trip_id, id) ON DELETE RESTRICT,
    CONSTRAINT expense_allocations_member_fk
        FOREIGN KEY (trip_id, member_id)
        REFERENCES trip_members (trip_id, id) ON DELETE RESTRICT
);

CREATE INDEX expense_allocations_trip_member_idx
    ON expense_allocations (trip_id, member_id);

CREATE FUNCTION prevent_expense_allocation_reassignment()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.trip_id <> OLD.trip_id
       OR NEW.expense_id <> OLD.expense_id
       OR NEW.member_id <> OLD.member_id THEN
        RAISE EXCEPTION
            'Expense allocation identity cannot be changed'
            USING ERRCODE = '23514',
                  CONSTRAINT = 'expense_allocation_identity_immutable';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER expense_allocation_identity_immutable
BEFORE UPDATE ON expense_allocations
FOR EACH ROW
EXECUTE FUNCTION prevent_expense_allocation_reassignment();

CREATE FUNCTION check_expense_allocation_total()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    target_expense_id uuid;
    expected_amount bigint;
    allocated_amount numeric;
BEGIN
    IF TG_TABLE_NAME = 'expenses' THEN
        IF TG_OP = 'DELETE' THEN
            target_expense_id := OLD.id;
        ELSE
            target_expense_id := NEW.id;
        END IF;
    ELSIF TG_OP = 'DELETE' THEN
        target_expense_id := OLD.expense_id;
    ELSE
        target_expense_id := NEW.expense_id;
    END IF;

    SELECT amount_vnd
    INTO expected_amount
    FROM expenses
    WHERE id = target_expense_id;

    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    SELECT COALESCE(sum(amount_vnd), 0)
    INTO allocated_amount
    FROM expense_allocations
    WHERE expense_id = target_expense_id;

    IF allocated_amount <> expected_amount THEN
        RAISE EXCEPTION
            'Expense % allocations (%) must equal expense amount (%)',
            target_expense_id,
            allocated_amount,
            expected_amount
            USING ERRCODE = '23514',
                  CONSTRAINT = 'expense_allocations_total_matches_expense';
    END IF;

    RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER expense_allocation_total_on_expense
AFTER INSERT OR UPDATE OR DELETE ON expenses
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION check_expense_allocation_total();

CREATE CONSTRAINT TRIGGER expense_allocation_total_on_allocation
AFTER INSERT OR UPDATE OR DELETE ON expense_allocations
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION check_expense_allocation_total();

CREATE TABLE sync_changes (
    cursor_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE RESTRICT,
    entity_type text NOT NULL
        CHECK (entity_type IN ('trip', 'tripMember', 'itineraryStop', 'expense')),
    entity_id uuid NOT NULL,
    operation text NOT NULL CHECK (operation IN ('upsert', 'delete')),
    version integer NOT NULL CHECK (version > 0),
    changed_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT sync_changes_entity_version_unique
        UNIQUE (entity_type, entity_id, version)
);

CREATE INDEX sync_changes_trip_cursor_idx
    ON sync_changes (trip_id, cursor_id);

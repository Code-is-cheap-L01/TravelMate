-- Migration 002: Backend infrastructure tables for migrations, auth sessions,
-- idempotency keys, offline sync mutation results, and realtime tickets.

CREATE TABLE IF NOT EXISTS schema_migrations (
    version text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE auth_token_families (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    device_id uuid NOT NULL,
    revoked_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX auth_token_families_user_idx
    ON auth_token_families (user_id);

CREATE TABLE auth_sessions (
    id uuid PRIMARY KEY,
    family_id uuid NOT NULL REFERENCES auth_token_families(id) ON DELETE RESTRICT,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    access_token_hash bytea NOT NULL UNIQUE CHECK (octet_length(access_token_hash) = 32),
    refresh_token_hash bytea NOT NULL UNIQUE CHECK (octet_length(refresh_token_hash) = 32),
    access_expires_at timestamptz NOT NULL,
    refresh_expires_at timestamptz NOT NULL,
    rotated_at timestamptz,
    revoked_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX auth_sessions_family_idx
    ON auth_sessions (family_id);

CREATE INDEX auth_sessions_user_idx
    ON auth_sessions (user_id);

CREATE TABLE idempotency_records (
    scope_key text NOT NULL,
    idempotency_key text NOT NULL,
    method text NOT NULL,
    path text NOT NULL,
    request_hash bytea NOT NULL CHECK (octet_length(request_hash) = 32),
    status_code integer NOT NULL,
    response_body_encrypted text,
    response_body_json jsonb,
    response_etag text,
    expires_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (scope_key, idempotency_key)
);

CREATE INDEX idempotency_records_expires_idx
    ON idempotency_records (expires_at)
    WHERE expires_at IS NOT NULL;

CREATE TABLE sync_mutation_results (
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    client_mutation_id uuid NOT NULL,
    trip_id uuid REFERENCES trips(id) ON DELETE RESTRICT,
    entity_type text NOT NULL
        CHECK (entity_type IN ('trip', 'itineraryStop', 'expense')),
    entity_id uuid NOT NULL,
    operation text NOT NULL CHECK (operation IN ('create', 'update', 'delete')),
    status text NOT NULL CHECK (status IN ('applied', 'conflict', 'rejected')),
    result_json jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, client_mutation_id)
);

CREATE INDEX sync_mutation_results_trip_idx
    ON sync_mutation_results (trip_id);

CREATE TABLE realtime_tickets (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    ticket_hash bytea NOT NULL UNIQUE CHECK (octet_length(ticket_hash) = 32),
    expires_at timestamptz NOT NULL,
    used_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX realtime_tickets_expires_idx
    ON realtime_tickets (expires_at);

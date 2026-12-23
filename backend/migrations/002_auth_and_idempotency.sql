CREATE TABLE IF NOT EXISTS guest_sessions (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    family_id uuid NOT NULL,
    device_id text NOT NULL,
    access_token_hash bytea NOT NULL UNIQUE CHECK (octet_length(access_token_hash) = 32),
    refresh_token_hash bytea NOT NULL UNIQUE CHECK (octet_length(refresh_token_hash) = 32),
    access_expires_at timestamptz NOT NULL,
    refresh_expires_at timestamptz NOT NULL,
    rotated_at timestamptz,
    revoked_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS guest_sessions_user_idx
    ON guest_sessions (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS guest_sessions_family_idx
    ON guest_sessions (family_id);

CREATE TABLE IF NOT EXISTS idempotency_records (
    scope_key text PRIMARY KEY,
    request_hash bytea NOT NULL CHECK (octet_length(request_hash) = 32),
    status_code integer NOT NULL,
    response_body jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idempotency_records_created_idx
    ON idempotency_records (created_at DESC);

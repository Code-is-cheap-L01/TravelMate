CREATE TABLE account_credentials (
    user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    email varchar(254) NOT NULL UNIQUE CHECK (email = lower(btrim(email))),
    password_hash text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

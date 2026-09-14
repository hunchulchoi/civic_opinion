-- +migrate Up
CREATE TABLE verified_identities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  method TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'UNVERIFIED'
    CHECK (status IN ('UNVERIFIED', 'PENDING', 'VERIFIED', 'REVOKED')),
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_verified_identities_user_id ON verified_identities(user_id);

-- +migrate Down
DROP TABLE IF EXISTS verified_identities;

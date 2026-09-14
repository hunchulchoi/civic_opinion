-- +migrate Up
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  status TEXT NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('ACTIVE', 'SUSPENDED', 'WITHDRAWN')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  withdrawn_at TIMESTAMPTZ
);

CREATE TABLE identities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  provider TEXT NOT NULL CHECK (provider = 'KAKAO'),
  provider_subject TEXT NOT NULL,
  linked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  unlinked_at TIMESTAMPTZ,
  UNIQUE (provider, provider_subject)
);
CREATE INDEX idx_identities_user_id ON identities(user_id);

CREATE TABLE profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id),
  display_name TEXT,
  age_band TEXT CHECK (
    age_band IS NULL OR age_band IN
      ('10대', '20대', '30대', '40대', '50대', '60대', '70대', '80대 이상')
  ),
  age_source TEXT NOT NULL DEFAULT 'NONE'
    CHECK (age_source IN ('SELF_DECLARED', 'KAKAO', 'VERIFIED', 'NONE')),
  age_updated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- +migrate Down
DROP TABLE IF EXISTS profiles;
DROP TABLE IF EXISTS identities;
DROP TABLE IF EXISTS users;

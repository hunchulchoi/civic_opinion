-- +migrate Up
CREATE TABLE daily_manifests (
  id BIGSERIAL PRIMARY KEY,
  day DATE NOT NULL,
  version INT NOT NULL DEFAULT 1,
  payload JSONB NOT NULL,
  payload_hash TEXT NOT NULL,
  prev_hash TEXT,
  chain_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(day, version)
);

CREATE INDEX idx_daily_manifests_day ON daily_manifests(day);

-- +migrate Down
DROP TABLE IF EXISTS daily_manifests;

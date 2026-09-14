-- +migrate Up
CREATE TABLE votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES posts(id),
  user_id UUID NOT NULL REFERENCES users(id),
  choice TEXT NOT NULL CHECK (choice IN ('AGREE', 'DISAGREE')),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REVOKED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (post_id, user_id)
);
CREATE INDEX idx_votes_post_status_choice ON votes(post_id, status, choice);
CREATE INDEX idx_votes_user ON votes(user_id);

CREATE TABLE vote_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  vote_id UUID NOT NULL REFERENCES votes(id),
  post_id UUID NOT NULL REFERENCES posts(id),
  user_id UUID NOT NULL REFERENCES users(id),
  action TEXT NOT NULL CHECK (action IN ('CAST', 'CHANGE', 'REVOKE', 'RESTORE')),
  before_choice TEXT CHECK (before_choice IS NULL OR before_choice IN ('AGREE', 'DISAGREE')),
  after_choice TEXT CHECK (after_choice IS NULL OR after_choice IN ('AGREE', 'DISAGREE')),
  request_id TEXT UNIQUE,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  prev_event_hash TEXT,
  event_hash TEXT
);
CREATE INDEX idx_vote_events_post ON vote_events(post_id, id);
CREATE INDEX idx_vote_events_occurred ON vote_events(occurred_at);

-- +migrate Down
DROP TABLE IF EXISTS vote_events;
DROP TABLE IF EXISTS votes;

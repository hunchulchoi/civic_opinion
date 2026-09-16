-- +migrate Up
CREATE TABLE search_outbox (
  id BIGSERIAL PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('UPSERT', 'DELETE')),
  attempts INT NOT NULL DEFAULT 0,
  available_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_search_outbox_pending
  ON search_outbox(available_at, id)
  WHERE processed_at IS NULL;

-- 게시글 INSERT/UPDATE/DELETE와 같은 트랜잭션에서 outbox 이벤트를 기록한다.
-- 운영 SQL로 status를 바꾸는 경우도 이 트리거가 잡아낸다.
CREATE OR REPLACE FUNCTION posts_search_outbox() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    INSERT INTO search_outbox(entity_type, entity_id, action)
    VALUES ('post', OLD.id, 'DELETE');
    RETURN OLD;
  ELSIF TG_OP = 'INSERT' THEN
    IF NEW.status = 'PUBLISHED' THEN
      INSERT INTO search_outbox(entity_type, entity_id, action)
      VALUES ('post', NEW.id, 'UPSERT');
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.status = 'PUBLISHED' THEN
      INSERT INTO search_outbox(entity_type, entity_id, action)
      VALUES ('post', NEW.id, 'UPSERT');
    ELSIF OLD.status = 'PUBLISHED' THEN
      INSERT INTO search_outbox(entity_type, entity_id, action)
      VALUES ('post', NEW.id, 'DELETE');
    END IF;
    RETURN NEW;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_posts_search_outbox
  AFTER INSERT OR UPDATE OR DELETE ON posts
  FOR EACH ROW EXECUTE FUNCTION posts_search_outbox();

-- +migrate Down
DROP TRIGGER IF EXISTS trg_posts_search_outbox ON posts;
DROP FUNCTION IF EXISTS posts_search_outbox();
DROP TABLE IF EXISTS search_outbox;

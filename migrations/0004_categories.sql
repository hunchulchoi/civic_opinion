-- +migrate Up
CREATE TABLE categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  sort_order INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_categories_status_sort ON categories(status, sort_order);

INSERT INTO categories (slug, name, description, sort_order) VALUES
  ('election', '선거제도', '선거 제도와 정치 개혁에 대한 의견', 1),
  ('realestate', '부동산', '주거·부동산 정책에 대한 의견', 2),
  ('welfare', '복지', '복지 정책과 사회 안전망에 대한 의견', 3),
  ('local', '지역현안', '지역 현안과 생활 이슈에 대한 의견', 4)
ON CONFLICT (slug) DO NOTHING;

-- +migrate Down
DROP TABLE IF EXISTS categories;

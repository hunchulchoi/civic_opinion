# 카테고리 운영 절차 (v0.1)

1차 MVP는 관리자 화면이 없다(공고 제외 범위). 카테고리는 마이그레이션으로만 변경한다.

## 조회

`GET /api/categories` — `status='ACTIVE'`만 `sort_order` 오름차순으로 반환. 인증 불필요.

## 추가·수정·비활성화

1. `migrations/`에 새 SQL 파일 추가 (`NNNN_change_categories.sql`)
2. Up: `INSERT ... ON CONFLICT (slug) DO NOTHING` 또는 `UPDATE categories SET status='INACTIVE' WHERE slug=...`
3. Down: Up을 되돌리는 SQL 필수
4. `npm run migrate up` → 배포. 롤백은 `npm run migrate down`

## 규칙

- slug는 불변 식별자. 생성 후 변경 금지(외부 링크·필터 URL이 slug 기준)
- 게시글이 참조하는 카테고리는 삭제하지 말고 `INACTIVE`로 전환
- 비활성 카테고리는 목록·작성·스코어보드에서 제외, 기존 게시글 집계 정책은 정책표 D6/D8에 따라 유지
- 모든 변경은 PR + 마이그레이션 파일로 이력을 남긴다

# OpenSearch + nori 검색 설계

## 1. 목적과 범위

시민의견 게시글의 제목·본문을 한국어 형태소 단위로 검색하고, 카테고리 필터와 최신순 정렬을 지원한다. PostgreSQL은 계속 원본 데이터 저장소로 사용하며 OpenSearch는 재생성 가능한 검색 인덱스로만 사용한다.

1차 구현 범위:

- 제목·본문 통합 검색
- nori 형태소 분석과 복합명사 분해
- 공개 게시글(`PUBLISHED`)만 노출
- 카테고리 필터
- 관련도순·최신순
- `search_after` 기반 페이지네이션
- 게시글 생성·상태 변경의 비동기 인덱스 동기화
- 전체 게시글 재색인과 장애 복구

자동완성, 사용자 사전, 동의어 사전, 참여순 검색은 기본 검색 안정화 후 확장한다.

## 2. 구성 원칙

```text
게시글 생성·변경
  → PostgreSQL 트랜잭션
    ├─ posts 저장
    └─ search_outbox 이벤트 저장
          ↓
      인덱싱 워커
          ↓
  OpenSearch posts-v1

검색 요청
  → OpenSearch에서 게시글 ID 검색
  → PostgreSQL에서 공개 상태·최신 투표 수 조회
  → OpenSearch 순서대로 응답
```

- PostgreSQL이 제목·본문·공개 상태·투표 집계의 최종 진실이다.
- OpenSearch 문서만으로 사용자 응답을 완성하지 않는다.
- 검색된 ID는 PostgreSQL에서 다시 조회해 `PUBLISHED` 상태를 확인한다.
- OpenSearch 장애 시 일반 목록은 유지하되 검색 요청은 명시적인 검색 장애로 응답한다. 빈 검색 결과로 위장하지 않는다.
- OpenSearch의 `9200` 포트는 공개하지 않고 내부 Docker 네트워크에서만 접근한다.

## 3. OpenSearch 이미지와 nori

OpenSearch와 플러그인 버전은 정확히 일치시킨다.

```dockerfile
FROM opensearchproject/opensearch:2.18.0

RUN /usr/share/opensearch/bin/opensearch-plugin \
    install --batch analysis-nori
```

(운영 클러스터는 opensearch 2.18.0 + analysis-nori 2.18.0으로 확인됨)

개발 환경은 single-node로 시작할 수 있지만 운영 환경에서는 JVM heap, 디스크 watermark, snapshot 저장소와 보안 플러그인 설정을 별도로 확정한다.

필수 환경변수:

```env
OPENSEARCH_URL=http://opensearch:9200        # OPENSEARCH_NODE도 허용
OPENSEARCH_USERNAME=
OPENSEARCH_PASSWORD=
OPENSEARCH_INDEX=posts                     # 인덱스 접두사
OPENSEARCH_INDEX_POSTS=                    # 지정 시 읽기 alias 직접 지정
OPENSEARCH_REQUEST_TIMEOUT_MS=1000
SEARCH_WORKER_INTERVAL_MS=2000
SEARCH_WORKER_BATCH_SIZE=100
```

인덱스 명명은 `${OPENSEARCH_INDEX}-posts-v{N}`(버전 인덱스), `${OPENSEARCH_INDEX}-posts-read`, `${OPENSEARCH_INDEX}-posts-write`(alias) 규칙을 따른다. `OPENSEARCH_INDEX=civic-opinion`이면 `civic-opinion-posts-v1`, `civic-opinion-posts-read`, `civic-opinion-posts-write`가 된다.

비밀번호는 서버 환경변수로만 관리하고 `NEXT_PUBLIC_*`, 클라이언트 번들, 일반 로그에 포함하지 않는다.

## 4. 게시글 인덱스

초기 인덱스는 `posts-v1`, 읽기 alias는 `posts-read`, 쓰기 alias는 `posts-write`를 사용한다. 매핑 변경 시 `posts-v2`를 만들고 전체 재색인 후 alias를 원자적으로 전환한다.

```json
{
  "settings": {
    "analysis": {
      "tokenizer": {
        "ko_nori_tokenizer": {
          "type": "nori_tokenizer",
          "decompound_mode": "mixed"
        }
      },
      "filter": {
        "ko_pos_filter": {
          "type": "nori_part_of_speech",
          "stoptags": [
            "E", "IC", "J", "MAG", "MAJ", "MM",
            "SP", "SSC", "SSO", "SC", "SE",
            "XPN", "XSA", "XSN", "XSV"
          ]
        }
      },
      "analyzer": {
        "ko_index": {
          "type": "custom",
          "tokenizer": "ko_nori_tokenizer",
          "filter": ["ko_pos_filter", "lowercase"]
        }
      }
    }
  },
  "mappings": {
    "dynamic": "strict",
    "properties": {
      "post_id":       { "type": "keyword" },
      "title":         { "type": "text", "analyzer": "ko_index" },
      "body":          { "type": "text", "analyzer": "ko_index" },
      "category_slug": { "type": "keyword" },
      "status":        { "type": "keyword" },
      "created_at":    { "type": "date" },
      "updated_at":    { "type": "date" }
    }
  }
}
```

투표 수는 OpenSearch 문서에 기본 저장하지 않는다. 투표마다 문서를 갱신하면 쓰기 부하와 지연 정합성이 커지므로 PostgreSQL에서 최신 수치를 결합한다. 참여순 검색이 꼭 필요해지면 `participation`을 별도 비동기 필드로 추가한다.

## 5. 검색 쿼리

제목은 본문보다 높은 가중치를 부여한다.

```json
{
  "size": 20,
  "query": {
    "bool": {
      "must": [
        {
          "multi_match": {
            "query": "청년 주거 지원",
            "fields": ["title^4", "body"],
            "type": "best_fields"
          }
        }
      ],
      "filter": [
        { "term": { "status": "PUBLISHED" } },
        { "term": { "category_slug": "welfare" } }
      ]
    }
  },
  "sort": [
    { "_score": "desc" },
    { "created_at": "desc" },
    { "post_id": "desc" }
  ]
}
```

- 검색어는 공백 정리 후 2~100자로 제한한다. 빈 `q`는 검색 없음과 동일하게 처리한다.
- 사용자 입력을 Query String Query 문법으로 직접 전달하지 않는다.
- 관련도순은 `_score`, `created_at`, `post_id` 순으로 안정화한다.
- 최신순은 `created_at`, `post_id` 순으로 정렬한다.
- `q`와 `sort=popular` 조합은 투표 수가 인덱스에 없으므로 400으로 거부한다. `q` 없는 `sort=relevance`는 `latest`로 해석한다.
- 다음 페이지는 마지막 hit의 `sort` 배열을 `search_after`에 전달한다.
- cursor는 `{v: 읽기 alias, s: sort 배열, x: 컨텍스트 해시}`를 Base64 URL로 인코딩하고 HMAC-SHA256 서명을 붙인다(`body.sig` 형태). 컨텍스트 해시는 `q|category|sort`의 SHA-256 앞 16자로, 다른 검색 조건의 cursor 재사용과 payload 위변조를 `INVALID_CURSOR`로 거부한다. 서명 키는 `SEARCH_CURSOR_SECRET` → `SESSION_SECRET` 순으로 참조한다.
- `ageBand`는 인덱스에 없어 hydration 단계에서 사후 필터한다. 검색+연령대 조합은 페이지당 건수가 줄 수 있는 알려진 제한이다.
- hydration에서 페이지 전체가 탈락해도 OpenSearch에 후속 hit이 있으면 `items: []`와 `nextCursor`를 함께 반환한다. UI는 "이 페이지에는 표시할 결과가 없습니다" 안내와 다음 페이지 버튼을 노출한다.

## 6. PostgreSQL 결합

OpenSearch에서 받은 ID 배열을 PostgreSQL에서 다시 조회하며 검색 순서를 보존한다.

```sql
SELECT p.id, p.title, p.created_at,
       c.slug AS category_slug, c.name AS category_name
  FROM posts p
  JOIN categories c ON c.id = p.category_id
 WHERE p.id = ANY($1::uuid[])
   AND p.status = 'PUBLISHED'
   AND c.status = 'ACTIVE'
 ORDER BY array_position($1::uuid[], p.id);
```

현재 `features/posts/queries.ts`의 투표 집계 조인을 hydration 쿼리에 함께 적용한다. OpenSearch와 PostgreSQL 사이에 짧은 동기화 지연이 있어도 비공개·삭제 게시글은 최종 응답에서 제거된다.

## 7. 인덱스 동기화

게시글 저장과 OpenSearch 요청을 하나의 HTTP 요청에서 연쇄 실행하지 않는다. OpenSearch 장애가 게시글 저장 실패로 전파되지 않도록 transaction outbox를 사용한다.

```sql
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
```

게시글 INSERT/UPDATE/DELETE와 outbox 기록의 원자성은 DB 트리거 `posts_search_outbox()`(migration 0008)가 보장한다. 애플리케이션 경로뿐 아니라 운영 SQL로 `status`를 바꾸거나 행을 삭제하는 경우도 트리거가 잡아낸다. PUBLISHED 삽입·변경은 UPSERT, PUBLISHED→비공개 전환과 행 삭제는 DELETE 이벤트가 기록된다.

운영 방식:

1. 게시글 INSERT/UPDATE/DELETE와 outbox INSERT를 같은 DB 트랜잭션(트리거)에서 처리한다.
2. 워커는 `FOR UPDATE SKIP LOCKED`로 처리할 이벤트를 선점한다.
3. 같은 엔티티의 연속 이벤트는 하나로 압축하고, 반영 동작은 이벤트가 아니라 **처리 시점의 DB 상태**로 결정한다. 지연된 DELETE 이벤트가 재게시된 문서를 지우는 순서 역전을 방지한다.
4. OpenSearch Bulk API로 UPSERT/DELETE를 반영한다. 존재하지 않는 문서의 delete 404는 멱등 성공으로 처리한다. `refresh`는 강제하지 않는다(near-realtime).
5. 성공하면 `processed_at`, 실패하면 `attempts`, `last_error`, `available_at`(지수 백오프, 최대 300초)을 갱신한다.
6. 최대 재시도(10회) 초과 시 `processed_at`을 기록해 큐에서 제거하고 `search_outbox_dead` 오류 로그를 남긴다.
7. 게시글이 `HIDDEN` 또는 `DELETED`로 바뀌면 DELETE 이벤트를 기록한다.

Next.js 서버 프로세스 내부의 무한 루프로 워커를 실행하지 않는다. `scripts/search-worker.ts`를 별도 컨테이너(compose `search-worker` 서비스)로 실행하며, `--once` 플래그로 1회 처리도 가능하다.

## 8. 코드 변경 지점

| 위치 | 역할 |
|---|---|
| `server/opensearch.ts` | 서버 전용 클라이언트, 인증, 타임아웃, 인덱스 매핑 상수 |
| `server/validation/list.ts` | `q`, 검색 정렬, offset/search cursor 검증·인코딩 |
| `features/posts/search.ts` | 검색 DSL 생성·hit/`search_after` 파싱 |
| `features/posts/queries.ts` | ID hydration(`hydratePostsByIds`)과 최신 투표 집계 |
| `features/posts/indexSync.ts` | outbox 배치 처리·이벤트 압축·재시도/백오프 |
| `app/api/posts/route.ts` | `q` 유무에 따른 검색/일반 목록 분기 |
| `app/posts/page.tsx` | 검색창·URL 복원·오류·빈 결과 UI |
| `migrations/0008_search_outbox.sql` | outbox 테이블 + posts 트리거 |
| `scripts/search-index.ts` | 인덱스 생성·alias 원자 전환·전체 backfill·건수 대조 |
| `scripts/search-worker.ts` | outbox 소비 루프(compose `search-worker` 서비스) |

Node.js 클라이언트는 `@opensearch-project/opensearch`를 사용하며 브라우저 코드에서 import하지 않는다.

## 9. API 계약

예시 요청:

```http
GET /api/posts?q=청년+주거&category=welfare&sort=relevance&limit=20
```

응답은 기존 목록 형태를 유지한다. 검색(`q`)일 때 item에 `highlight: { title?: string[], body?: string[] } | null`이 추가된다. fragment는 `<mark>`/`</mark>` 구분자만 남긴 텍스트이며, innerHTML로 렌더하지 말고 텍스트로 처리한 뒤 구분자 구간만 강조한다(`docs/19`).

```json
{
  "items": [],
  "nextCursor": null,
  "countedAt": "2026-09-16T00:00:00.000Z"
}
```

오류 정책:

| 상황 | 상태 | 응답 코드 |
|---|---:|---|
| 검색어 형식 오류 | 400 | `VALIDATION` |
| cursor 위변조·형식 오류 | 400 | `INVALID_CURSOR` |
| OpenSearch timeout/장애 | 503 | `SEARCH_UNAVAILABLE` |
| 검색 결과 없음 | 200 | 빈 `items` |

## 10. 테스트 전략

TDD 순서로 아래 테스트를 먼저 추가한다.

- nori analyzer가 `청년주택`, 조사 포함 문장을 기대 토큰으로 분석
- 제목 일치가 본문 일치보다 높은 점수
- `PUBLISHED` 이외 상태 미노출
- 카테고리 필터와 관련도순·최신순
- `search_after` cursor의 연속 페이지 중복·누락 없음
- OpenSearch ID 순서대로 PostgreSQL hydration
- stale 문서가 있어도 HIDDEN/DELETED 최종 미노출
- outbox UPSERT/DELETE, 재시도, 멱등 처리
- OpenSearch 장애 시 일반 목록 정상, 검색 요청 503
- 390px 모바일 검색창과 키보드 접근성

OpenSearch 통합 테스트는 테스트 전용 컨테이너에 nori 설치 여부를 확인한 뒤 실행하며, 단위 테스트에서는 검색 클라이언트를 주입해 DSL과 장애 처리를 검증한다.

## 11. 배포·운영 체크리스트

- [ ] OpenSearch와 nori 버전 일치
- [ ] 내부 네트워크에서만 9200 접근
- [ ] JVM heap과 영구 볼륨 설정
- [ ] 인덱스 template·alias 생성
- [ ] 기존 게시글 backfill 및 건수 대조
- [ ] outbox worker 상태 확인
- [ ] 검색 timeout·재시도·오류율 모니터링
- [ ] snapshot 저장소와 복구 시험
- [ ] alias 전환 기반 재색인·롤백 시험
- [ ] 사용자 사전·동의어 변경 절차 확정

## 12. 단계별 적용

1. ~~OpenSearch+nori 컨테이너와 health check~~ — 완료 (opensearch 2.18.0 + analysis-nori)
2. ~~인덱스 생성·alias·backfill 스크립트~~ — 완료 (`scripts/search-index.ts`, `civic-opinion-posts-v1` + read/write alias, 24건 backfill·건수 대조 통과)
3. ~~검색 validation·DSL·hydration 테스트와 API~~ — 완료 (`GET /api/posts?q=`, 503 `SEARCH_UNAVAILABLE`, 400 `INVALID_CURSOR`)
4. ~~목록/헤더 검색 UI와 URL 상태 복원~~ — 완료 (`/posts` 검색창, 관련도순·최신순 토글)
5. ~~outbox migration과 worker~~ — 완료 (migration 0008 트리거, `scripts/search-worker.ts`, compose `search-worker`)
6. 장애·재색인·복구 검수 — 부분 완료(503·재시도 테스트), 운영 시나리오 검수 필요
7. 자동완성, 사용자 사전, 동의어 확장 — 자동완성·결과 하이라이트 완료(`docs/19-search-autocomplete-highlight.md`), 사용자 사전·동의어 미착수


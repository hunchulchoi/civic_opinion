# 검색 자동완성·하이라이트

`docs/18-opensearch-nori-search.md` §12-7의 자동완성 항목 구현. 매핑 변경 없이 기존 `civic-opinion-posts-v1` 인덱스를 그대로 사용한다(재색인 불필요).

## 1. 자동완성 API

```http
GET /api/search/suggest?q=주거&category=welfare&limit=8
```

```json
{ "suggestions": ["외국인의 국내 주거용 부동산 취득 규제 및 상호주의 도입", "전세사기 피해자 주거 안정을 위한 '선구제 후회수' 방안"] }
```

- `q`: 필수, trim 후 2~100자(`suggestQuerySchema`, `SEARCH_Q_MIN/MAX` 재사용)
- `category`: 선택, 검색 필터와 동일 slug
- `limit`: 1~10, 기본 8

쿼리는 `multi_match` + `type: "bool_prefix"` + `operator: "and"`를 `title` 필드에 적용한다. 마지막 토큰은 접두사(prefix) 매칭, 나머지 토큰은 전부 일치해야 하므로 nori 형태소 기반 "입력 중 추천"에 적합하다. `status=PUBLISHED`·`category_slug` 필터는 본 검색과 동일하게 적용한다.

`_source: ["title"]`만 조회(`size = limit*3`)해 애플리케이션에서 trim·중복 제거 후 `limit`까지 반환한다. PostgreSQL hydration 없이 제목만 응답하며, 추천 클릭이 검색 실행이므로 인덱스-DB 동기화 지연은 무해하다.

오류·제한:

| 상황 | 상태 | 코드 |
|---|---:|---|
| q 누락·형식 오류 | 400 | `VALIDATION` |
| IP당 분당 30회 초과(`SUGGEST_RATE_LIMIT`) | 429 | `RATE_LIMITED` |
| OpenSearch 장애 | 503 | `SEARCH_UNAVAILABLE` |

## 2. 검색 결과 하이라이트

`buildSearchQuery`에 highlight 블록을 추가했다.

```json
"highlight": {
  "pre_tags": ["<mark>"],
  "post_tags": ["</mark>"],
  "fields": {
    "title": { "number_of_fragments": 0 },
    "body": { "fragment_size": 120, "number_of_fragments": 2 }
  }
}
```

- 제목은 필드 전체(`number_of_fragments: 0`), 본문은 120자 fragment 최대 2개
- `searchPostIds`가 `{ ids, nextSort, highlights }`를 반환하며 `highlights`는 `_id → { title?, body? }` 맵
- `GET /api/posts?q=` 응답 item에 `highlight` 필드로 그대로 포함(기존 필드와 호환, 없으면 `null`)

### XSS 안전 렌더링

OpenSearch fragment는 사용자 입력 원문을 포함하므로 `dangerouslySetInnerHTML`을 쓰지 않는다. `splitHighlight(fragment)`가 `<mark>`/`</mark>`를 구분자로 세그먼트(`{text, mark}[]`)로 분해하고, `HighlightedText`가 mark 구간만 `<mark>` 요소로 렌더한다. 나머지 텍스트는 React 이스케이프를 그대로 탄다. 사용자가 본문에 `<mark>`를 직접 입력하면 시각적 오표시는 가능하나 주입은 불가하다.

`/posts` 검색 결과는 제목의 첫 title fragment와 body fragment(최대 2개, ` … `로 연결, `line-clamp-2`)를 표시한다.

## 3. UI — SearchCombobox

`components/SearchCombobox.tsx`(`"use client"`)를 `/posts` 검색 폼(`PostSearchForm`)과 헤더 검색창(`app/layout.tsx`) 양쪽에서 사용한다.

- 180ms 디바운스 + `AbortController`로 이전 요청 취소
- 2자 미만이면 요청하지 않음(서버 검증과 일치)
- 추천 클릭·Enter → 입력값 반영 후 `form.requestSubmit()`(hidden 필터 input 유지)
- 키보드: ↓/↑ 순환 이동, Enter 선택, Esc 닫기, 옵션 hover 동기화
- WAI-ARIA combobox: `role="combobox"`, `aria-expanded`, `aria-controls`, `aria-autocomplete="list"`, `aria-activedescendant`, `role="listbox"/"option"`
- 추천 항목에서 현재 입력과 일치하는 부분을 굵게 표시

## 4. 코드 변경 지점

| 위치 | 역할 |
|---|---|
| `features/posts/search.ts` | `buildSuggestQuery`/`searchSuggestions`, `buildSearchQuery` highlight, `searchPostIds`의 `highlights` 맵, `SearchHighlight` 타입 |
| `server/validation/list.ts` | `suggestQuerySchema`, `SUGGEST_LIMIT_DEFAULT/MAX` |
| `app/api/search/suggest/route.ts` | 추천 GET 엔드포인트, IP rate limit, 503 매핑 |
| `app/api/posts/route.ts` | 검색 응답 item에 `highlight` 병합 |
| `app/posts/page.tsx` | 제목·본문 fragment 하이라이트 렌더 |
| `components/SearchCombobox.tsx` | 자동완성 입력(신규) |
| `components/HighlightedText.tsx` | `splitHighlight` + mark 렌더(신규) |
| `components/PostSearchForm.tsx`, `app/layout.tsx` | SearchCombobox 적용 |

## 5. 테스트

- `tests/unit/search-suggest.test.ts` — suggest DSL·중복 제거·오류 전파
- `tests/unit/search-dsl.test.ts` — highlight 블록, `highlights` 맵
- `tests/unit/search-validation.test.ts` — `suggestQuerySchema`
- `tests/unit/highlight.test.tsx` — `splitHighlight` 파싱, XSS 이스케이프
- `tests/unit/ui-a11y.test.tsx` — combobox ARIA 속성
- `tests/integration/search-suggest.test.ts` — 라우트 계약(400/429/503, category 전달)
- `tests/integration/search-api.test.ts` — `highlight` 필드 응답

실 OpenSearch(`civic-opinion-posts-read`)로 `bool_prefix` 추천·`<mark>` 하이라이트·페이지 렌더를 수동 검증했다.

## 6. 남은 과제

- 사용자 사전·동의어 사전(§18 로드맵 잔여)
- 추천 클릭 시 해당 글로 바로 이동(post_id 반환) 여부는 UX 검토 후 결정 — 현재는 검색 실행 방식
- 1자 입력 추천은 노이즈가 커 현행 2자 최소 유지

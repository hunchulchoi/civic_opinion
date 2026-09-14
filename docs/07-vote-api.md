# 투표 API 계약 (이슈 #14, #15)

## 엔드포인트

| 메서드 | 경로 | 설명 |
|---|---|---|
| POST | /api/posts/{postId}/votes | 투표 생성 |
| PATCH | /api/posts/{postId}/votes | 선택 변경 (AGREE↔DISAGREE) |
| DELETE | /api/posts/{postId}/votes | 철회 |

공통: 세션 쿠키 인증, body JSON `{ "choice": "AGREE"|"DISAGREE", "requestId": "..." }`.
DELETE는 body 생략 가능.

## 상태 코드 계약

| 상황 | 코드 |
|---|---|
| 최초 투표 | 201 |
| 동일 requestId 재전송(멱등) | 200, 이벤트 추가 없음 |
| 동일 선택 다른 requestId | 200 (멱등 성공) |
| 다른 선택 POST | 409 VOTE_EXISTS, 기존 선택 유지 |
| 비로그인 | 401 |
| 비활성/없는 게시글 | 404 |
| 잘못된 choice/UUID | 400 |
| 변경/철회 대상 투표 없음 | 404 |
| VOTE_*_ALLOWED=false 정책 | 403 |

## 멱등성

- `vote_events.request_id` UNIQUE → 동일 requestId 재전송은 저장 결과 재생.
- `votes (post_id, user_id)` UNIQUE → 계정당 1표 최종 방어선.
- 동시 10건 요청 시 유효 표 1건 (D2 시나리오 테스트).

## 변경·철회 정책 (임시 — 고객 확정 대기)

- 변경: PATCH, `CHANGE` 이벤트 (before→after 기록).
- 철회: DELETE, status=REVOKED + `REVOKE` 이벤트. 집계에서 제외.
- 재투표: REVOKED 행 재활성화 + `RESTORE` 이벤트. 이벤트 로그는 append-only 유지.
- `VOTE_CHANGE_ALLOWED`/`VOTE_REVOKE_ALLOWED`=false로 불가 정책 전환 가능.

## 속도 제한·어뷰징 로그 (이슈 #16)

- 인메모리 슬라이딩 윈도: `VOTE_RATE_LIMIT`(기본 30)회/분/계정.
- 초과 시 429 RATE_LIMITED + `rate_limited` 구조화 JSON 로그(warn).
- 다른 선택 재요청 409 시 `vote_conflict` 경고 로그 (userId, 기존/시도 선택).
- 로그 포맷: `{"ts","level","event",...}` — server/log.ts.

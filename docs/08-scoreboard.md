# 스코어보드 API (이슈 #17, #18)

`GET /api/scoreboard?ageBand={band}` — 인증 불필요(공개).

## 응답

```json
{
  "countedAt": "ISO-8601",
  "filters": { "ageBand": "40대" | null },
  "categories": [
    { "slug","name","agreeCount","disagreeCount","totalCount","postCount","rank" }
  ]
}
```

- 순위(임시): totalCount desc → agreeCount desc → slug asc. 고객 확정 대기.
- 집계 대상: `votes.status='ACTIVE'` ∧ `posts.status='PUBLISHED'` ∧ `categories.status='ACTIVE'`.
- `ageBand` 화이트리스트 검증, 무효 시 400.

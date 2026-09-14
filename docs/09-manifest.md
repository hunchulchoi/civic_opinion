# 일별 집계 manifest·해시 체인 (이슈 #19)

## 스키마 (migration 0007)

`daily_manifests(day, version, payload JSONB, payload_hash, prev_hash, chain_hash)`
- `UNIQUE(day, version)` — 같은 날 재생성 시 version 증가, 이전 보존.

## 해시 규칙

- 정규화: `canonicalJson` — 객체 키 재귀 정렬 후 직렬화. 저장 순서 무관 동일 결과.
- `payload_hash = sha256(canonicalJson(snapshot))`
- `chain_hash = sha256(prevHash + ':' + payload_hash)`, 첫 manifest prev=null.
- snapshot = 게시글별(카테고리·찬/반/총) + 카테고리별 합계. ACTIVE 투표·PUBLISHED 게시글만.

## 재현성

동일 데이터 → 동일 payload_hash. 검증: `sha256(canonicalJson(payload))` 재계산 대조.
퍼블릭 체인 앵커링은 MVP 제외(문서 04 확장안 참조), 로컬 체인만 구현.

## 대사·검증 API (이슈 #20)

`GET /api/manifests/verify?day=YYYY-MM-DD` — 공개.

응답: `versions[]`(버전별 payloadHashValid·chainValid), `currentPayloadHash`,
`latestMatchesCurrent`, `chainIntact`. 없는 날 404, 형식 오류 400.

체인 연결: 각 manifest의 prev는 (day, version) 순서상 직전 manifest —
같은 날 수정 버전도 이전 버전에 연결되어 체인 연속성 유지.

수정 버전 절차: 소급 데이터 변경 시 `latestMatchesCurrent=false` →
동일 day로 재생성해 version+1 발행 → 대사 통과. 구 버전 삭제 불가.

# 운영·인계 문서 (이슈 #27)

## 실행

```
npm install && npm run migrate && npm run dev   # 개발
docker build -t civic_opinion . && docker run -p 3000:3000 --env-file .env civic_opinion
npm test && npm run typecheck && npm run lint && npm run build  # 검증
```

## 기능 범위 (MVP)

- 카카오 OAuth 로그인, 서버 세션(HttpOnly+SameSite), 로그아웃·탈퇴.
- 의견 작성/목록/상세: 카테고리·연령대 필터, 최신/참여 정렬, 커서 페이지.
- 찬반 투표: 계정당 1표(DB UNIQUE), requestId 멱등, 변경(PATCH)/철회(DELETE)/복귀(RESTORE).
- 스코어보드: GET /api/scoreboard + `/` 화면, ageBand 필터, countedAt.
- 일별 manifest: canonicalJson+sha256 해시 체인, /api/manifests/verify 대사.
- 보안: 헤더, 투표·작성 레이트리밋, 구조화 로그, /api/health.

## 미포함 (공고 대비 제외 — 고객 승인 필요)

본인인증(PASS/CI), 댓글·알림, 관리자 대시보드, 네이티브 앱, AI 분류·추천,
퍼블릭 체인 앵커링(로컬 해시체인만), 외부 연동, 약관 문구 확정.

## 미결 정책 (임시값 — 고객 확정 대기)

투표 변경/철회 허용(ENV 플래그), 동률 규칙(총량→찬성→slug), 표시명 정책,
연령대 출처(자기신고 우선), 게시글 수정·삭제·신고, 백업/로그 보존 기간.

## 운영 체크리스트

- 카카오 개발자 콘솔 Redirect URI 등록: {APP_BASE_URL}/api/auth/kakao/callback
- .env 채우기(.env.example 참조), SESSION_SECRET 랜덤 생성
- 배포 전 npm run migrate, 헬스 /api/health 확인
- 백업 cron: scripts/backup.sh + 외부 스토리지 업로드

## 문서 맵

docs/01 범위승인, 02 프로토타입 차이(자료 미제공), 03 정책결정, 04 검수시나리오,
05 카카오 설정, 06 카테고리 운영, 07 투표 API, 08 스코어보드, 09 manifest·대사,
10 UI, 11 환경·비밀, 12 배포·백업, 13 본 문서.

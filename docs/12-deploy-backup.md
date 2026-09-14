# 배포·백업·롤백 (이슈 #26)

## 배포

- Dockerfile 3단계: deps → build → run. `docker build -t civic_opinion .`
- 부팅 전 `npm run migrate`로 스키마 적용 (migrations는 순번·멱등 기록).
- 필수 env: DATABASE_URL, SESSION_SECRET, KAKAO_CLIENT_ID/SECRET/REDIRECT_URI, APP_BASE_URL.
- 헬스체크: `GET /api/health` (200 ok / 503 degraded).

## 백업·복구

- `scripts/backup.sh [out.dump]` — pg_dump custom 포맷.
- `scripts/restore.sh file.dump` — pg_restore --clean.
- 운영 시 cron/스토리지 업로드는 인프라 결정 사항(BACKUP_* env 예약).

## 롤백

- 앱 롤백: 이전 이미지 태그로 재배포.
- 스키마 롤백: 마이그레이션 파일의 `+migrate Down` 구문으로 역적용
  (scripts/migrate.ts down 지원). 데이터 손실 위험 시 백업 선행 필수.

## 보안 (이슈 #25)

- 응답 헤더: X-Frame-Options DENY, nosniff, Referrer-Policy, CSP(next.config.ts).
- 요청 제한: VOTE_RATE_LIMIT(30/분), POST_RATE_LIMIT(10/분) — 인메모리 슬라이딩 윈도.
- 구조화 로그: server/log.ts JSON 라인(rate_limited, vote_conflict 등).
- 상태 확인: /api/health.
EOF
chmod +x scripts/backup.sh scripts/restore.sh && cat package.json | grep -n '"migrate"\|"scripts"' && npm test 2>&1 | tail -5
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

## 2026-10-26 Node.js 보안 패치

- Dockerfile의 deps/build/run 베이스를 `node:26.12.1-alpine`으로 고정했다.
- 같은 Node.js 메이저 안에서 보안 패치 버전을 적용하며, 패키지 잠금 파일은 유지한다.
- 이미지 리빌드 후 실제 컨테이너의 `node --version`과 서비스 상태를 확인한다.
- 검증: 고정 베이스의 `node --version` → `v26.12.1`; `git diff --check` 통과. 전체 앱 빌드는 배포 리빌드에서 확인한다.

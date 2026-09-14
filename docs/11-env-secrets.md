# 저장소 구조·환경 분리·비밀정보 (이슈 #24)

## 구조

```
app/            Next.js App Router (페이지 + API 라우트)
features/       도메인 로직 (auth, posts, votes, aggregation)
server/         인프라 (db, migrate, config, rateLimit, log, validation)
migrations/     번호순 SQL 마이그레이션 (-- +migrate Up/Down)
components/     공용 UI 상태 컴포넌트
tests/          unit·integration + fixtures(격리 스키마)
docs/           산출물 문서
scripts/        migrate 등 운영 스크립트
```

## 환경 분리

- 모든 설정은 환경변수 → `.env.example`에 키 목록만 기록.
- `server/config.ts` `requiredEnv()`로 부팅 시 필수값 검증.
- 환경별 분리: 로컬 `.env` / 배포는 플랫폼 시크릿. NODE_ENV=production 시 세션 쿠키 Secure.

## 비밀정보

- `.env` gitignore 처리됨(`git check-ignore` 확인). 커밋 금지.
- KAKAO_CLIENT_SECRET 서버 전용 — 클라이언트 번들·로그 미노출.
- 세션 토큰은 sha256 해시만 DB 저장. Kakao subject는 identities에만 보관.
- 로그(logEvent)에 토큰·시크릿 필드 금지.

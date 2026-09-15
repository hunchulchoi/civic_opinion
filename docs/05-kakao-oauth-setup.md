# 카카오 OAuth 설정 (v0.1)

## 엔드포인트

| 경로 | 역할 |
|---|---|
| `GET /api/auth/kakao/start?returnTo=/path` | state·nonce 생성 → HttpOnly 쿠키 저장 → 카카오 인가로 307 |
| `GET /api/auth/kakao/callback` | state 검증 → 토큰 교환 → 사용자 조회 → `completeLogin` → 원래 화면 복귀 |

- `returnTo`는 `/`로 시작하고 `//`로 시작하지 않는 내부 경로만 허용. 외부 URL은 `/`로 대체
- `error` 파라미터(사용자 취소) → `{returnTo}?auth=cancelled`
- state 불일치·코드 없음·토큰 교환 실패 → `{returnTo}?auth=error`
- 성공 시 `completeLogin` 결과의 `redirectTo` 또는 `returnTo`로 복귀

## 보안 기준

- `client_secret`은 서버에서만 사용. 브라우저 번들·로그에 포함 금지
- state는 `crypto.randomBytes(24)` 생성, HttpOnly·SameSite=Lax 쿠키에 10분 보관
- 쿠키는 `path=/api/auth/kakao`로 제한, 운영 환경에서 Secure 적용
- 카카오 액세스 토큰을 브라우저에 전달·저장하지 않음 (토큰은 서버에서 사용자 조회 후 폐기)
- `provider_subject`(카카오 앱 사용자 ID)는 공개 응답에 포함하지 않음

## 환경변수

`.env.example` 참고. 실제 값은 `.env`에만 둔다.

| 변수 | 설명 |
|---|---|
| `KAKAO_REST_API_KEY` | 카카오 앱 REST API 키 |
| `KAKAO_CLIENT_ID` | 이전 배포 환경 호환용 별칭. `KAKAO_REST_API_KEY`가 우선 |
| `KAKAO_CLIENT_SECRET` | 카카오 앱 client secret (보안 설정에서 활성화 필수) |
| `KAKAO_REDIRECT_URI` | 콘솔 등록 URI와 정확히 일치해야 함 |

## 카카오 개발자 콘솔 설정 절차 (클라이언트·운영자용)

1. [Kakao Developers](https://developers.kakao.com) → 애플리케이션 생성
2. 앱 설정 → 플랫폼 → Web 플랫폼에 사이트 도메인 등록
3. 제품 설정 → 카카오 로그인 활성화
4. Redirect URI 등록: `{APP_BASE_URL}/api/auth/kakao/callback` (로컬·운영 각각)
5. 보안 → Client Secret 발급·활성화 (사용 상태 ON)
6. 동의항목: 닉네임(필수 또는 선택), 연령대는 앱 심사·제공 여부 확인 후 결정 (정책표 D4)
7. 발급값을 `.env`에 설정. 저장소 커밋 금지

## 미해결 연결 지점

- `features/auth/completeLogin.ts`: 현재 no-op. #6(users·identities·profiles 스키마)과 #7(세션)에서 프로비저닝·세션 발급을 연결한다
- nonce는 발급·쿠키 저장까지 구현. ID 토큰 검증에 쓰려면 카카오 OIDC 설정 시 callback에서 대조 추가 가능

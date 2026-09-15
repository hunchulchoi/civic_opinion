# Supanova Redesign Engine — 2차 고도화 보고서

`docs/redesign-preview.html`에 Redesign Engine 감사 항목을 재적용했다. 1차(Pretendard·keep-all·tabular-nums) 위에 남는 generic 패턴을 제거했다.

---

## 1. Scan

| 항목 | 상태 |
|---|---|
| 스타일 | 단일 HTML + Tailwind CDN + 커스텀 CSS |
| 폰트 | Pretendard Variable (KO) + Outfit (EN display) |
| 구조 | header → full-bleed hero → metrics → filter → charts → leaderboard → CTA → footer |
| 아이콘 | Iconify Solar (`iconify-icon`) |

---

## 2. Diagnose → Fix

| 감사 항목 | 문제 | 조치 |
|---|---|---|
| Hero | inset rounded dark card | edge-to-edge full-bleed + 도시 맥락 이미지 + 그라데이션 마스크 |
| Headline | `text-3xl…5xl` | `text-4xl md:text-6xl font-black tracking-tight` |
| Accent | Tailwind blue + purple 도넛 | 단일 civic teal `#0f766e`, purple → cyan/slate |
| CTA | 헤더 소형 카카오만 | hero `px-8 py-4 text-lg` + 하단 CTA 밴드 |
| Dead links | `href="#"` | `/`, `/posts`, `/api/auth/kakao/start` 등 실제 경로 |
| Copy | Agree/Disagree 영문, 장황한 본문 | 한국어만, 짧고 구체적 문장 |
| Motion | 스크롤 애니 없음 | IntersectionObserver fade-up + spring hover |
| Surface | flat | mesh radial + noise grain |
| Layout | 대칭 카드 스택 | metrics strip / 비대칭 바 오프셋 / dark donut panel / zig-zag 순위 |
| Icons | inline Lucide-like SVG | Solar duotone/linear |
| Container | `max-w-5xl` | `max-w-7xl` + `min-h-[100dvh]` |
| Favicon / OG | 없음 | SVG favicon + og meta |

유지한 것: 연령 필터, 찬반 바/도넛 데이터, 카테고리 순위 구조, 카카오 로그인 진입점.

---

## 3. 미리보기

브라우저에서 열기:

```bash
open docs/redesign-preview.html
```

---

## 4. 앱 코드 반영 (완료)

Next.js 앱에 동일 방향 동기화함.

| 파일 | 변경 |
|---|---|
| `app/globals.css` | civic `#0f766e`, ink 배경 `#f4f6f7`, Outfit `font-display`, mesh body |
| `app/layout.tsx` | `max-w-7xl` nav/footer, `main` full-bleed, `min-h-dvh` |
| `app/page.tsx` | full-bleed hero·메트릭스·CTA 밴드·zigzag 순위 |
| `components/ScoreboardCharts.tsx` | purple 제거, 한국어 찬반, dark donut |
| `app/posts/**` | 컨테이너 패딩 복원, local 카테고리 cyan |
| `tests/unit/redesign-sync.test.tsx` | 동기화 회귀 테스트 |

히어로는 CSP(`img-src 'self'`) 때문에 외부 picsum 대신 radial mesh 사용.

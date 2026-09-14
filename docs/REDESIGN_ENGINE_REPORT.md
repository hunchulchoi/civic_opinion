# Supanova Redesign Engine — 랜딩 페이지 고도화 보고서

시민의견(Civic Opinion) 메인 스코어보드 및 랜딩 페이지에 대해 **Supanova Redesign Engine** 진단 가이드라인을 적용하여 전면 리디자인 및 타이포그래피/표면 고도화를 완료했습니다.

---

## 1. Scan (기존 상태 분석)

- **스타일링**: Next.js App Router + Tailwind CSS v4 (`@import "tailwindcss";`, `@theme inline`)
- **기존 폰트 스택**: Geist Sans + 시스템 영문 위주 폰트 설정, 한국어 웹폰트(Pretendard) 미로딩으로 OS 기본 고딕 fallback 노출
- **기존 컬러 및 표면**:
  - Hero 배너에 AI 전형의 블루/인디고 그라데이션 구체 블러(`from-slate-900 via-indigo-950 to-blue-950`) 사용
  - 평면적인 화이트 카드와 단순 테두리
- **타이포그래피 및 정렬**:
  - 한국어 줄바꿈 `word-break: keep-all` 부재로 반응형/모바일 환경에서 단어 중간 어색한 자모 끊김 발생
  - 투표수, 참여량, 백분율 등 통계 수치에 `tabular-nums` 미적용으로 자리수 가독성 저하
- **상호작용성**:
  - 필터 칩 및 리스트 카드 클릭 시 즉각적인 햅틱/촉각 피드백(`active:scale-[0.98]`) 부재

---

## 2. Diagnose (디자인 감사 결과)

| 항목 | 기존 문제점 | Supanova 개선 방향 |
|---|---|---|
| **Typography** | 영문 Geist 폰트 의존, 한국어 Pretendard 미지정 | 공식 jsDelivr CDN을 통한 **Pretendard Variable** 최우선 스택 구축 |
| **Word Break** | 한글 단어 중간 끊김 | `word-break: keep-all`, `text-wrap: balance` 적용 |
| **Metrics** | 가변폭 숫자로 정렬 불균일 | `tabular-nums` (`font-variant-numeric: tabular-nums`) 전면 도입 |
| **Surfaces & Color** | AI 보라/블루 글로우 | 다크 슬레이트 틴티드 표면(`bg-slate-950`), 정제된 미세 앰비언트 라이트로 중후하고 신뢰감 있는 톤 정돈 |
| **Interactivity** | 정적 버튼 클릭감 | 필터 칩에 `active:scale-[0.98]`, 카드에 부드러운 리프트(`hover:-translate-y-0.5`) 적용 |
| **Code Quality** | 시맨틱 마크업 강화 필요 | `<nav>`, `<header>`, `<main>`, `<section>`, `<ol>`, `<footer>` 표준 구조 준수 |

---

## 3. Fix (적용 내역)

1. **글로벌 타이포그래피 및 Pretendard 폰트 시스템 구축**
   - [app/globals.css](file:///Users/hunchulchoi/projects/workspace/myside/wishket/civic_opinion/app/globals.css)에 최신 Pretendard 웹폰트 정식 import 및 기본 폰트 스택 최우선 적용
   - `html { scroll-behavior: smooth; }` 부드러운 스크롤 기본 탑재
   - 헤딩 요소 `text-wrap: balance`, 전체 한국어 본문 `word-break: keep-all` 적용
   - 숫자 및 메트릭에 `.tabular-nums` 클래스 정의

2. **메인 페이지 (app/page.tsx) 리디자인**
   - [app/page.tsx](file:///Users/hunchulchoi/projects/workspace/myside/wishket/civic_opinion/app/page.tsx)의 Hero 배너를 품격 있는 `bg-slate-950` 다크 패널과 에메랄드 실시간 펄스 인디케이터로 격상
   - 공공 의제 스코어보드의 신뢰성을 높이는 헤드라인 타이포그래피 강화 (`text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-tight`)
   - 필터 칩에 촉각적 스프링 인터랙션(`active:scale-[0.98]`, `hover:scale-[1.02]`) 적용
   - 카테고리 랭킹 카드에 부드러운 음영(`hover:shadow-md hover:-translate-y-0.5`) 및 `tabular-nums` 수치 배치

3. **실시간 분석 차트 (components/ScoreboardCharts.tsx) 고도화**
   - [components/ScoreboardCharts.tsx](file:///Users/hunchulchoi/projects/workspace/myside/wishket/civic_opinion/components/ScoreboardCharts.tsx)의 도넛 차트 및 바 차트에 `tabular-nums`, `break-keep` 전면 적용

4. **단독 독립 실행형 HTML 쇼케이스 산출**
   - [docs/redesign-preview.html](file:///Users/hunchulchoi/projects/workspace/myside/wishket/civic_opinion/docs/redesign-preview.html): 어떤 브라우저에서도 즉시 열어볼 수 있는 완전한 단일 HTML 파일로 Supanova Redesign 표준 산출물 생성 완료

---

## 4. 검증

- `npm test`: 총 20개 테스트 스위트, 81개 테스트 전체 통과 (100% Pass)
- 접근성(A11y) 및 반응형 레이아웃 정상 동작 확인

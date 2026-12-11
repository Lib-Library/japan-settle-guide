@AGENTS.md

# 일본 정착 가이드

일본 기업에 입사해 처음 일본에 오는 한국인을 위한 시기별 정착 체크리스트. Astro 7 + Starlight 정적 사이트, 한국어 단일 로케일. 콘텐츠 작성 규칙의 원본은 `CONTRIBUTING.md`이며, 아래는 그 요약과 코드 구조다.

## 명령어 (Node >= 22)

- `npm run dev` — 미리보기 (AGENTS.md 지침대로 백그라운드: `astro dev --background`)
- `npm run build` — 정적 빌드(`dist/`). tasks 프론트매터 스키마 위반(출처 0개, 잘못된 phase/topic 등)은 여기서 실패
- `npm run check` — 용어집 데이터 검사(`check-glossary.mjs`), 랠리 계산 검사(`check-rally.mjs`)와 `scripts/check-content.mjs`: `[확인 필요]` 위치, 183일 넘은 `lastVerified`, 출처 없는 topics 페이지, 깨지는 굵게(`**「용어」**를`) 리포트
- 테스트 러너·린터 없음. 검증은 `build` + `check`.

## 구조

화면 문구는 일본 행정 절차에 맞는 쉬운 말을 쓴다(할 일·도장·기한). 도장(済)은 브랜드 표현으로만 쓰고, 메뉴·제목에 결재 같은 업무 은유를 넣지 않는다.

- `src/content/tasks/*.md` — 체크리스트 항목(37개). 스키마는 `src/content.config.ts`. 선택(`optional`) 항목은 진행 수·기한 지남·지금 할 일에서 빠진다 (CONTRIBUTING.md "선택 항목 정책")
- `src/content/docs/` — 홈, `topics/`(주제 9개), `glossary.mdx`, `about.md`. 모든 페이지에 `lastVerified` 필수
- `src/content/phase-intro/시기id.mdx` — 홈 시기 탭 안의 '이 시기 안내' 글(시기 5개, `lastVerified` 필수). 예전 `/timeline/*` 주소는 홈 탭(`/#시기id`)으로 redirect (`astro.config.mjs`)
- `src/content/glossary.yaml` — 용어집 카드 데이터(키 = 원어). 목록은 `glossary.mdx`(`GlossaryIndex`), 카테고리 페이지는 `src/pages/glossary/[topic].astro`(`GlossaryCards`, 정렬은 `src/lib/glossary.ts`), 중복 키·없는 할 일 id는 `scripts/check-glossary.mjs`가 잡는다 (로더는 경고만 하고 이전 데이터가 남을 수 있어서)
- `src/lib/taxonomy.ts` — PHASES/TOPICS 단일 출처. 새 시기·주제는 여기에 추가 (`work`, `family` 주제는 정의만 있고 항목 없음)
- `src/components/` — RallyMap(홈 `/`·시기별 할 일: 시기 탭 + 고른 시기의 할 일 목록, 탭은 주소 `#시기id`·`#t-할일id`와 연동, 계산은 `src/lib/rally.ts`)/StampMark(도장)/TopicGuide(`/topics/`)/BottomNav(모바일 하단 탭바, `overrides/SkipLink.astro`로 body에 붙임)/TaskRow(체크리스트 한 줄, 내 일정과 같은 마크업. 주제 페이지는 `readonly` 링크 목록)/TaskList/Rows·Row·Stat(주제 페이지 구성 요소, CONTRIBUTING.md 참고)/ProgressBar/Sources/Ja/ExpertNote/VerifyText, `overrides/`는 Starlight 컴포넌트 교체. 검색은 쓰지 않는다(`astro.config.mjs`의 `pagefind: false`)
- `src/plugins/remark-verify.mjs` — 본문 `[확인 필요]` → 배지 (`astro.config.mjs`에서 unified 처리기로 등록)
- `src/scripts/checklist.ts` — 진행 상황을 localStorage(`jsg:progress:v1`)에 저장. 값은 완료한 날(`YYYY-MM-DD`), 날짜 기록 전에 찍은 도장은 `true`. 서버·계정 없음
- 왼쪽 사이드바는 쓰지 않는다(`src/routeData.ts`가 끔). 주요 메뉴 3개(체크리스트·가이드·용어 사전)는 `src/lib/nav.ts` 하나를 헤더(`overrides/SocialIcons.astro`)와 하단 탭(`BottomNav.astro`)이 같이 쓴다. 소개는 모든 페이지 맨 아래 푸터(`overrides/Footer.astro`)에서 들어간다
- 디자인: KRDS(`krds-uiux`) 토큰(`krds_tokens.css`)을 `customCss`로 불러오고 `src/styles/custom.css`에서 Starlight 변수에 연결. KRDS 토큰은 라이트 전용이라 다크는 같은 팔레트의 어두운 단계로 직접 지정
- 디자인 규칙(`custom.css` 맨 위 변수): 모서리는 `--radius-sm`~`--radius-2xl`(알약 999px·원 50%만 예외), 간격은 4px 격자 `--space-*`(gap·padding·margin; 같은 정보는 8~12로 붙이고 다른 묶음 사이는 24 이상으로 띄운다), 글씨 굵기는 400 본문·500 보조·600 제목/버튼/탭/칩이고, 700은 본문 속 강조(`strong`)·소제목 라벨(`.guide-label`)·금액·도장 글자에만 쓴다. 글자 크기는 `--sl-text-*`, 줄 간격은 `--leading-tight`(1.3)·`--leading-snug`(1.5)·`--leading-body`(1.75)만 쓴다(아이콘·도장 안 글자만 1 안팎 예외). 색은 KRDS 토큰(`--krds-color-*`)이나 `--sl-color-*`·`--c-*`·`--jsg-*` 변수만 쓰고 hex·rgb 값을 직접 쓰지 않는다(대화상자 배경은 `--c-scrim`). 포인트 색은 라이트·다크 모두 `--jsg-indigo`, 도장은 `--jsg-hanko`. 새 스타일은 이 값만 쓴다
- `src/pages/tasks/[id].astro` — 할 일 개별 페이지 (URL = tasks 파일명). `src/scripts/stage.ts` — 할 일 페이지의 도장 받기
- `src/lib/due.ts`·`src/lib/ics.ts` — 입국일 마감일 계산·캘린더 파일 (검사: `scripts/check-due.mjs`). tasks의 `due` 필드는 `deadline` 문장의 숫자만 쓴다. `due`가 없는 일의 "권장 시기" 날짜(시기 끝날, `planItem`의 kind `window`)는 계산만 하고 화면·캘린더에는 보이지 않는다 (`isShown`, 시기 판단에만 사용)
- MVP 기간에는 입국일·D-day·캘린더 UI를 `src/lib/features.ts`의 `ARRIVAL_ENABLED = false`로 꺼 두었다 (코드는 그대로, true로 바꾸면 다시 켜진다). 아래 입국일·마감일 설명은 켰을 때의 동작이다
- `src/scripts/arrival.ts` — 입국일을 localStorage(`jsg:arrival:v1`)에 저장
- `src/scripts/rally.ts`(경로 갱신)(홈: 시기 탭·D-day·캘린더. 입국일 입력은 "지금 할 일" 카드 안의 ArrivalInput) — 도장 화면 스크립트. 계산 검사: `scripts/check-rally.mjs`
- 방문 통계·카드뉴스 링크 규칙: `docs/analytics.md` (토큰은 환경 변수 `PUBLIC_CF_BEACON_TOKEN`)

## 반드시 지킬 규칙

1. **tasks 파일명은 변경 금지.** 파일명이 체크 상태 저장 키다. 영어 소문자·숫자·하이픈만.
2. **제도·금액·기한은 공식 출처(정부·지자체·대사관 등) 링크 필수**, 블로그·커뮤니티 불가. 불확실하면 `[확인 필요]`.
3. 공식 출처와 재대조하면 `lastVerified`를 갱신. 세무·연금·법률 판단이 필요하면 `needsExpert: true`.
4. 서비스·회사 추천은 `**이 서비스의 추천입니다.**`로 명시하고 등록·인가 여부를 적되, 수수료 같은 변동 수치는 쓰지 않는다.
5. 모바일 기준: 3열 이상 표 금지(2열 표·목록 사용), 절차는 번호 목록.
6. 일본어는 `原語(한글 독음)` 형식, 국립국어원 표기법(장음 생략, 어두 か·た행 예사소리, つ→쓰). MDX에서는 `<Ja t="" r="" />`. 새 용어는 `src/content/glossary.yaml`에도 추가.
7. `STALE_AFTER_DAYS`(taxonomy.ts)와 `STALE_DAYS`(check-content.mjs)는 같은 값(183)으로 유지.
8. 콘텐츠 변경 후 `npm run build`로 스키마 오류가 없는지 확인한다.

## 알려진 주의점

- 외부 CDN(Pretendard, Google Fonts)에 의존한다 (`astro.config.mjs` head).
- 공유 이미지 `public/og.png`는 `node scripts/make-og.mjs`로 다시 만든다.

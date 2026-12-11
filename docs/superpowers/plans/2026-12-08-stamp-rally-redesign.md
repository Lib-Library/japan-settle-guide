# 정착 스탬프 랠리 개편 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 홈을 랠리 지도로, 할 일 페이지를 스테이지로, 완료를 도장으로 바꾸고 스탬프북·공유 이미지를 추가한다.

**Architecture:** 계산 규칙(구간 묶기, 지금 스테이지, 도장 수, 지남 표시)은 DOM 없는 순수 함수 `src/lib/rally.ts`에 두고 `scripts/check-rally.mjs`로 검사한다. Astro 컴포넌트는 빌드 때 모든 노드를 그리고, 브라우저 스크립트가 기존 저장소(`jsg:progress:v1`, `jsg:arrival:v1`)를 읽어 상태를 칠한다. 저장 형식과 tasks 파일명은 바꾸지 않는다.

**Tech Stack:** Astro 7 + Starlight 0.42, TypeScript(브라우저 스크립트), Node 22+ 타입 제거 실행(`node scripts/*.mjs`가 `.ts`를 직접 import), KRDS 토큰 CSS. 새 의존성 없음.

**Spec:** `docs/superpowers/specs/2026-12-08-stamp-rally-redesign-design.md` (시안: https://claude.ai/artifact/DzDdDJjkdMPmmE19oZHWzm)

## Global Constraints

- tasks 파일명(=체크 저장 키) 변경 금지. 저장 키 `jsg:progress:v1`, `jsg:arrival:v1`의 형식 변경 금지.
- 새 localStorage 키는 `jsg:intro-dismissed:v1` 하나뿐. 모든 localStorage 접근은 try/catch, 실패 시 이번 방문 동안만 유지.
- 새 npm 의존성·새 웹폰트·새 CDN 금지.
- 일본어는 `原語(한글 독음)` 형식. 도장 글자는 `済`.
- 모바일 기준: 3열 이상 표 금지. 터치 영역 44px(2.75rem) 이상.
- 알약 모양 배지·이모지 아이콘을 새 화면에 쓰지 않는다 (인라인 SVG).
- 시안의 "법정 기한" 문구는 쓰지 않는다. 기한 배지는 기존 `BADGE`(예상·권장)를 그대로 쓴다.
- docs 컬렉션의 새 페이지는 `lastVerified` 필수.
- URL은 없애지 않는다 (`/`, `/?intro`, `/timeline/*`, `/tasks/*`, `/my/` 모두 그대로 열린다).
- 커밋 메시지는 한국어, 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- 매 태스크 끝: `npm run build`와 `npm run check` 통과.

## Spec과 다르게 정한 것 (구현하며 확인한 사실 반영)

- `src/scripts/home.ts`는 수정하지 않는다. `PhaseFlow.astro`가 `initHome`을 쓰고, `Home.astro`용 요소가 없으면 이미 건너뛰도록 되어 있다.
- 할 일 페이지의 "하는 곳" 구역에는 어디서/언제까지만 둔다. "내 마감일"(`MyDue`)은 지금 위치(넓은 화면 옆 칸, 좁은 화면 위)를 유지한다. `task-next.ts`가 그 옆 칸의 요소를 쓴다.
- 홈의 "이 가이드를 쓰는 방법" 접기는 지도 아래에 남긴다 (MDX 본문이라 컴포넌트로 옮기면 마크다운을 잃는다). 문구만 지도에 맞게 고친다.
- "랠리 완주"는 선택(`optional`)이 아닌 할 일이 모두 도장일 때다 (구간 도장과 같은 기준).
- 데스크톱 오른쪽 패널은 72rem 이상에서만 보인다. 50rem에서는 Starlight 사이드바와 함께 놓을 폭이 없다.

## Review Focus

1. 시크릿 모드처럼 localStorage가 막힌 환경: 도장 받기·대화상자·스탬프북이 오류 없이 이번 방문 동안 동작해야 한다 (Task 9 수동 확인 + Task 6 `markDone`이 `save`의 try/catch를 그대로 쓰는지 리뷰).
2. 저장소에 지금은 없는 할 일 id가 남아 있음: 도장 수·지금 스테이지에 섞이지 않아야 한다 (Task 1 `stampCounts`·`currentTask` 테스트).
3. 입국일이 미래이거나 1년 넘게 지남: 지금 구간이 각각 입국 전·첫 1년이어야 한다 (Task 1 `activePhase` 테스트).
4. 선택 항목만 남음: 말풍선이 사라지고 완주 카드가 보여야 한다 (Task 1 `currentTask` undefined 테스트 + Task 9 수동 확인).
5. 360px 폭에서 가장 오른쪽 노드(`--x: 96`)의 말풍선이 화면 밖으로 나가지 않아야 한다 (Task 4 CSS의 말풍선 반대 이동 + Task 9 수동 확인).

---

### Task 1: 랠리 계산 규칙 (`src/lib/rally.ts`) + 검사

**Files:**
- Create: `src/lib/rally.ts`
- Create: `scripts/check-rally.mjs`
- Modify: `src/lib/taxonomy.ts` (PHASES에 `tagline`)
- Modify: `package.json` (`check`에 `check-rally.mjs` 추가)

**Interfaces:**
- Consumes: `currentPhase`, `planItem`, `type Due` (`src/lib/due.ts`), `PHASES`, `PHASE_STEPS`, `stepOf`, `type PhaseId` (`src/lib/taxonomy.ts`)
- Produces:
  - `interface RallyTask { id: string; title: string; short: string; phase: PhaseId; order: number; optional: boolean; due?: Due; deadline?: string; term?: { ja: string; reading: string } }`
  - `interface RallyStep { label: string; tasks: RallyTask[] }`
  - `interface RallyPhase { id: PhaseId; no: number; label: string; tagline: string; href: string; steps: RallyStep[]; tasks: RallyTask[] }`
  - `shortOf(title: string, short?: string): string`
  - `offsetAt(i: number): number`
  - `buildRally(tasks: RallyTask[]): RallyPhase[]`
  - `phaseComplete(phase: RallyPhase, done: ReadonlySet<string>): boolean`
  - `activePhase(phases: RallyPhase[], done: ReadonlySet<string>, arrival: string | null, today: string): PhaseId`
  - `currentTask(phases: RallyPhase[], done: ReadonlySet<string>, arrival: string | null, today: string): RallyTask | undefined`
  - `stampCounts(phases: RallyPhase[], done: ReadonlySet<string>): { done: number; total: number; byPhase: Record<PhaseId, { done: number; total: number }> }`
  - `positionOf(phases: RallyPhase[], id: string): { phase: RallyPhase; index: number } | undefined`
  - `lateLabel(task: RallyTask, done: ReadonlySet<string>, arrival: string | null, today: string): '지남' | '확인' | null`
  - `PHASES[n].tagline: string`

- [ ] **Step 1: 실패하는 검사 작성** — `scripts/check-rally.mjs`

```js
// 스탬프 랠리 지도 계산 검사. 사용법: npm run check
import assert from 'node:assert/strict';
import {
	activePhase,
	buildRally,
	currentTask,
	lateLabel,
	offsetAt,
	phaseComplete,
	positionOf,
	shortOf,
	stampCounts,
} from '../src/lib/rally.ts';

const t = (id, phase, order, extra = {}) => ({ id, title: id, short: id, phase, order, optional: false, ...extra });
const TASKS = [
	t('coe', 'pre-arrival', 10, { due: { kind: 'arrival', days: 0 } }),
	t('army', 'pre-arrival', 5, { optional: true }),
	t('photo', 'arrival-2w', 8),
	t('gas', 'arrival-2w', 9),
	t('tennyu', 'arrival-2w', 10, { due: { kind: 'estimate', days: 14 } }),
	t('bank', 'arrival-2w', 40),
	t('mynumber', 'first-3m', 10),
	t('leave', 'leaving', 10),
];
const phases = buildRally(TASKS);
const done = (...ids) => new Set(ids);
const ALL = done('coe', 'photo', 'gas', 'tennyu', 'bank', 'mynumber', 'leave');
const byId = (id) => TASKS.find((x) => x.id === id);

// 묶기: 구간 5개와 번호, 구간 안은 order 순, 할 일이 없는 단계는 뺀다
assert.deepEqual(phases.map((p) => p.no), [1, 2, 3, 4, 5]);
assert.deepEqual(phases[0].tasks.map((x) => x.id), ['army', 'coe']);
assert.deepEqual(phases[1].steps.map((s) => s.label), ['입주한 날', '전입신고', '휴대폰 → 은행 계좌']);
assert.equal(phases[1].tagline, '집 주소부터 등록하기');
assert.deepEqual(phases[3].tasks, []);

// 지그재그 가로 위치 (반복)
assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(offsetAt), [0, -72, 0, 72, 96, 72, 0]);

// 짧은 이름: short가 있으면 그대로, 없으면 괄호를 빼고 12자까지
assert.equal(shortOf('전입신고 하기 (주소 등록)', '전입신고'), '전입신고');
assert.equal(shortOf('전입신고 하기 (주소 등록)'), '전입신고 하기');
assert.equal(shortOf('재류자격인정증명서(COE) 받고 취업 비자 신청하기'), '재류자격인정증명서 받…');

// 구간 도장: 선택 항목은 빼고 계산, 할 일이 없는 구간은 완료가 아니다
assert.equal(phaseComplete(phases[0], done('coe')), true);
assert.equal(phaseComplete(phases[0], done('army')), false);
assert.equal(phaseComplete(phases[3], done()), false);

// 지금 구간: 입국일이 있으면 입국일 기준 (미래 입국일 → 입국 전, 1년 넘음 → 첫 1년)
assert.equal(activePhase(phases, done(), '2026-11-24', '2026-11-29'), 'arrival-2w');
assert.equal(activePhase(phases, done(), '2026-12-24', '2026-11-29'), 'pre-arrival');
assert.equal(activePhase(phases, done(), '2025-01-01', '2026-11-29'), 'first-1y');
// 입국일이 없으면 선택 아닌 할 일이 남은 첫 구간, 다 끝났으면 마지막 구간
assert.equal(activePhase(phases, done(), null, '2026-11-29'), 'pre-arrival');
assert.equal(activePhase(phases, done('coe'), null, '2026-11-29'), 'arrival-2w');
assert.equal(activePhase(phases, ALL, null, '2026-11-29'), 'leaving');

// 지금 스테이지: 퍼소나 B (입국 6일째, 입주 사진·전기가스 끝, 입국 전 항목은 체크 안 함) → 전입신고
assert.equal(currentTask(phases, done('photo', 'gas'), '2026-11-24', '2026-11-29')?.id, 'tennyu');
// 지금 구간을 다 했으면 다음 구간
assert.equal(currentTask(phases, done('photo', 'gas', 'tennyu', 'bank'), '2026-11-24', '2026-11-29')?.id, 'mynumber');
// 뒤 구간도 다 했으면 앞 구간에 남은 일
assert.equal(currentTask(phases, done('photo', 'gas', 'tennyu', 'bank', 'mynumber', 'leave'), '2026-11-24', '2026-11-29')?.id, 'coe');
// 입국일 없음 + 아무것도 안 함 → 첫 구간의 선택 아닌 첫 할 일
assert.equal(currentTask(phases, done(), null, '2026-11-29')?.id, 'coe');
// 선택 항목만 남으면 지금 스테이지가 없다 (랠리 완주)
assert.equal(currentTask(phases, ALL, null, '2026-11-29'), undefined);
// 저장소에 남은 없는 할 일 id는 영향이 없다
assert.equal(currentTask(phases, done('deleted-task'), null, '2026-11-29')?.id, 'coe');

// 도장 수: 선택 항목도 세고, 없는 할 일 id는 세지 않는다
const c = stampCounts(phases, done('army', 'gas', 'deleted-task'));
assert.equal(c.done, 2);
assert.equal(c.total, 8);
assert.deepEqual(c.byPhase['arrival-2w'], { done: 1, total: 4 });
assert.deepEqual(c.byPhase['first-1y'], { done: 0, total: 0 });

// 위치: 전입신고는 2구간 3번째
const pos = positionOf(phases, 'tennyu');
assert.equal(pos?.phase.no, 2);
assert.equal(pos?.index, 3);
assert.equal(positionOf(phases, 'nope'), undefined);

// 지남 표시: 날짜가 지난 기한만. 입국 전 항목은 '확인', 권장 시기(날짜 근거 없음)는 표시하지 않는다
assert.equal(lateLabel(byId('tennyu'), done(), '2026-11-01', '2026-11-29'), '지남');
assert.equal(lateLabel(byId('tennyu'), done(), '2026-11-24', '2026-11-29'), null);
assert.equal(lateLabel(byId('tennyu'), done('tennyu'), '2026-11-01', '2026-11-29'), null);
assert.equal(lateLabel(byId('tennyu'), done(), null, '2026-11-29'), null);
assert.equal(lateLabel(byId('coe'), done(), '2026-11-24', '2026-11-29'), '확인');
assert.equal(lateLabel(byId('gas'), done(), '2026-11-01', '2026-11-29'), null);

console.log('스탬프 랠리 계산 검사 통과');
```

- [ ] **Step 2: 실패 확인**

Run: `node scripts/check-rally.mjs`
Expected: FAIL — `Cannot find module ... src/lib/rally.ts`

- [ ] **Step 3: taxonomy에 구간 소제목 추가** — `src/lib/taxonomy.ts`의 `PHASES`를 아래로 교체

```ts
export const PHASES = [
	{ id: 'pre-arrival', label: '입국 전', href: '/timeline/pre-arrival/', tagline: '한국에서 미리 끝낼 일' },
	{ id: 'arrival-2w', label: '입국 후 2주 이내', href: '/timeline/arrival-2w/', tagline: '집 주소부터 등록하기' },
	{ id: 'first-3m', label: '첫 3개월', href: '/timeline/first-3m/', tagline: '생활 기반 다지기' },
	{ id: 'first-1y', label: '첫 1년', href: '/timeline/first-1y/', tagline: '세금과 바뀐 정보 챙기기' },
	{ id: 'leaving', label: '귀국할 때', href: '/timeline/leaving/', tagline: '떠나기 전과 돌아온 뒤' },
] as const;
```

- [ ] **Step 4: `src/lib/rally.ts` 작성**

```ts
// 스탬프 랠리 지도: 시기(구간)·단계(구분선)·할 일(스테이지)을 묶고, 지금 스테이지와 도장 수를 계산한다.
// DOM을 쓰지 않는다. 빌드(RallyMap.astro 등)와 브라우저(src/scripts/rally.ts 등)가 같이 쓴다. 검사: scripts/check-rally.mjs
import { currentPhase, planItem, type Due } from './due.ts';
import { PHASES, PHASE_STEPS, stepOf, type PhaseId } from './taxonomy.ts';

export interface RallyTask {
	id: string;
	title: string;
	short: string;
	phase: PhaseId;
	order: number;
	optional: boolean;
	due?: Due;
	deadline?: string;
	term?: { ja: string; reading: string };
}
export interface RallyStep {
	label: string;
	tasks: RallyTask[];
}
export interface RallyPhase {
	id: PhaseId;
	no: number;
	label: string;
	tagline: string;
	href: string;
	steps: RallyStep[];
	tasks: RallyTask[];
}
type Done = ReadonlySet<string>;

/** 노드 아래 짧은 이름. 프론트매터 short가 없으면 괄호를 빼고 12자까지 */
export function shortOf(title: string, short?: string): string {
	if (short) return short;
	const plain = title.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
	return plain.length <= 12 ? plain : `${plain.slice(0, 11)}…`;
}

/** 지그재그 가로 위치(px). 지도 전체에서 순서대로 반복한다 */
const OFFSETS = [0, -72, 0, 72, 96, 72];
export const offsetAt = (i: number) => OFFSETS[i % OFFSETS.length];

export function buildRally(tasks: RallyTask[]): RallyPhase[] {
	return PHASES.map((p, i) => {
		const mine = tasks
			.filter((t) => t.phase === p.id)
			.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title, 'ko'));
		const steps = PHASE_STEPS[p.id]
			.map((s) => ({ label: s.label, tasks: mine.filter((t) => stepOf(p.id, t.order) === s) }))
			.filter((s) => s.tasks.length > 0);
		return { id: p.id, no: i + 1, label: p.label, tagline: p.tagline, href: p.href, steps, tasks: mine };
	});
}

const required = (p: RallyPhase) => p.tasks.filter((t) => !t.optional);

/** 구간 도장: 선택이 아닌 할 일이 모두 도장. 할 일이 없는 구간은 완료가 아니다 */
export function phaseComplete(p: RallyPhase, done: Done): boolean {
	const req = required(p);
	return req.length > 0 && req.every((t) => done.has(t.id));
}

/** 지금 구간: 입국일이 있으면 입국일 기준, 없으면 선택 아닌 할 일이 남은 첫 구간 (다 끝났으면 마지막 구간) */
export function activePhase(phases: RallyPhase[], done: Done, arrival: string | null, today: string): PhaseId {
	if (arrival) return currentPhase(arrival, today) as PhaseId;
	const open = phases.find((p) => required(p).some((t) => !done.has(t.id)));
	return (open ?? phases[phases.length - 1]).id;
}

/** 말풍선이 붙는 스테이지: 지금 구간 → 뒤 구간 → 앞 구간 순서로 도장 없는 선택 아닌 첫 할 일. 없으면 랠리 완주 */
export function currentTask(phases: RallyPhase[], done: Done, arrival: string | null, today: string): RallyTask | undefined {
	const here = phases.findIndex((p) => p.id === activePhase(phases, done, arrival, today));
	const left = (p: RallyPhase) => p.tasks.find((t) => !t.optional && !done.has(t.id));
	for (const p of [...phases.slice(here), ...phases.slice(0, here)]) {
		const t = left(p);
		if (t) return t;
	}
	return undefined;
}

/** 도장 수 (선택 항목 포함). 지도에 없는 id는 세지 않는다 */
export function stampCounts(phases: RallyPhase[], done: Done) {
	const count = (tasks: RallyTask[]) => tasks.filter((t) => done.has(t.id)).length;
	const all = phases.flatMap((p) => p.tasks);
	return {
		done: count(all),
		total: all.length,
		byPhase: Object.fromEntries(phases.map((p) => [p.id, { done: count(p.tasks), total: p.tasks.length }])) as Record<
			PhaseId,
			{ done: number; total: number }
		>,
	};
}

/** 할 일의 구간과 구간 안 순번(1부터) */
export function positionOf(phases: RallyPhase[], id: string): { phase: RallyPhase; index: number } | undefined {
	for (const phase of phases) {
		const i = phase.tasks.findIndex((t) => t.id === id);
		if (i >= 0) return { phase, index: i + 1 };
	}
	return undefined;
}

/** 날짜가 지난 기한 표시. 입국 전 항목은 연체가 아니라 '확인', 이 사이트의 권장 시기는 표시하지 않는다 */
export function lateLabel(t: RallyTask, done: Done, arrival: string | null, today: string): '지남' | '확인' | null {
	if (!arrival || done.has(t.id)) return null;
	const item = planItem({ id: t.id, phase: t.phase, due: t.due }, arrival);
	if (!item.date || item.kind === 'window' || item.date >= today) return null;
	return item.preArrival ? '확인' : '지남';
}
```

- [ ] **Step 5: 검사 통과 확인**

Run: `node scripts/check-rally.mjs`
Expected: `스탬프 랠리 계산 검사 통과`

- [ ] **Step 6: `npm run check`에 연결** — `package.json`의 `check`를 교체

```json
"check": "node scripts/check-content.mjs && node scripts/check-initial-cost.mjs && node scripts/check-due.mjs && node scripts/check-rally.mjs && node scripts/check-glossary.mjs"
```

Run: `npm run check && npm run build`
Expected: 모든 검사 통과, 빌드 성공 (tagline은 아직 화면에 안 쓰임)

- [ ] **Step 7: 커밋**

```bash
git add src/lib/rally.ts scripts/check-rally.mjs src/lib/taxonomy.ts package.json
git commit -m "랠리 지도 계산 규칙(구간·지금 스테이지·도장 수)과 검사 추가

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: 할 일 짧은 이름(`short`) 필드

**Files:**
- Modify: `src/content.config.ts` (tasks 스키마)
- Modify: `src/content/tasks/*.md` 37개 (`short:` 한 줄씩)
- Modify: `CONTRIBUTING.md` (양식에 `short` 줄)

**Interfaces:**
- Produces: tasks 프론트매터 `short?: string` (10자 이하)

- [ ] **Step 1: 스키마에 `short` 추가** — `src/content.config.ts`에서 `title: z.string(),` 다음 줄에

```ts
			// 랠리 지도 노드 아래 짧은 이름 (10자 이하). 없으면 제목에서 괄호를 빼고 줄인다 (src/lib/rally.ts shortOf)
			short: z.string().max(10).optional(),
```

- [ ] **Step 2: 37개 파일에 `short` 넣기** — 아래 스크립트를 그대로 실행 (저장소에 남기지 않는 일회용)

```bash
node --input-type=module <<'EOF'
import { readFileSync, writeFileSync } from 'node:fs';
const SHORT = {
	'bessouhin-shinkoku': '별송품 신고', 'bousai-junbi': '지진·태풍 대비', 'byeongyeok-gugoe-yeohaeng': '국외여행허가',
	'byoin-sagashi': '병원 찾기', 'chintai-keiyaku': '집 계약', 'coe-visa': 'COE·비자', 'dattai-ichijikin': '탈퇴일시금',
	'denki-gas-suido': '전기·가스·수도', 'fuyou-kojo-shinkokusho': '부양공제 신고서', 'ginko-koza': '은행 계좌',
	'ginko-todoke-henko': '은행 정보 변경', 'gomi-bunbetsu': '쓰레기 규칙', 'internet-kaisen': '집 인터넷',
	'jitensha-rule': '자전거 규칙', 'jumin-zei': '주민세', 'kaigai-soukin': '한국 송금', 'kakutei-shinkoku': '확정신고',
	'keitai-keiyaku': '휴대폰 개통', 'kikoku-kankoku-tetsuzuki': '귀국 후 신고', 'kikoku-nihon-tetsuzuki': '출국 전 정리',
	'kinkyu-renraku': '긴급 연락처', 'koyo-hoken-kakunin': '고용보험', 'kr-geojuja-panjeong': '세법상 거주자',
	'kr-geongang-boheom': '건강보험 정지', 'kr-gukmin-yeongeum': '국민연금', 'kr-haeoe-chaeryu-singo': '해외체류 신고',
	'kr-jaeoe-injeungseo': '재외국민 인증서', 'menkyo-kirikae': '면허 바꾸기', 'mynumber-tsuchisho': '마이넘버 통지서',
	'nenmatsu-chosei': '연말정산', 'nyukyo-jotai-kakunin': '방 사진 기록', 'shakai-hoken-kanyu': '건강보험·연금',
	'shataku-kakunin': '사택 확인', 'tennyu-todoke': '전입신고', 'tsukin-teate': '통근 경로 신고',
	'zaigai-kokumin-toroku': '재외국민등록', 'zairyu-card-kuko': '재류카드 받기',
};
for (const [id, short] of Object.entries(SHORT)) {
	const path = `src/content/tasks/${id}.md`;
	const text = readFileSync(path, 'utf8');
	if (/^short:/m.test(text)) continue;
	writeFileSync(path, text.replace(/^(title: .*\r?\n)/m, `$1short: ${short}\n`));
}
console.log(Object.keys(SHORT).length);
EOF
```

Expected 출력: `37`

- [ ] **Step 3: 빠진 파일 없는지 확인**

Run: `grep -L "^short:" src/content/tasks/*.md`
Expected: 출력 없음

- [ ] **Step 4: CONTRIBUTING.md 양식에 한 줄 추가** — `title: 할 일 이름 (무엇을)` 줄 다음에

```markdown
short: 짧은 이름              # 랠리 지도 노드 아래 표시 (10자 이하, 예: 전입신고)
```

- [ ] **Step 5: 빌드·검사**

Run: `npm run build && npm run check`
Expected: 성공 (`short`가 10자를 넘으면 빌드가 실패하므로 여기서 잡힌다)

- [ ] **Step 6: 커밋**

```bash
git add src/content.config.ts src/content/tasks CONTRIBUTING.md
git commit -m "할 일에 랠리 지도용 짧은 이름(short) 추가

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: 랠리 지도 홈 (`/`) — 토큰·도장·지도·첫 방문 안내

**Files:**
- Create: `src/lib/rally-tasks.ts`
- Create: `src/components/StampMark.astro`
- Create: `src/components/RallyMap.astro`
- Create: `src/scripts/rally.ts`
- Modify: `src/styles/custom.css` (파일 끝에 랠리 블록 추가)
- Modify: `src/content/docs/index.mdx`
- Delete: `src/components/Landing.astro`

**Interfaces:**
- Consumes: Task 1의 `buildRally`, `offsetAt`, `shortOf`, `currentTask`, `activePhase`, `lateLabel`, `phaseComplete`, `stampCounts`, `RallyTask`; 기존 `getProgress`, `PROGRESS_EVENT`, `initChecklist` (`src/scripts/checklist.ts`), `getArrival`, `onArrivalChange`, `initArrival` (`src/scripts/arrival.ts`), `BADGE` (`src/scripts/calendar.ts`), `arrivalSummary`, `daysBetween`, `dLabel`, `planItem`, `todayYmd` (`src/lib/due.ts`), `ProgressBar`, `ArrivalInput` 컴포넌트
- Produces:
  - `getRallyTasks(): Promise<RallyTask[]>`, `toJson(v: unknown): string` (`src/lib/rally-tasks.ts`)
  - `<StampMark size? char? sub? date? tilt? label? />` — `sub`/`date`를 넘기면(빈 문자열 포함) `[data-stamp-sub]`/`[data-stamp-date]` span을 그린다. `label=""`이면 장식(aria-hidden)
  - `<RallyMap phase? />`
  - CSS 클래스: `.stamp*`, `.rally*`, `.rally-btn`, `.rally-btn-ghost`, `.rally-card`
  - 토큰: `--jsg-paper`, `--jsg-indigo`, `--jsg-indigo-press`, `--jsg-on-indigo`, `--jsg-hanko`, `--jsg-line`, `--jsg-muted`

- [ ] **Step 1: `src/lib/rally-tasks.ts`**

```ts
// 빌드 때 tasks 컬렉션을 랠리 지도용 데이터로 바꾼다 (astro:content를 쓰므로 검사 스크립트에서는 import하지 않는다).
import { getCollection } from 'astro:content';
import type { Due } from './due.ts';
import { shortOf, type RallyTask } from './rally.ts';

export async function getRallyTasks(): Promise<RallyTask[]> {
	return (await getCollection('tasks')).map((t) => ({
		id: t.id,
		title: t.data.title,
		short: shortOf(t.data.title, t.data.short),
		phase: t.data.phase,
		order: t.data.order,
		optional: t.data.optional,
		due: t.data.due as Due | undefined,
		deadline: t.data.deadline,
		term: t.data.term,
	}));
}

/** <script type="application/json">에 넣을 JSON (</script> 끊김 방지) */
export const toJson = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');
```

- [ ] **Step 2: `src/components/StampMark.astro`**

```astro
---
// 도장(済) 하나. 지도 노드·스테이지·스탬프북·도장 대화상자가 같이 쓴다.
// 사용법: <StampMark size="md" label="" />(장식) · <StampMark size="lg" sub="" date="" label="도장" />(대화상자에서 글자를 채움)
interface Props {
	size?: 'xs' | 'sm' | 'md' | 'lg';
	char?: string;
	sub?: string;
	date?: string;
	tilt?: number;
	label?: string;
}
const { size = 'md', char = '済', sub, date, tilt = -8, label = '완료' } = Astro.props;
---

<span
	class={`stamp stamp-${size}`}
	style={`--tilt:${tilt}deg`}
	role={label ? 'img' : undefined}
	aria-label={label || undefined}
	aria-hidden={label ? undefined : 'true'}
>
	<span class="stamp-char" lang="ja" aria-hidden="true">{char}</span>
	{sub !== undefined && <span class="stamp-sub" lang="ja" aria-hidden="true" data-stamp-sub>{sub}</span>}
	{date !== undefined && <span class="stamp-date" aria-hidden="true" data-stamp-date>{date}</span>}
</span>
```

- [ ] **Step 3: `src/components/RallyMap.astro`**

```astro
---
// 스탬프 랠리 지도. 홈(/)은 5구간 전체, 구간 페이지는 <RallyMap phase="arrival-2w" />로 그 구간만.
// 노드는 빌드 때 모두 그리고, 도장·지금 스테이지·지남 표시는 브라우저에서 칠한다 (src/scripts/rally.ts).
// 계산 규칙: src/lib/rally.ts (검사: scripts/check-rally.mjs)
import ArrivalInput from './ArrivalInput.astro';
import ProgressBar from './ProgressBar.astro';
import StampMark from './StampMark.astro';
import { buildRally, offsetAt } from '../lib/rally';
import { getRallyTasks, toJson } from '../lib/rally-tasks';
import type { PhaseId } from '../lib/taxonomy';

interface Props {
	phase?: PhaseId;
}
const { phase } = Astro.props;
const tasks = await getRallyTasks();
const all = buildRally(tasks);
const phases = all.filter((p) => (phase ? p.id === phase : p.tasks.length > 0));
const full = !phase;
const firstTask = all[0].tasks.find((t) => !t.optional);
let k = 0; // 지그재그 위치는 지도 전체에서 이어진다
---

<div class="rally not-content" data-rally data-full={full ? '' : undefined}>
	{
		full && (
			<section class="rally-intro" data-rally-intro hidden aria-labelledby="rally-intro-title">
				<h2 id="rally-intro-title">입국 전부터 귀국까지, 스테이지를 하나씩</h2>
				<p>일본 회사에 입사해 처음 일본에 오는 분이 할 일 {tasks.length}개를 순서대로 안내해요. 끝낸 일에는 도장을 찍어요.</p>
				<p>입국일을 넣으면 기한이 있는 일의 남은 날짜도 알려 드려요.</p>
				<ArrivalInput id="arrival-intro" showCta={false} />
				{firstTask && <a href={`/tasks/${firstTask.id}/`}>입국일을 몰라도 첫 스테이지부터 시작하기 →</a>}
				<ul class="rally-trust">
					<li>제도·기한은 공식 출처 링크와 함께</li>
					<li>확인하지 못한 내용은 [확인 필요]로 표시</li>
					<li>입국일·도장은 이 브라우저에만 저장</li>
				</ul>
				<button type="button" class="rally-btn-ghost rally-intro-close" data-rally-intro-close>
					안내 닫기
				</button>
			</section>
		)
	}
	{
		full && (
			<div class="rally-top">
				<span class="rally-count">
					<StampMark size="xs" label="" />
					도장 <b data-rally-done>0</b>
					<span class="rally-count-total">/ {tasks.length}</span>
				</span>
				<a class="rally-arrival" href="/my/" data-rally-arrival>
					입국일 넣기
				</a>
			</div>
		)
	}
	<div class="rally-body">
		<ol class="rally-map" aria-label="정착 랠리 지도">
			{
				phases.map((p) => (
					<li class="rally-phase" data-rally-phase={p.id}>
						<div class="rally-banner">
							<p class="rally-banner-no">
								{p.no}구간 · {p.label}
							</p>
							<h2 class="rally-banner-title">{p.tagline}</h2>
							<ProgressBar ids={p.tasks.map((t) => t.id)} label="도장" />
							<a class="rally-banner-list" href={p.href} aria-label={`${p.label} 할 일 목록`}>
								<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
									<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
								</svg>
							</a>
						</div>
						{p.steps.map((s) => (
							<Fragment>
								<p class="rally-step">{s.label}</p>
								<ol class="rally-nodes">
									{s.tasks.map((t) => {
										const n = p.tasks.indexOf(t) + 1;
										return (
											<li
												class="rally-node"
												data-rally-node={t.id}
												data-state="todo"
												data-optional={t.optional ? '' : undefined}
												style={`--x:${offsetAt(k++)}`}
											>
												<a class="rally-node-link" href={`/tasks/${t.id}/`}>
													<span class="rally-dot" aria-hidden="true">
														<span class="rally-dot-num">{t.optional ? '선택' : n}</span>
														<StampMark size="md" label="" tilt={n % 2 ? -8 : 6} />
														<svg class="rally-dot-flag" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
															<path d="M5 21V4M5 4h11l-2 4 2 4H5" />
														</svg>
													</span>
													<span class="rally-node-text">
														<span class="rally-node-short" aria-hidden="true">
															{t.short}
														</span>
														<span class="rally-node-title">
															<span class="sr-only">{n}번째 스테이지, </span>
															{t.title}
															<span class="sr-only">
																, <span data-rally-state>남음</span>
															</span>
														</span>
														<span class="rally-late" data-rally-late hidden />
													</span>
												</a>
											</li>
										);
									})}
								</ol>
							</Fragment>
						))}
						<div class="rally-goal" data-rally-goal={p.id}>
							<span class="rally-goal-empty">
								구간
								<br />
								도장
							</span>
							<StampMark size="sm" label={`${p.label} 완주`} />
						</div>
					</li>
				))
			}
		</ol>
		{
			full && (
				<aside class="rally-side" aria-label="지금 할 일 요약">
					<section class="rally-card" data-rally-now hidden>
						<p class="rally-bubble-meta">
							<span class="rally-card-label">지금 할 스테이지</span>
							<span class="rally-bubble-d" data-b-d />
						</p>
						<p class="rally-bubble-title" data-b-title />
						<p class="rally-bubble-term" data-b-term hidden />
						<span class="due-badge" data-b-badge hidden />
						<a class="rally-btn" data-b-link href="/">
							시작하기
						</a>
					</section>
					<section class="rally-card" data-rally-deadlines-card hidden>
						<h2>이 구간에서 기한이 있는 일</h2>
						<ul class="rally-deadlines" data-rally-deadlines />
					</section>
					<a class="rally-card rally-card-link" href="/stamps/">
						<strong>스탬프북</strong>
						<span>
							도장 <b data-rally-done>0</b>개 · 이미지로 공유하기
						</span>
					</a>
				</aside>
			)
		}
	</div>
	{
		full && (
			<section class="rally-card" data-rally-finish hidden>
				<h2>랠리 완주!</h2>
				<p>선택 항목을 빼고 모든 스테이지에 도장을 받았어요.</p>
				<a class="rally-btn" href="/stamps/">
					스탬프북 보기
				</a>
			</section>
		)
	}
	<div class="rally-bubble" data-rally-bubble hidden>
		<p class="rally-bubble-meta">
			<span class="due-badge" data-b-badge hidden></span>
			<span class="rally-bubble-d" data-b-d></span>
		</p>
		<p class="rally-bubble-title" data-b-title></p>
		<p class="rally-bubble-term" data-b-term hidden></p>
		<a class="rally-btn" data-b-link href="/">시작하기</a>
	</div>
	<script type="application/json" data-rally-data set:html={toJson(tasks)} />
</div>

<script>
	import { initArrival } from '../scripts/arrival';
	import { initChecklist } from '../scripts/checklist';
	import { initRally } from '../scripts/rally';
	initChecklist();
	initArrival();
	initRally();
</script>
```

- [ ] **Step 4: `src/scripts/rally.ts`**

```ts
// 랠리 지도(RallyMap.astro)를 체크·입국일 상태로 칠한다: 도장, 지금 스테이지 말풍선, 지남 표시, 구간 도장, 도장 수, 첫 방문 안내.
import { arrivalSummary, daysBetween, dLabel, planItem, todayYmd } from '../lib/due';
import { activePhase, buildRally, currentTask, lateLabel, phaseComplete, stampCounts, type RallyTask } from '../lib/rally';
import { getArrival, onArrivalChange } from './arrival';
import { BADGE } from './calendar';
import { getProgress, PROGRESS_EVENT } from './checklist';

const INTRO_KEY = 'jsg:intro-dismissed:v1';
let introClosed = false; // 저장소를 못 쓸 때 이번 방문 동안만

function introDismissed() {
	try {
		return introClosed || localStorage.getItem(INTRO_KEY) === '1';
	} catch {
		return introClosed;
	}
}

function dismissIntro() {
	introClosed = true;
	try {
		localStorage.setItem(INTRO_KEY, '1');
	} catch {
		/* 이번 방문 동안만 닫힌다 */
	}
}

const STATE_TEXT = { done: '도장 받음', now: '지금 할 일', todo: '남음' } as const;

/** 말풍선·오른쪽 카드의 [data-b-*] 칸을 할 일로 채운다 */
function fillTask(el: Element, t: RallyTask, arrival: string | null, today: string) {
	const q = <T extends HTMLElement = HTMLElement>(s: string) => el.querySelector<T>(s)!;
	const item = arrival ? planItem({ id: t.id, phase: t.phase, due: t.due }, arrival) : null;
	const badge = item ? BADGE[item.kind] : undefined;
	q('[data-b-badge]').hidden = !badge;
	q('[data-b-badge]').textContent = badge ?? '';
	q('[data-b-d]').textContent = item?.date ? dLabel(daysBetween(today, item.date)) : '';
	q('[data-b-title]').textContent = t.title;
	q('[data-b-term]').hidden = !t.term;
	q('[data-b-term]').textContent = t.term ? `${t.term.ja}(${t.term.reading})` : '';
	q<HTMLAnchorElement>('[data-b-link]').href = `/tasks/${t.id}/`;
}

export function initRally() {
	const root = document.querySelector<HTMLElement>('[data-rally]');
	if (!root) return;
	const tasks = JSON.parse(root.querySelector('[data-rally-data]')?.textContent ?? '[]') as RallyTask[];
	const phases = buildRally(tasks);
	const byId = new Map(tasks.map((t) => [t.id, t]));
	const bubble = root.querySelector<HTMLElement>('[data-rally-bubble]')!;
	const intro = root.querySelector<HTMLElement>('[data-rally-intro]');
	const full = root.dataset.full !== undefined;
	let scrolled = false;

	function render() {
		const progress = getProgress();
		const done = new Set(Object.keys(progress).filter((k) => progress[k] && byId.has(k)));
		const arrival = getArrival();
		const today = todayYmd();
		const now = currentTask(phases, done, arrival, today);
		const counts = stampCounts(phases, done);

		root.querySelectorAll<HTMLElement>('[data-rally-node]').forEach((li) => {
			const t = byId.get(li.dataset.rallyNode!)!;
			const state = done.has(t.id) ? 'done' : now?.id === t.id ? 'now' : 'todo';
			li.dataset.state = state;
			li.querySelector('[data-rally-state]')!.textContent = STATE_TEXT[state];
			const late = li.querySelector<HTMLElement>('[data-rally-late]')!;
			const label = lateLabel(t, done, arrival, today);
			late.hidden = !label;
			late.textContent = label ?? '';
		});

		// 말풍선은 하나뿐이라 지금 스테이지 노드 안으로 옮긴다 (구간 페이지에서는 다른 구간이면 숨김)
		const host = now ? root.querySelector<HTMLElement>(`[data-rally-node="${now.id}"]`) : null;
		bubble.hidden = !host;
		if (host && now) {
			host.append(bubble);
			fillTask(bubble, now, arrival, today);
		}

		root.querySelectorAll<HTMLElement>('[data-rally-goal]').forEach((g) => {
			g.dataset.complete = String(phaseComplete(phases.find((p) => p.id === g.dataset.rallyGoal)!, done));
		});
		root.querySelectorAll('[data-rally-done]').forEach((el) => (el.textContent = String(counts.done)));
		const finish = root.querySelector<HTMLElement>('[data-rally-finish]');
		if (finish) finish.hidden = Boolean(now);
		const chip = root.querySelector<HTMLElement>('[data-rally-arrival]');
		if (chip) chip.textContent = arrival ? arrivalSummary(arrival, today) : '입국일 넣기';

		const nowCard = root.querySelector<HTMLElement>('[data-rally-now]');
		if (nowCard) {
			nowCard.hidden = !now;
			if (now) fillTask(nowCard, now, arrival, today);
		}
		const list = root.querySelector<HTMLElement>('[data-rally-deadlines]');
		if (list) {
			const here = phases.find((p) => p.id === activePhase(phases, done, arrival, today))!;
			const rows = here.tasks.filter((t) => !done.has(t.id) && t.due && t.due.kind !== 'none');
			list.replaceChildren(
				...rows.map((t) => {
					const li = document.createElement('li');
					const name = document.createElement('span');
					const when = document.createElement('span');
					name.textContent = t.short;
					when.textContent = t.deadline ?? '';
					li.append(name, when);
					return li;
				}),
			);
			root.querySelector<HTMLElement>('[data-rally-deadlines-card]')!.hidden = rows.length === 0;
		}

		// 첫 방문(입국일·도장 없음)에만 안내. /?intro면 항상 보인다
		if (intro) {
			const forced = new URLSearchParams(location.search).has('intro');
			intro.hidden = !forced && (introDismissed() || Boolean(arrival) || done.size > 0);
		}

		// 처음 그릴 때 한 번, 지금 스테이지를 화면 가운데로 (안내가 보이면 안내부터 읽게 둔다)
		if (full && !scrolled && host && (!intro || intro.hidden)) {
			scrolled = true;
			host.scrollIntoView({ block: 'center' });
		}
	}

	root.querySelector('[data-rally-intro-close]')?.addEventListener('click', () => {
		dismissIntro();
		render();
	});
	render();
	document.addEventListener(PROGRESS_EVENT, render);
	onArrivalChange(render);
}
```

- [ ] **Step 5: CSS 추가** — `src/styles/custom.css` 파일 끝에 붙인다

```css
/* ── 스탬프 랠리 (지도·도장·스테이지·스탬프북) ─────────────
 * 설계: docs/superpowers/specs/2026-12-08-stamp-rally-redesign-design.md 8장
 * :root가 다크, [data-theme='light']가 라이트 (파일 맨 위 설명 참고)
 */
:root {
	--jsg-paper: #16181c;
	--jsg-indigo: #8fb0e0;
	--jsg-indigo-press: #5f7fae;
	--jsg-on-indigo: #10213a;
	--jsg-hanko: #e0675c;
	--jsg-line: var(--sl-color-gray-5);
	--jsg-muted: var(--sl-color-gray-3);
}
:root[data-theme='light'] {
	--jsg-paper: #f6f4ee;
	--jsg-indigo: #213f6b;
	--jsg-indigo-press: #142a4b;
	--jsg-on-indigo: #ffffff;
	--jsg-hanko: #c8372d;
	--jsg-line: #e2ded4;
	--jsg-muted: #6b6f76;
}
.rally [hidden],
.task-page [hidden],
.book [hidden],
.stamp-dialog [hidden] {
	display: none !important;
}

.stamp {
	--s: 4rem;
	display: inline-flex;
	flex: none;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	width: var(--s);
	height: var(--s);
	border: max(1.5px, calc(var(--s) * 0.05)) solid var(--jsg-hanko);
	border-radius: 50%;
	box-sizing: border-box;
	box-shadow:
		inset 0 0 0 calc(var(--s) * 0.04) var(--sl-color-bg),
		inset 0 0 0 calc(var(--s) * 0.065) var(--jsg-hanko);
	background: var(--sl-color-bg);
	color: var(--jsg-hanko);
	font-family: var(--font-ja);
	line-height: 1.1;
	transform: rotate(var(--tilt, -8deg));
}
.stamp-xs {
	--s: 1.25rem;
	box-shadow: none;
}
.stamp-sm {
	--s: 3rem;
}
.stamp-md {
	--s: 4rem;
}
.stamp-lg {
	--s: 11rem;
}
.stamp-char {
	font-size: calc(var(--s) * 0.42);
	font-weight: 700;
}
.stamp-sub {
	font-size: calc(var(--s) * 0.1);
	letter-spacing: 0.1em;
}
.stamp-date {
	font-family: var(--sl-font);
	font-size: calc(var(--s) * 0.07);
	font-weight: 700;
}

.rally-btn,
.rally-btn-ghost {
	display: block;
	min-height: 2.75rem;
	padding: 0.75rem 1rem;
	border-radius: 0.75rem;
	font: inherit;
	font-weight: 700;
	text-align: center;
	text-decoration: none;
	cursor: pointer;
}
.rally-btn {
	border: 0;
	background: var(--jsg-indigo);
	color: var(--jsg-on-indigo);
	box-shadow: 0 4px 0 var(--jsg-indigo-press);
}
.rally-btn:active {
	transform: translateY(4px);
	box-shadow: none;
}
.rally-btn-ghost {
	border: 2px solid var(--jsg-line);
	background: var(--sl-color-bg);
	color: var(--sl-color-text-accent);
}
.rally-btn:focus-visible,
.rally-btn-ghost:focus-visible {
	outline: 2px solid var(--sl-color-text-accent);
	outline-offset: 3px;
}

.rally {
	display: grid;
	gap: 1rem;
}
.rally-card,
.rally-intro {
	display: grid;
	gap: 0.75rem;
	padding: 1.25rem;
	border: 2px solid var(--jsg-line);
	border-radius: 1rem;
	background: var(--sl-color-bg);
}
.rally-card h2,
.rally-intro h2 {
	margin: 0;
	font-size: var(--sl-text-lg);
}
.rally-card p,
.rally-intro p {
	margin: 0;
}
.rally-card-link {
	color: inherit;
	text-decoration: none;
}
.rally-card-label {
	font-size: var(--sl-text-sm);
	font-weight: 700;
	color: var(--sl-color-text-accent);
}
.rally-trust {
	margin: 0;
	padding-left: 1.1rem;
	font-size: var(--sl-text-sm);
	color: var(--jsg-muted);
}
.rally-intro-close {
	justify-self: end;
}
.rally-top {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 1rem;
	font-weight: 700;
}
.rally-count {
	display: inline-flex;
	align-items: center;
	gap: 0.5rem;
}
.rally-count-total {
	font-weight: 500;
	color: var(--jsg-muted);
}
.rally-arrival {
	font-size: var(--sl-text-sm);
	color: var(--jsg-muted);
}
.rally-body {
	display: grid;
	gap: 1.5rem;
	align-items: start;
}
.rally-side {
	display: none;
}
@media (min-width: 72rem) {
	.rally-body:has(.rally-side) {
		grid-template-columns: minmax(0, 1fr) 17rem;
	}
	.rally-side {
		position: sticky;
		top: calc(var(--sl-nav-height) + 1rem);
		display: grid;
		gap: 1rem;
	}
}
.rally-deadlines {
	display: grid;
	gap: 0.5rem;
	margin: 0;
	padding: 0;
	list-style: none;
	font-size: var(--sl-text-sm);
}
.rally-deadlines li {
	display: flex;
	justify-content: space-between;
	gap: 0.75rem;
}
.rally-deadlines span:last-child {
	color: var(--jsg-muted);
	text-align: right;
}

.rally-map,
.rally-nodes {
	margin: 0;
	padding: 0;
	list-style: none;
}
.rally-phase {
	display: grid;
	gap: 0.875rem;
	padding-bottom: 2rem;
}
.rally-banner {
	position: sticky;
	top: calc(var(--sl-nav-height) + 0.5rem);
	z-index: 2;
	display: grid;
	grid-template-columns: minmax(0, 1fr) auto;
	gap: 0.25rem 0.75rem;
	align-items: start;
	padding: 1rem;
	border-radius: 1rem;
	background: var(--jsg-indigo);
	color: var(--jsg-on-indigo);
}
.rally-banner-no {
	margin: 0;
	font-size: var(--sl-text-sm);
	opacity: 0.8;
}
.rally-banner-title {
	margin: 0;
	font-size: var(--sl-text-lg);
	line-height: 1.35;
	color: inherit;
}
.rally-banner .progress {
	grid-column: 1 / -1;
}
.rally-banner .progress-text {
	color: inherit;
}
.rally-banner .progress-track {
	background: color-mix(in srgb, currentColor 20%, transparent);
}
.rally-banner .progress-fill {
	background: currentColor;
}
.rally-banner-list {
	grid-row: 1 / 3;
	grid-column: 2;
	display: grid;
	place-items: center;
	width: 2.75rem;
	height: 2.75rem;
	border-radius: 0.75rem;
	background: color-mix(in srgb, currentColor 14%, transparent);
	color: inherit;
}
.rally-banner-list svg {
	width: 1.375rem;
	height: 1.375rem;
}
.rally-step {
	display: flex;
	align-items: center;
	gap: 0.625rem;
	margin: 0.5rem 0 0;
	font-size: var(--sl-text-sm);
	color: var(--jsg-muted);
}
.rally-step::before,
.rally-step::after {
	content: '';
	flex: 1;
	height: 1px;
	background: var(--jsg-line);
}
.rally-nodes {
	display: grid;
	gap: 1rem;
	justify-items: center;
}
.rally-node {
	display: grid;
	justify-items: center;
	gap: 0.5rem;
	transform: translateX(calc(var(--x) * 1px));
}
.rally-node-link {
	display: grid;
	justify-items: center;
	gap: 0.375rem;
	min-width: 4rem;
	color: inherit;
	text-decoration: none;
}
.rally-node-text {
	display: grid;
	justify-items: center;
	gap: 0.125rem;
}
.rally-dot {
	display: grid;
	place-items: center;
	width: 4rem;
	height: 4rem;
	border: 2px solid var(--jsg-line);
	border-radius: 50%;
	box-sizing: border-box;
	box-shadow: 0 5px 0 var(--jsg-line);
	background: var(--sl-color-bg);
	font-weight: 700;
	color: var(--jsg-muted);
}
.rally-dot > * {
	grid-area: 1 / 1;
}
.rally-dot .stamp,
.rally-dot-flag {
	display: none;
}
.rally-node[data-optional] .rally-dot-num {
	font-size: var(--sl-text-xs);
}
.rally-node[data-state='done'] .rally-dot {
	border: 0;
	box-shadow: none;
	background: none;
}
.rally-node[data-state='done'] .rally-dot .stamp {
	display: inline-flex;
}
.rally-node[data-state='done'] .rally-dot-num,
.rally-node[data-state='now'] .rally-dot-num {
	display: none;
}
.rally-node[data-state='now'] .rally-dot {
	width: 4.75rem;
	height: 4.75rem;
	border: 0;
	background: var(--jsg-indigo);
	color: var(--jsg-on-indigo);
	box-shadow:
		0 6px 0 var(--jsg-indigo-press),
		0 0 0 6px var(--sl-color-bg),
		0 0 0 9px color-mix(in srgb, var(--jsg-indigo) 30%, transparent);
}
.rally-node[data-state='now'] .rally-dot-flag {
	display: block;
	width: 1.875rem;
	height: 1.875rem;
}
.rally-node-link:focus-visible {
	outline: none;
}
.rally-node-link:focus-visible .rally-dot {
	outline: 2px solid var(--sl-color-text-accent);
	outline-offset: 4px;
}
.rally-node-short {
	font-size: var(--sl-text-xs);
	color: var(--jsg-muted);
}
/* 좁은 화면: 전체 제목은 화면 낭독기에만 (.sr-only와 같은 방식) */
.rally-node-title {
	position: absolute;
	width: 1px;
	height: 1px;
	overflow: hidden;
	clip-path: inset(50%);
	white-space: nowrap;
}
.rally-late {
	font-size: var(--sl-text-xs);
	font-weight: 700;
	color: var(--c-overdue);
}
.rally-bubble {
	position: relative;
	order: -1;
	display: grid;
	gap: 0.375rem;
	width: min(17rem, calc(100vw - 3rem));
	padding: 0.875rem;
	border: 2px solid var(--jsg-line);
	border-radius: 1rem;
	background: var(--sl-color-bg);
	/* 노드의 지그재그 이동을 되돌려 말풍선은 항상 가운데 (좁은 화면에서 밖으로 나가지 않게) */
	transform: translateX(calc(var(--x) * -1px));
}
.rally-bubble::after {
	content: '';
	position: absolute;
	bottom: -9px;
	left: calc(50% + var(--x) * 1px);
	width: 14px;
	height: 14px;
	border: solid var(--jsg-line);
	border-width: 0 2px 2px 0;
	background: var(--sl-color-bg);
	transform: translateX(-50%) rotate(45deg);
}
.rally-bubble-meta {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 0.5rem;
	margin: 0;
}
.rally-bubble-d {
	font-weight: 900;
	color: var(--jsg-hanko);
}
.rally-bubble-title {
	margin: 0;
	font-size: var(--sl-text-lg);
	font-weight: 700;
}
.rally-bubble-term {
	margin: 0;
	font-size: var(--sl-text-sm);
	color: var(--jsg-muted);
}
.rally-goal {
	display: grid;
	justify-items: center;
	padding-top: 0.5rem;
}
.rally-goal-empty {
	display: grid;
	place-items: center;
	width: 4.5rem;
	height: 4.5rem;
	border: 2px dashed var(--jsg-line);
	border-radius: 50%;
	box-sizing: border-box;
	font-size: var(--sl-text-xs);
	line-height: 1.3;
	text-align: center;
	color: var(--jsg-muted);
}
.rally-goal .stamp,
.rally-goal[data-complete='true'] .rally-goal-empty {
	display: none;
}
.rally-goal[data-complete='true'] .stamp {
	display: inline-flex;
}
.rally-list > summary {
	cursor: pointer;
	font-weight: 700;
}
@media (min-width: 50rem) {
	.rally-nodes {
		justify-items: start;
	}
	.rally-node {
		justify-items: start;
		margin-left: calc((var(--x) + 96) * 0.4px);
		transform: none;
	}
	.rally-node-link {
		display: flex;
		align-items: center;
		gap: 1rem;
	}
	.rally-node-text {
		justify-items: start;
	}
	.rally-node-short {
		display: none;
	}
	.rally-node-title {
		position: static;
		width: auto;
		height: auto;
		overflow: visible;
		clip-path: none;
		white-space: normal;
		font-weight: 500;
	}
	.rally-node[data-state='now'] .rally-node-title {
		font-weight: 700;
	}
	.rally-bubble {
		transform: none;
	}
	.rally-bubble::after {
		left: 2rem;
	}
}
```

- [ ] **Step 6: 홈 교체** — `src/content/docs/index.mdx` 전체를 아래로

```mdx
---
title: 일본 정착 기초 가이드
description: 일본 회사에 입사해 처음 일본에 오는 한국인을 위한 정착 스탬프 랠리. 입국 전부터 귀국까지 할 일을 순서대로 안내하고, 끝낸 일에는 도장을 찍습니다.
lastVerified: 2026-10-01
tableOfContents: false
prev: false
next: false
---

import RallyMap from '../../components/RallyMap.astro';

<RallyMap />

<details class="home-howto">
<summary>이 가이드를 쓰는 방법</summary>

1. 지도에서 말풍선이 붙은 스테이지부터 시작하세요. 끝내면 **완료하고 도장 받기**를 누릅니다.
2. 스테이지를 누르면 **어디서 / 언제까지 / 준비물 / 놓치기 쉬운 점**이 나옵니다.
3. 일본어 원어는 `転入届(덴뉴토도케)`처럼 한글 독음과 함께 적었습니다. 창구에서 그대로 보여 주거나 읽으면 됩니다.
4. 노란 <span class="verify-badge">확인 필요</span> 표시는 아직 공식 출처로 확인하지 못한 내용입니다. 반드시 해당 기관에 직접 확인하세요.

제도와 금액은 바뀔 수 있습니다. 이 사이트는 일반적인 안내이며, 최종 판단은 각 페이지에 연결한 공식 기관 안내를 따르세요. 자세한 원칙은 [이 사이트에 대해](/about/)를 참고하세요.

</details>
```

- [ ] **Step 7: Landing 삭제와 남은 참조 확인**

```bash
git rm src/components/Landing.astro
grep -rn "Landing" src
```

Expected: grep 출력 없음. 그다음 `grep -n "\.landing" src/styles/custom.css`로 나온 `.landing`, `.landing-trust`, `.landing-grid`, `.landing-card*` 규칙 블록을 지운다 (Landing만 쓰던 클래스).

- [ ] **Step 8: 빌드·검사·화면 확인**

Run: `npm run build && npm run check`
Expected: 성공

Run: `npx astro dev --background` 후 `http://localhost:4321/`를 390px 폭으로 연다.
Expected:
- localStorage가 비었으면 첫 방문 안내 카드가 보이고, "안내 닫기"를 누르면 사라진 뒤 새로고침해도 다시 안 보인다
- 1구간 배너 아래 노드가 지그재그로 놓이고, 첫 노드(국외여행허가, "선택")가 아닌 COE·비자 노드에 말풍선과 "시작하기"가 붙는다
- 개발자 도구에서 `localStorage.setItem('jsg:progress:v1','{"coe-visa":true}')` 후 새로고침 → COE·비자 노드가 済 도장, 도장 수 1
- 1280px 폭: 노드 옆에 전체 제목, 오른쪽 패널은 72rem 미만이라 숨김. 1440px 폭에서 오른쪽 패널이 보인다
- 라이트·다크 전환에서 배너·도장 색이 읽힌다

`npx astro dev stop`으로 끈다.

- [ ] **Step 9: 커밋**

```bash
git add src/lib/rally-tasks.ts src/components/StampMark.astro src/components/RallyMap.astro src/scripts/rally.ts src/styles/custom.css src/content/docs/index.mdx
git commit -m "홈을 스탬프 랠리 지도로 교체하고 첫 방문 안내 추가

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: 구간 페이지와 구간 개요

**Files:**
- Modify: `src/content/docs/timeline/pre-arrival.mdx`, `arrival-2w.mdx`, `first-3m.mdx`, `first-1y.mdx`, `leaving.mdx`
- Modify: `src/components/PhaseFlow.astro`

**Interfaces:**
- Consumes: Task 3의 `<RallyMap phase />`, 기존 `<TaskList phase progressLabel />`

- [ ] **Step 1: 시기 페이지 5개에서 목록을 지도로** — 각 파일에서 `<TaskList ... />` 한 줄을 아래 형식으로 바꾸고, `import TaskList` 다음 줄에 `import RallyMap from '../../../components/RallyMap.astro';`를 추가한다. `phase`·`progressLabel` 값은 파일에 있던 그대로 쓴다. 예 (`arrival-2w.mdx`):

```mdx
<RallyMap phase="arrival-2w" />

<details class="rally-list">
<summary>목록으로 보기</summary>

<TaskList phase="arrival-2w" progressLabel="2주 이내 할 일" />

</details>
```

나머지 4개 파일의 바꿀 값:
- `pre-arrival.mdx`: `phase="pre-arrival"`, `progressLabel="입국 전 할 일"`
- `first-3m.mdx`: `phase="first-3m"`, `progressLabel="이 시기의 할 일"`
- `first-1y.mdx`: `phase="first-1y"`, `progressLabel="이 시기의 할 일"`
- `leaving.mdx`: `phase="leaving"`, `progressLabel="귀국할 때 할 일"`

- [ ] **Step 2: PhaseFlow를 구간 카드로** — `src/components/PhaseFlow.astro`에서
  - `PHASES.map((p) => {` → `PHASES.map((p, i) => {`
  - `<span class="home-phase-label">{p.label}</span>` → `<span class="home-phase-label">{i + 1}구간 · {p.label}</span>`
  - 그 `<span class="home-phase-head">` 닫는 태그 바로 다음 줄에 `<span class="home-phase-when">{p.tagline}</span>` 추가
  - `<div class="home-flow-foot">…</div>` 블록 전체 삭제 (초기화 버튼은 Task 6에서 스탬프북으로 옮긴다)

- [ ] **Step 3: 빌드·화면 확인**

Run: `npm run build && npm run check`
Expected: 성공

`/timeline/arrival-2w/`를 390px로 연다. Expected: 소개 문단 → 2구간 지도(배너, ① 입주한 날 …) → "목록으로 보기"를 열면 기존 체크리스트. 목록에서 체크하면 지도 노드가 바로 도장으로 바뀐다 (같은 `PROGRESS_EVENT`). `/timeline/`에서 "2구간 · 입국 후 2주 이내 / 집 주소부터 등록하기"가 보인다.

- [ ] **Step 4: 커밋**

```bash
git add src/content/docs/timeline src/components/PhaseFlow.astro
git commit -m "시기 페이지를 구간 지도로 바꾸고 기존 목록은 접기로 남김

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: 스테이지형 할 일 페이지 + 도장 획득 대화상자

**Files:**
- Modify: `src/scripts/checklist.ts` (`markDone` 추가)
- Create: `src/components/StampDialog.astro`
- Create: `src/scripts/stage.ts`
- Modify: `src/pages/tasks/[id].astro`
- Modify: `src/scripts/task-next.ts` (문구 '내 일정 보기' → '마감 일정 보기')
- Modify: `src/styles/custom.css` (끝에 스테이지·대화상자 블록)

**Interfaces:**
- Consumes: Task 1 `buildRally`, `positionOf`, `phaseComplete`, `stampCounts`, `RallyTask`; Task 3 `getRallyTasks`, `toJson`, `StampMark`, `.rally-btn*`; 기존 `nextTask` (`src/lib/taxonomy.ts`), `getArrival`, `onArrivalChange`, `getProgress`, `PROGRESS_EVENT`, `planItem`, `daysBetween`, `dLabel`, `todayYmd`, `toDots`
- Produces: `markDone(id: string, on: boolean): void` (`checklist.ts`), `initStage(id: string, tasks: RallyTask[]): void` (`stage.ts`), `<StampDialog />`

- [ ] **Step 1: `markDone` 추가** — `src/scripts/checklist.ts`에서 `export const syncChecklist = render;` 줄 다음에 추가

```ts
/** 체크박스가 아닌 곳(도장 받기 버튼 등)에서 완료를 표시하거나 취소한다. 저장·다시 그리기는 체크박스와 같다. */
export function markDone(id: string, on: boolean) {
	if (on) progress[id] = true;
	else delete progress[id];
	save(progress);
	render();
}
```

그리고 `initChecklist`의 `change` 처리 안에서 아래 4줄을

```ts
		if (input.checked) progress[id] = true;
		else delete progress[id];
		save(progress);
		render();
```

다음 한 줄로 바꾼다.

```ts
		markDone(id, input.checked);
```

Run: `npm run check`
Expected: 통과 (`parseProgress` 검사 포함)

- [ ] **Step 2: `src/components/StampDialog.astro`**

```astro
---
// 도장 획득 화면. 할 일 페이지의 "완료하고 도장 받기"가 연다 (src/scripts/stage.ts가 글자를 채운다).
import StampMark from './StampMark.astro';
---

<dialog class="stamp-dialog" data-stamp-dialog aria-labelledby="stamp-dialog-title">
	<div class="stamp-dialog-mark">
		<StampMark size="lg" sub="" date="" label="도장" tilt={-10} />
	</div>
	<h2 id="stamp-dialog-title" tabindex="-1" data-sd-title>도장을 찍었어요</h2>
	<p class="stamp-dialog-note" data-sd-note hidden></p>
	<dl class="stamp-dialog-stats">
		<div>
			<dt data-sd-phase-label>이번 구간</dt>
			<dd data-sd-phase></dd>
		</div>
		<div>
			<dt>전체 도장</dt>
			<dd data-sd-all></dd>
		</div>
	</dl>
	<a class="stamp-dialog-next" data-sd-next href="/">
		<span class="stamp-dialog-next-label">다음 스테이지</span>
		<span data-sd-next-title></span>
	</a>
	<div class="stamp-dialog-actions">
		<a class="rally-btn" data-sd-continue href="/">계속하기</a>
		<a class="rally-btn-ghost" href="/stamps/">스탬프북에서 보기</a>
		<button type="button" class="rally-btn-ghost" data-sd-close>닫기</button>
	</div>
</dialog>
```

- [ ] **Step 3: `src/scripts/stage.ts`**

```ts
// 할 일 페이지(스테이지): 진행 칸 표시, 아래 고정 버튼, 도장 받기·취소, 도장 획득 대화상자.
import { daysBetween, dLabel, planItem, todayYmd, toDots } from '../lib/due';
import { buildRally, phaseComplete, stampCounts, type RallyTask } from '../lib/rally';
import { nextTask } from '../lib/taxonomy';
import { getArrival, onArrivalChange } from './arrival';
import { getProgress, markDone, PROGRESS_EVENT } from './checklist';

export function initStage(id: string, tasks: RallyTask[]) {
	const phases = buildRally(tasks);
	const me = tasks.find((t) => t.id === id)!;
	const phase = phases.find((p) => p.id === me.phase)!;
	const doneSet = () => {
		const p = getProgress();
		return new Set(Object.keys(p).filter((k) => p[k]));
	};
	const dueItem = () => {
		const arrival = getArrival();
		return arrival ? planItem({ id, phase: me.phase, due: me.due }, arrival) : null;
	};

	const links = [...document.querySelectorAll<HTMLAnchorElement>('[data-stage-link]')];
	const sections = links.map((a) => document.getElementById(a.hash.slice(1))!);
	const nextLink = document.querySelector<HTMLAnchorElement>('[data-stage-next]')!;
	const finalBtn = document.querySelector<HTMLElement>('[data-stage-final]')!;
	let step = 0;

	function paint() {
		const done = doneSet().has(id);
		links.forEach((a, j) => {
			a.toggleAttribute('data-on', j <= step);
			if (j === step) a.setAttribute('aria-current', 'step');
			else a.removeAttribute('aria-current');
		});
		const after = links[step + 1];
		nextLink.hidden = !after;
		if (after) {
			nextLink.href = after.hash;
			nextLink.textContent = `다음: ${after.textContent!.trim()}`;
		}
		// 아래 고정 도장 버튼은 마지막 구역에서만, 이미 도장이면 숨김
		finalBtn.hidden = Boolean(after) || done;
		document.querySelectorAll<HTMLElement>('[data-stamp-btn]:not([data-stage-final])').forEach((b) => (b.hidden = done));
		document.querySelectorAll<HTMLElement>('[data-stamp-done]').forEach((b) => (b.hidden = !done));
		const item = dueItem();
		document.querySelector('[data-stage-d]')!.textContent =
			item?.date && !done ? dLabel(daysBetween(todayYmd(), item.date)) : '';
	}

	// 화면 가운데쯤 들어온 구역의 칸을 켠다
	const io = new IntersectionObserver(
		(entries) => {
			for (const e of entries) {
				if (!e.isIntersecting) continue;
				step = sections.indexOf(e.target as HTMLElement);
				paint();
			}
		},
		{ rootMargin: '-40% 0px -55% 0px' },
	);
	sections.forEach((s) => io.observe(s));

	const dialog = document.querySelector<HTMLDialogElement>('[data-stamp-dialog]')!;
	const $ = <T extends HTMLElement = HTMLElement>(s: string) => dialog.querySelector<T>(s)!;

	function openDialog() {
		const done = doneSet();
		const counts = stampCounts(phases, done);
		const today = todayYmd();
		// 이 도장으로 구간이 끝났으면 큰 도장을 구간 도장으로 바꿔 보여 준다
		const complete = phaseComplete(phase, done);
		$('[data-stamp-sub]').textContent = complete ? `${phase.no}구간 완주` : (me.term?.ja ?? phase.label);
		$('[data-stamp-date]').textContent = toDots(today);
		$('[data-sd-title]').textContent = complete ? `${phase.no}구간을 완주했어요` : `${me.short} 도장을 찍었어요`;
		const item = dueItem();
		const left = item?.date && item.kind !== 'window' ? daysBetween(today, item.date) : 0;
		$('[data-sd-note]').hidden = left <= 0;
		$('[data-sd-note]').textContent = left > 0 ? `기한 ${left}일을 남기고 끝냈어요.` : '';
		$('[data-sd-phase-label]').textContent = `${phase.no}구간`;
		$('[data-sd-phase]').textContent = `${counts.byPhase[phase.id].done} / ${counts.byPhase[phase.id].total}`;
		$('[data-sd-all]').textContent = `${counts.done} / ${counts.total}`;
		const nx = nextTask(tasks, id, done);
		$('[data-sd-next]').hidden = !nx;
		if (nx) {
			$('[data-sd-next-title]').textContent = nx.title;
			$<HTMLAnchorElement>('[data-sd-next]').href = `/tasks/${nx.id}/`;
		}
		$<HTMLAnchorElement>('[data-sd-continue]').href = nx ? `/tasks/${nx.id}/` : '/stamps/';
		dialog.showModal();
		$('[data-sd-title]').focus();
	}

	document.addEventListener('click', (e) => {
		const target = e.target as HTMLElement;
		if (target.closest('[data-stamp-btn]')) {
			markDone(id, true);
			openDialog();
		} else if (target.closest('[data-stamp-undo]')) {
			markDone(id, false);
		}
	});
	$('[data-sd-close]').addEventListener('click', () => dialog.close());
	// 닫히면 도장 받기 버튼이 숨겨졌으므로 "도장 취소"로 초점을 돌린다
	dialog.addEventListener('close', () => document.querySelector<HTMLElement>('[data-stamp-done] [data-stamp-undo]')?.focus());

	paint();
	document.addEventListener(PROGRESS_EVENT, paint);
	onArrivalChange(paint);
}
```

- [ ] **Step 4: 할 일 페이지 재구성** — `src/pages/tasks/[id].astro`

frontmatter import에 추가:

```ts
import StampMark from '../../components/StampMark.astro';
import StampDialog from '../../components/StampDialog.astro';
import { buildRally, positionOf } from '../../lib/rally';
import { getRallyTasks, toJson } from '../../lib/rally-tasks';
```

`const flowJson = …` 줄 다음에 추가:

```ts
// 스테이지 위치(몇 구간 몇 번째)와 도장 대화상자용 데이터
const rallyTasks = await getRallyTasks();
const pos = positionOf(buildRally(rallyTasks), task.id)!;
const rallyJson = toJson(rallyTasks);
```

`<div class="task-page not-content">`부터 그 닫는 `</div>`(StarlightPage 닫기 직전)까지를 아래로 교체:

```astro
	<div class="task-page not-content">
		<nav class="stage-nav" aria-label="스테이지 진행">
			<a class="stage-close" href={phase.href} aria-label="지도로 돌아가기">
				<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
					<path d="M18 6 6 18M6 6l12 12"></path>
				</svg>
			</a>
			<ol class="stage-steps">
				<li><a href="#stage-learn" data-stage-link>이해</a></li>
				{data.bring.length > 0 && <li><a href="#stage-bring" data-stage-link>준비물</a></li>}
				<li><a href="#stage-where" data-stage-link>하는 곳</a></li>
				<li><a href="#stage-stamp" data-stage-link>도장</a></li>
			</ol>
			<span class="stage-d" data-stage-d></span>
		</nav>

		<p class="task-page-crumb">{pos.phase.no}구간 · {pos.index}번째 스테이지 · <a href={phase.href}>지도에서 보기</a></p>
		<div class="task-page-head">
			<TopicIcon topic={data.topic} />
			<div>
				<p class="task-page-topic">{topicOf(data.topic)?.label}{data.optional && <span class="task-tag">선택</span>}</p>
				{
					data.term && (
						<p class="task-page-term">
							<span lang="ja">{data.term.ja}</span> {data.term.reading}
						</p>
					)
				}
			</div>
		</div>

		<div class="task-layout">
			<aside class="task-side" aria-label="마감일과 완료">
				<MyDue task={task} />
				<p class="task-next-done" data-next-done role="status" hidden>
					<span data-next-done-text>완료했어요.</span> 다음 할 일: <a data-next-link href={upNext ? `/tasks/${upNext.id}/` : '/my/'}>{upNext?.title ?? '마감 일정 보기'}</a>
				</p>
			</aside>

			<div class="task-main">
				<section class="stage-section" id="stage-learn" aria-labelledby="stage-learn-title">
					<h2 id="stage-learn-title" class="sr-only">이해</h2>
					{data.summary && <p class="task-page-summary">{data.summary}</p>}
					{
						data.summary ? (
							<details class="task-page-card task-more">
								<summary>자세히 보기</summary>
								<div class="task-body sl-markdown-content">
									<Content />
								</div>
							</details>
						) : (
							<div class="task-page-card task-body sl-markdown-content">
								<Content />
							</div>
						)
					}
				</section>

				{
					data.bring.length > 0 && (
						<section class="stage-section task-page-card" id="stage-bring" aria-labelledby="bring-title">
							<div class="task-page-card-head">
								<h2 id="bring-title">준비물</h2>
								<ProgressBar ids={bringIds} label="챙김" />
							</div>
							<ul class="task-bring">
								{data.bring.map((b, i) => (
									<li>
										<label>
											<input class="task-check" type="checkbox" data-task-id={bringIds[i]} />
											<span>
												<VerifyText text={b} />
											</span>
										</label>
									</li>
								))}
							</ul>
						</section>
					)
				}

				<section class="stage-section" id="stage-where" aria-labelledby="stage-where-title">
					<h2 id="stage-where-title" class="sr-only">하는 곳</h2>
					<div class="task-page-facts">
						<div class="task-page-fact">
							<p class="task-page-fact-label">
								<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
									<path d="M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"></path><circle cx="12" cy="9" r="2.5"></circle>
								</svg>어디서
							</p>
							<p class="task-page-fact-text"><VerifyText text={data.where} /></p>
						</div>
						<div class="task-page-fact">
							<p class="task-page-fact-label">
								<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
									<circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path>
								</svg>언제까지
							</p>
							<p class="task-page-fact-text"><VerifyText text={data.deadline} /></p>
						</div>
					</div>
				</section>

				<section class="stage-section" id="stage-stamp" aria-labelledby="stage-stamp-title">
					<h2 id="stage-stamp-title" class="sr-only">도장</h2>
					<Sources sources={data.sources} heading={`공식 출처 ${data.sources.length}개`} />
					<div class="stage-stamp">
						<button type="button" class="rally-btn" data-stamp-btn>완료하고 도장 받기</button>
						<div class="stage-stamp-done" data-stamp-done hidden>
							<StampMark size="md" label="도장 받음" />
							<p>도장을 받았어요.</p>
							<button type="button" class="rally-btn-ghost" data-stamp-undo>도장 취소</button>
						</div>
					</div>
					<section class="task-page-card task-next" aria-labelledby="next-title">
						<h2 id="next-title">다음 스테이지</h2>
						<a class="task-next-link" data-next-link href={upNext ? `/tasks/${upNext.id}/` : '/my/'}>
							<span class="task-next-phase" data-next-phase>{upNext?.phaseLabel ?? '모든 할 일을 마쳤어요'}</span>
							<span class="task-next-title" data-next-title>{upNext?.title ?? '마감 일정 보기'}</span>
						</a>
					</section>
					<p class="task-page-links">
						<a href={phase.href}>지도에서 보기</a>
						<a href="/my/">마감 일정 보기</a>
					</p>
				</section>

				<div class="stage-bottom">
					<a class="rally-btn" href="#stage-learn" data-stage-next>다음</a>
					<button type="button" class="rally-btn" data-stamp-btn data-stage-final hidden>완료하고 도장 받기</button>
				</div>
			</div>
		</div>
		<StampDialog />
	</div>
```

`<script type="application/json" id="jsg-flow-data" …/>` 다음 줄에 추가:

```astro
<script type="application/json" id="jsg-rally-data" data-id={task.id} set:html={rallyJson} />
```

페이지 `<script>`를 아래로 교체 (`initChecklist`를 먼저 불러야 `getProgress`가 저장된 값을 돌려준다):

```astro
<script>
	import { initChecklist } from '../../scripts/checklist';
	import { initStage } from '../../scripts/stage';
	import { initTaskNext, type Flow } from '../../scripts/task-next';
	import type { RallyTask } from '../../lib/rally';

	initChecklist();
	const data = document.getElementById('jsg-flow-data')!;
	initTaskNext(document, JSON.parse(data.textContent ?? '[]') as Flow[], data.dataset.id!);
	const rally = document.getElementById('jsg-rally-data')!;
	initStage(rally.dataset.id!, JSON.parse(rally.textContent ?? '[]') as RallyTask[]);

	// 사이드바에 없는 페이지라 현재 위치가 비어 보인다: 소속 시기를 현재 위치로 표시
	document.querySelectorAll(`.sidebar-content a[href="${data.dataset.phaseHref}"]`).forEach((a) => a.setAttribute('aria-current', 'page'));
</script>
```

빌드 때 문구와 브라우저에서 다시 그린 문구가 같도록 `src/scripts/task-next.ts`의 `'내 일정 보기'`를 모두 `'마감 일정 보기'`로 바꾼다.

Run: `grep -rn "내 일정 보기" src/scripts/task-next.ts "src/pages/tasks/[id].astro"`
Expected: 출력 없음

- [ ] **Step 5: CSS 추가** — `src/styles/custom.css` 끝에

```css
.stage-nav {
	position: sticky;
	top: var(--sl-nav-height);
	z-index: 3;
	display: flex;
	align-items: center;
	gap: 0.75rem;
	padding: 0.5rem 0;
	background: var(--sl-color-bg);
}
.stage-close {
	display: grid;
	place-items: center;
	width: 2.75rem;
	height: 2.75rem;
	color: var(--jsg-muted);
}
.stage-steps {
	flex: 1;
	display: grid;
	grid-auto-columns: minmax(0, 1fr);
	grid-auto-flow: column;
	gap: 0.375rem;
	margin: 0;
	padding: 0;
	list-style: none;
}
.stage-steps a {
	display: grid;
	align-content: center;
	gap: 0.25rem;
	min-height: 2.75rem;
	font-size: var(--sl-text-xs);
	color: var(--jsg-muted);
	text-decoration: none;
}
.stage-steps a::before {
	content: '';
	height: 0.5rem;
	border-radius: 0.25rem;
	background: var(--jsg-line);
}
.stage-steps a[data-on]::before {
	background: var(--jsg-indigo);
}
.stage-steps a[aria-current] {
	font-weight: 700;
	color: var(--sl-color-white);
}
.stage-d {
	min-width: 2.75rem;
	font-weight: 900;
	text-align: right;
	color: var(--jsg-hanko);
}
.stage-section {
	display: grid;
	gap: 1rem;
	scroll-margin-top: calc(var(--sl-nav-height) + 4rem);
}
.stage-stamp {
	display: grid;
	justify-items: center;
	gap: 0.75rem;
	padding: 1.5rem 1rem;
	border: 2px solid var(--jsg-line);
	border-radius: 1rem;
	text-align: center;
}
.stage-stamp > .rally-btn {
	width: 100%;
}
.stage-stamp-done {
	display: grid;
	justify-items: center;
	gap: 0.5rem;
}
.stage-stamp-done p {
	margin: 0;
	font-weight: 700;
}
/* 모바일 하단 탭(56px) 위에 붙는다 */
.stage-bottom {
	position: sticky;
	bottom: calc(56px + env(safe-area-inset-bottom));
	z-index: 3;
	display: grid;
	padding: 0.75rem 0;
	border-top: 1px solid var(--jsg-line);
	background: var(--sl-color-bg);
}
@media (min-width: 50rem) {
	.stage-bottom {
		bottom: 0;
	}
}

.stamp-dialog {
	width: min(24rem, calc(100vw - 2rem));
	padding: 2rem 1.25rem 1.25rem;
	border: 0;
	border-radius: 1.25rem;
	background: var(--sl-color-bg);
	color: var(--sl-color-white);
	text-align: center;
}
.stamp-dialog::backdrop {
	background: rgb(0 0 0 / 0.5);
}
.stamp-dialog-mark {
	display: grid;
	place-items: center;
	padding-bottom: 1rem;
}
.stamp-dialog h2 {
	margin: 0;
	font-size: var(--sl-text-h3);
}
.stamp-dialog h2:focus {
	outline: none;
}
.stamp-dialog-note {
	margin: 0.5rem 0 0;
	color: var(--jsg-muted);
}
.stamp-dialog-stats {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: 0.625rem;
	margin: 1.25rem 0;
}
.stamp-dialog-stats div {
	padding: 0.75rem;
	border: 2px solid var(--jsg-line);
	border-radius: 0.875rem;
}
.stamp-dialog-stats dt {
	font-size: var(--sl-text-xs);
	color: var(--jsg-muted);
}
.stamp-dialog-stats dd {
	margin: 0;
	font-size: var(--sl-text-xl);
	font-weight: 900;
}
.stamp-dialog-next {
	display: grid;
	gap: 0.125rem;
	margin-bottom: 1rem;
	padding: 0.75rem 1rem;
	border: 2px solid var(--jsg-line);
	border-radius: 0.875rem;
	color: inherit;
	text-align: left;
	text-decoration: none;
}
.stamp-dialog-next-label {
	font-size: var(--sl-text-xs);
	color: var(--jsg-muted);
}
.stamp-dialog-actions {
	display: grid;
	gap: 0.5rem;
}
.stamp-dialog[open] .stamp {
	animation: stamp-press 0.25s ease-out;
}
@keyframes stamp-press {
	from {
		opacity: 0;
		transform: rotate(var(--tilt)) scale(1.35);
	}
	to {
		opacity: 1;
		transform: rotate(var(--tilt)) scale(1);
	}
}
@media (prefers-reduced-motion: reduce) {
	.stamp-dialog[open] .stamp {
		animation: none;
	}
}
```

- [ ] **Step 6: 빌드·화면 확인**

Run: `npm run build && npm run check`
Expected: 성공

dev 서버에서 `/tasks/tennyu-todoke/` (390px):
- 위에 닫기 · 진행 칸 4개(이해·준비물·하는 곳·도장) · 위치 줄 "2구간 · 3번째 스테이지 · 지도에서 보기"
- 스크롤하면 켜지는 칸이 바뀌고, 아래 버튼 문구가 "다음: 준비물" → "다음: 하는 곳" → "다음: 도장" → 마지막 구역에서 "완료하고 도장 받기"로 바뀐다
- 도장 받기 → 대화상자: 큰 도장에 転入届와 오늘 날짜, "전입신고 도장을 찍었어요", 2구간 n / 11, 전체 n / 37, 다음 스테이지. Esc로 닫으면 "도장 취소"에 초점
- 도장 취소 → 버튼이 다시 보이고 `/`의 노드도 도장이 빠진다
- `/tasks/internet-kaisen/`처럼 준비물이 없는 할 일은 진행 칸이 3개
- `/tasks/jumin-zei/`를 새 탭으로 바로 열면 위치 줄 "4구간 · 2번째 스테이지"가 보인다

- [ ] **Step 7: 커밋**

```bash
git add src/scripts/checklist.ts src/components/StampDialog.astro src/scripts/stage.ts src/scripts/task-next.ts "src/pages/tasks/[id].astro" src/styles/custom.css
git commit -m "할 일 페이지를 스테이지로 바꾸고 도장 받기·도장 획득 화면 추가

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: 스탬프북 (`/stamps/`) + 공유 이미지

**Files:**
- Create: `src/scripts/share-card.ts`
- Create: `src/scripts/stamp-book.ts`
- Create: `src/components/StampBook.astro`
- Create: `src/content/docs/stamps.mdx`
- Modify: `src/styles/custom.css` (끝에 스탬프북 블록)

**Interfaces:**
- Consumes: Task 1 `buildRally`, `phaseComplete`, `stampCounts`, `RallyTask`; Task 3 `getRallyTasks`, `toJson`, `StampMark`, `.rally-btn-ghost`; 기존 `initChecklist`(초기화 버튼 처리 포함), `getProgress`, `PROGRESS_EVENT`, `getArrival`, `onArrivalChange`, `arrivalSummary`, `todayYmd`
- Produces: `drawStampCard(card: StampCard): Promise<Blob>`, `interface StampCard { headline: string; sub: string; phases: { label: string; done: number; total: number }[]; footer: string[] }`, `initStampBook(): void`

- [ ] **Step 1: `src/scripts/share-card.ts`**

```ts
// 스탬프북 진행 상황을 공유용 PNG로 그린다. cost-share-image.ts와 같은 방식: 다크 모드와 상관없이 밝은 카드, 폭 400 × 3배.
export interface StampCard {
	headline: string;
	sub: string;
	phases: { label: string; done: number; total: number }[];
	footer: string[];
}

const WIDTH = 400;
const PAD = 24;
const SCALE = 3;
const FONT = `'Pretendard Variable', Pretendard, -apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif`;
const FONT_JA = `'Noto Sans JP', 'Hiragino Sans', 'Yu Gothic', sans-serif`;
const INDIGO = '#213f6b';
const HANKO = '#c8372d';

export async function drawStampCard(card: StampCard): Promise<Blob> {
	const css = getComputedStyle(document.documentElement);
	const token = (name: string) => css.getPropertyValue(`--krds-color-light-${name}`).trim();
	const ink = token('gray-90');
	const muted = token('gray-60');
	const line = token('gray-20');

	// 글꼴은 글자 범위별로 내려받으므로 그릴 글자를 알려 준다. CDN이 느리면 2초 뒤 시스템 글꼴로 그린다.
	const text = [card.headline, card.sub, ...card.footer, ...card.phases.map((p) => p.label), '0123456789 /'].join('');
	await Promise.race([
		Promise.all([document.fonts.load(`400 16px ${FONT}`, text), document.fonts.load(`700 16px ${FONT}`, text)]).catch(() => {}),
		new Promise((r) => setTimeout(r, 2000)),
	]);

	const height = PAD * 2 + 72 + 12 + 30 + 44 + card.phases.length * 40 + 16 + card.footer.length * 18;
	const canvas = document.createElement('canvas');
	canvas.width = WIDTH * SCALE;
	canvas.height = height * SCALE;
	const ctx = canvas.getContext('2d')!;
	ctx.scale(SCALE, SCALE);
	ctx.fillStyle = '#ffffff';
	ctx.fillRect(0, 0, WIDTH, height);

	// 도장
	let y = PAD;
	ctx.save();
	ctx.translate(PAD + 36, y + 36);
	ctx.rotate(-0.14);
	ctx.strokeStyle = HANKO;
	ctx.lineWidth = 3;
	ctx.beginPath();
	ctx.arc(0, 0, 34, 0, Math.PI * 2);
	ctx.stroke();
	ctx.lineWidth = 1.5;
	ctx.beginPath();
	ctx.arc(0, 0, 28, 0, Math.PI * 2);
	ctx.stroke();
	ctx.fillStyle = HANKO;
	ctx.font = `700 30px ${FONT_JA}`;
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.fillText('済', 0, 1);
	ctx.restore();
	y += 72 + 12;

	ctx.textAlign = 'left';
	ctx.textBaseline = 'alphabetic';
	ctx.fillStyle = ink;
	ctx.font = `700 22px ${FONT}`;
	ctx.fillText(card.headline, PAD, y + 22);
	y += 30;
	ctx.fillStyle = muted;
	ctx.font = `400 15px ${FONT}`;
	ctx.fillText(card.sub, PAD, y + 16);
	y += 44;

	const barWidth = WIDTH - PAD * 2;
	const bar = (x: number, w: number) => {
		ctx.beginPath();
		ctx.roundRect(x, y + 22, w, 8, 4);
		ctx.fill();
	};
	for (const p of card.phases) {
		ctx.fillStyle = ink;
		ctx.font = `700 14px ${FONT}`;
		ctx.fillText(p.label, PAD, y + 14);
		ctx.fillStyle = muted;
		ctx.font = `400 14px ${FONT}`;
		ctx.textAlign = 'right';
		ctx.fillText(`${p.done} / ${p.total}`, WIDTH - PAD, y + 14);
		ctx.textAlign = 'left';
		ctx.fillStyle = line;
		bar(PAD, barWidth);
		if (p.done > 0) {
			ctx.fillStyle = p.done === p.total ? HANKO : INDIGO;
			bar(PAD, Math.max(8, (barWidth * p.done) / p.total));
		}
		y += 40;
	}
	y += 16;

	ctx.fillStyle = muted;
	ctx.font = `400 12px ${FONT}`;
	for (const f of card.footer) {
		ctx.fillText(f, PAD, y + 12);
		y += 18;
	}

	return new Promise((resolve, reject) =>
		canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('이미지를 만들지 못했습니다'))), 'image/png'),
	);
}
```

- [ ] **Step 2: `src/scripts/stamp-book.ts`**

```ts
// 스탬프북(/stamps/): 구간별 도장 칠하기, 공유 이미지 만들기·공유·저장, 사이트 주소 보내기.
import { arrivalSummary, todayYmd } from '../lib/due';
import { buildRally, phaseComplete, stampCounts, type RallyTask } from '../lib/rally';
import { getArrival, onArrivalChange } from './arrival';
import { getProgress, initChecklist, PROGRESS_EVENT } from './checklist';
import { drawStampCard } from './share-card';

const FILE_NAME = 'japan-settle-stamps.png';

function storageOk() {
	try {
		localStorage.setItem('jsg:probe', '1');
		localStorage.removeItem('jsg:probe');
		return true;
	} catch {
		return false;
	}
}

export function initStampBook() {
	initChecklist();
	const root = document.querySelector<HTMLElement>('[data-book]');
	if (!root) return;
	const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
	const tasks = JSON.parse($('[data-book-data]').textContent ?? '[]') as RallyTask[];
	const phases = buildRally(tasks).filter((p) => p.tasks.length > 0);
	const status = $('[data-book-status]');
	$('[data-book-storage]').hidden = storageOk();

	function summary() {
		const p = getProgress();
		const done = new Set(Object.keys(p).filter((k) => p[k]));
		const counts = stampCounts(phases, done);
		const arrival = getArrival();
		const sub = arrival ? `${arrivalSummary(arrival, todayYmd())} · 도장 ${counts.done}개` : `도장 ${counts.done}개`;
		return { done, counts, sub };
	}

	function render() {
		const { done, counts, sub } = summary();
		root.querySelectorAll<HTMLElement>('[data-book-cell]').forEach((c) => (c.dataset.done = String(done.has(c.dataset.bookCell!))));
		root.querySelectorAll<HTMLElement>('[data-book-phase]').forEach((el) => {
			const p = phases.find((x) => x.id === el.dataset.bookPhase)!;
			el.querySelector('[data-book-count]')!.textContent = `${counts.byPhase[p.id].done} / ${counts.byPhase[p.id].total}`;
			el.dataset.complete = String(phaseComplete(p, done));
		});
		$('[data-book-sub]').textContent = sub;
	}

	let file: File | null = null;
	$('[data-book-make]').addEventListener('click', async () => {
		status.textContent = '';
		const { counts, sub } = summary();
		const png = await drawStampCard({
			headline: '일본 정착 스탬프 랠리',
			sub,
			phases: phases.map((p) => ({ label: `${p.no}구간 · ${p.label}`, ...counts.byPhase[p.id] })),
			footer: ['일본 정착 기초 가이드', location.host],
		});
		file = new File([png], FILE_NAME, { type: 'image/png' });
		const img = $<HTMLImageElement>('[data-book-img]');
		URL.revokeObjectURL(img.src);
		img.src = URL.createObjectURL(png);
		img.alt = `도장 ${counts.done}개 스탬프북 요약 이미지`;
		$<HTMLAnchorElement>('[data-book-save]').href = img.src;
		// 공유 시트는 사용자가 누른 순간에 열어야 해서 버튼을 따로 둔다 (만들기를 기다리는 사이 Safari가 막는다)
		$('[data-book-share]').hidden = !navigator.canShare?.({ files: [file] });
		$('[data-book-made]').hidden = false;
	});
	$('[data-book-share]').addEventListener('click', () => {
		if (!file) return;
		navigator.share({ files: [file], text: `${location.origin}/` }).catch((e) => {
			if (e.name !== 'AbortError') status.textContent = '공유하지 못했습니다. 이미지 저장을 이용하세요.';
		});
	});
	$('[data-book-link]').addEventListener('click', () => {
		const url = `${location.origin}/`;
		if (navigator.share) {
			navigator.share({ url }).catch(() => {});
			return;
		}
		navigator.clipboard?.writeText(url).then(
			() => (status.textContent = '사이트 주소를 복사했어요.'),
			() => (status.textContent = `주소를 복사하지 못했습니다: ${url}`),
		);
	});

	render();
	document.addEventListener(PROGRESS_EVENT, render);
	onArrivalChange(render);
}
```

- [ ] **Step 3: `src/components/StampBook.astro`**

```astro
---
// 스탬프북(/stamps/): 구간별로 받은 도장과 공유 이미지. 상태는 브라우저에서 칠한다 (src/scripts/stamp-book.ts).
import StampMark from './StampMark.astro';
import { buildRally } from '../lib/rally';
import { getRallyTasks, toJson } from '../lib/rally-tasks';

const tasks = await getRallyTasks();
const phases = buildRally(tasks).filter((p) => p.tasks.length > 0);
---

<div class="book not-content" data-book>
	<p class="task-hint" data-book-storage hidden>이 브라우저에서는 저장소를 쓸 수 없어 이번 방문 동안만 도장이 남아요.</p>
	<ol class="book-list">
		{
			phases.map((p) => (
				<li class="book-phase" data-book-phase={p.id}>
					<div class="book-phase-main">
						<p class="book-phase-head">
							<a href={p.href}>
								{p.no}구간 · {p.label}
							</a>
							<span data-book-count>0 / {p.tasks.length}</span>
						</p>
						<ul class="book-cells" aria-hidden="true">
							{p.tasks.map((t) => (
								<li class="book-cell" data-book-cell={t.id}>
									<StampMark size="xs" label="" />
								</li>
							))}
						</ul>
					</div>
					<div class="book-goal">
						<span class="book-goal-empty">
							구간
							<br />
							도장
						</span>
						<StampMark size="sm" label={`${p.label} 완주`} />
					</div>
				</li>
			))
		}
	</ol>

	<section class="book-share" aria-labelledby="book-share-title">
		<h2 id="book-share-title">일본 정착 스탬프 랠리</h2>
		<p data-book-sub>도장 0개</p>
		<div class="book-actions">
			<button type="button" class="rally-btn-ghost" data-book-make>이미지 만들기</button>
			<button type="button" class="rally-btn-ghost" data-book-link>사이트 주소 보내기</button>
		</div>
		<div class="book-made" data-book-made hidden>
			<img class="book-preview" data-book-img alt="" />
			<div class="book-actions">
				<button type="button" class="rally-btn-ghost" data-book-share hidden>공유하기</button>
				<a class="rally-btn-ghost" data-book-save href="#" download="japan-settle-stamps.png">이미지 저장</a>
			</div>
		</div>
		<p class="book-status" data-book-status role="status"></p>
	</section>

	<div class="book-foot">
		<button type="button" class="reset-btn" data-progress-reset>진행 상황 초기화</button>
		<p class="task-hint">도장과 체크는 서버로 전송되지 않고 지금 쓰는 브라우저에만 저장됩니다.</p>
	</div>
	<script type="application/json" data-book-data set:html={toJson(tasks)} />
</div>

<script>
	import { initStampBook } from '../scripts/stamp-book';
	initStampBook();
</script>
```

- [ ] **Step 4: `src/content/docs/stamps.mdx`**

```mdx
---
title: 나의 스탬프북
description: 끝낸 정착 할 일마다 받은 도장을 구간별로 모아 보고, 진행 상황을 이미지로 공유합니다.
lastVerified: 2026-12-08
tableOfContents: false
prev: false
next: false
---

import StampBook from '../../components/StampBook.astro';

<StampBook />
```

- [ ] **Step 5: CSS 추가** — `src/styles/custom.css` 끝에

```css
.book {
	display: grid;
	gap: 1rem;
}
.book-list {
	display: grid;
	gap: 0.75rem;
	margin: 0;
	padding: 0;
	list-style: none;
}
.book-phase {
	display: flex;
	align-items: center;
	gap: 0.75rem;
	padding: 0.75rem 0.875rem;
	border: 2px solid var(--jsg-line);
	border-radius: 0.875rem;
}
.book-phase-main {
	flex: 1;
	min-width: 0;
	display: grid;
	gap: 0.5rem;
}
.book-phase-head {
	display: flex;
	flex-wrap: wrap;
	align-items: baseline;
	gap: 0.5rem;
	margin: 0;
	font-weight: 700;
}
.book-phase-head a {
	color: inherit;
}
.book-phase-head span {
	font-size: var(--sl-text-sm);
	font-weight: 500;
	color: var(--jsg-muted);
}
.book-cells {
	display: flex;
	flex-wrap: wrap;
	gap: 0.375rem;
	margin: 0;
	padding: 0;
	list-style: none;
}
.book-cell {
	width: 1.25rem;
	height: 1.25rem;
	border: 2px dashed var(--jsg-line);
	border-radius: 50%;
	box-sizing: border-box;
}
.book-cell .stamp,
.book-goal .stamp,
.book-phase[data-complete='true'] .book-goal-empty {
	display: none;
}
.book-cell[data-done='true'] {
	border: 0;
}
.book-cell[data-done='true'] .stamp,
.book-phase[data-complete='true'] .book-goal .stamp {
	display: inline-flex;
}
.book-goal-empty {
	display: grid;
	place-items: center;
	width: 3.25rem;
	height: 3.25rem;
	border: 2px dashed var(--jsg-line);
	border-radius: 50%;
	box-sizing: border-box;
	font-size: var(--sl-text-xs);
	line-height: 1.3;
	text-align: center;
	color: var(--jsg-muted);
}
.book-share {
	display: grid;
	gap: 0.75rem;
	padding: 1.125rem;
	border-radius: 1rem;
	background: var(--jsg-indigo);
	color: var(--jsg-on-indigo);
}
.book-share h2 {
	margin: 0;
	font-size: var(--sl-text-lg);
	color: inherit;
}
.book-share p {
	margin: 0;
}
.book-actions {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
	gap: 0.625rem;
}
.book-made {
	display: grid;
	gap: 0.625rem;
}
.book-preview {
	max-width: 100%;
	border-radius: 0.75rem;
}
.book-foot {
	display: grid;
	gap: 0.5rem;
	justify-items: start;
}
```

- [ ] **Step 6: 빌드·화면 확인**

Run: `npm run build && npm run check`
Expected: 성공

`/stamps/` (390px, 개발자 도구로 `jsg:progress:v1`에 몇 개 넣은 상태):
- 구간 카드 5개, 받은 도장 칸은 済, 나머지는 점선. 입국 전 구간을 모두 체크하면 오른쪽에 구간 도장
- "이미지 만들기" → 미리보기, "이미지 저장"으로 PNG가 내려받아진다. 이미지는 다크 모드에서도 밝은 카드
- 휴대폰(또는 공유 API를 지원하는 브라우저)에서 "공유하기"가 보인다
- "진행 상황 초기화" → 확인 후 모든 칸이 점선

- [ ] **Step 7: 커밋**

```bash
git add src/scripts/share-card.ts src/scripts/stamp-book.ts src/components/StampBook.astro src/content/docs/stamps.mdx src/styles/custom.css
git commit -m "스탬프북 페이지와 진행 상황 공유 이미지 추가

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: 메뉴 재편·마감 일정 정리·문서

**Files:**
- Modify: `src/components/BottomNav.astro`
- Modify: `astro.config.mjs` (sidebar)
- Modify: `src/content/docs/my.mdx`
- Delete: `src/components/Home.astro`
- Modify: `src/styles/custom.css` (Home만 쓰던 규칙 삭제)
- Modify: `CLAUDE.md`

**Interfaces:**
- Consumes: Task 3·5·6에서 만든 `/`, `/stamps/`

- [ ] **Step 1: 하단 탭 교체** — `src/components/BottomNav.astro`의 `const TABS = [ … ];`를 아래로

```ts
const TABS = [
	{
		href: '/',
		label: '랠리 지도',
		match: (p: string) => p === '/' || p.startsWith('/timeline/') || p.startsWith('/tasks/'),
		icon: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14',
	},
	{ href: '/my/', label: '마감 일정', match: (p: string) => p.startsWith('/my/'), icon: 'M4 6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v14H4zM4 10h16M8 3v4M16 3v4' },
	{ href: '/stamps/', label: '스탬프북', match: (p: string) => p.startsWith('/stamps/'), icon: 'M9 3h6v5l3 4H6l3-4zM4 15h16v3H4zM4 21h16' },
	{
		href: '/topics/',
		label: '주제로 찾기',
		match: (p: string) => p.startsWith('/topics/') || p.startsWith('/glossary/'),
		icon: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
	},
];
```

- [ ] **Step 2: 사이드바 교체** — `astro.config.mjs`의 `sidebar: [ … ],`를 아래로

```js
			sidebar: [
				{ label: '랠리 지도', link: '/' },
				{ label: '마감 일정', link: '/my/' },
				{ label: '스탬프북', link: '/stamps/' },
				{
					label: '구간별 지도',
					items: [
						{ label: '1구간 · 입국 전', slug: 'timeline/pre-arrival' },
						{ label: '2구간 · 입국 후 2주 이내', slug: 'timeline/arrival-2w' },
						{ label: '3구간 · 첫 3개월', slug: 'timeline/first-3m' },
						{ label: '4구간 · 첫 1년', slug: 'timeline/first-1y' },
						{ label: '5구간 · 귀국할 때', slug: 'timeline/leaving' },
					],
				},
				{
					label: '주제별 가이드',
					items: [{ autogenerate: { directory: 'topics' } }],
				},
				{ label: '용어집', slug: 'glossary' },
				{ label: '이 사이트에 대해', slug: 'about' },
			],
```

- [ ] **Step 3: 마감 일정 정리** — `src/content/docs/my.mdx`
  - `title: 내 일정` → `title: 마감 일정`
  - `import Home from '../../components/Home.astro';` 줄과 `<Home />` 줄 삭제
  - `<MySchedule hideArrival />` → `<MySchedule />`

- [ ] **Step 4: Home 삭제와 남은 참조·CSS 정리**

```bash
git rm src/components/Home.astro
grep -rn "components/Home" src
```

Expected: 출력 없음.

Home만 쓰던 CSS 클래스를 찾는다 (남은 컴포넌트·스크립트에 없는 `.home-*` 선택자):

```bash
for c in $(grep -o "\.home-[a-z-]*" src/styles/custom.css | sort -u | tr -d .); do
  grep -rqw -- "$c" src/components src/scripts src/pages src/content || echo "$c";
done
```

출력된 클래스의 규칙 블록만 `custom.css`에서 지운다. `.home`, `.home-card`, `.home-flow`, `.home-phase*`, `.home-howto`처럼 PhaseFlow·index.mdx가 쓰는 것은 출력되지 않으므로 남는다.

- [ ] **Step 5: CLAUDE.md 갱신** (Edit 3곳)

`- \`npm run check\` — 용어집 데이터 검사(\`check-glossary.mjs\`)와 \`scripts/check-content.mjs\`:` → `- \`npm run check\` — 용어집 데이터 검사(\`check-glossary.mjs\`), 랠리 계산 검사(\`check-rally.mjs\`)와 \`scripts/check-content.mjs\`:`

`Home(홈: 오늘·이번 주)/PhaseFlow(\`/timeline/\`)` → `RallyMap(홈 \`/\`·구간 지도, 계산은 \`src/lib/rally.ts\`)/StampMark·StampDialog(도장)/StampBook(\`/stamps/\`)/PhaseFlow(\`/timeline/\` 구간 개요)`

`\`src/content/docs/my.mdx\` — 내 일정` → `\`src/content/docs/my.mdx\` — 마감 일정. \`src/scripts/stage.ts\` — 할 일 페이지 스테이지(진행 칸·도장 받기)`

- [ ] **Step 6: 빌드·화면 확인**

Run: `npm run build && npm run check`
Expected: 성공

390px: 하단 탭 4개(랠리 지도/마감 일정/스탬프북/주제로 찾기)가 잘리지 않고, `/tasks/…`·`/timeline/…`에서는 "랠리 지도", `/glossary/`에서는 "주제로 찾기"가 켜진다. `/my/`에서 입국일을 넣고 바꿀 수 있다. 1280px: 사이드바 순서가 Step 2와 같다.

- [ ] **Step 7: 커밋**

```bash
git add src/components/BottomNav.astro astro.config.mjs src/content/docs/my.mdx src/styles/custom.css CLAUDE.md
git commit -m "하단 탭·사이드바를 랠리 구조로 재편하고 마감 일정에서 대시보드 제거

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: 전체 확인 (성공 기준·Review Focus)

**Files:** 없음 (확인만. 문제가 나오면 해당 Task의 파일을 고치고 그 Task 형식으로 커밋)

- [ ] **Step 1: 빌드·검사**

Run: `npm run build && npm run check`
Expected: 둘 다 성공

- [ ] **Step 2: 성공 기준 확인** (`npx astro dev --background`, 390px)

1. localStorage를 비우고 `/` → 안내 카드의 "첫 스테이지부터 시작하기" 또는 말풍선 "시작하기" 1탭으로 `/tasks/coe-visa/`가 열린다
2. 개발자 도구 콘솔에서 입국 6일째 상태를 만든다 (기존 저장 형식 그대로라 성공 기준 4도 함께 확인된다):

   ```js
   const d = new Date(); d.setDate(d.getDate() - 5);
   localStorage.setItem('jsg:arrival:v1', `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
   localStorage.setItem('jsg:progress:v1', '{"nyukyo-jotai-kakunin":true,"denki-gas-suido":true}');
   location.reload();
   ```

   Expected: 말풍선이 "전입신고 하기"에 붙고 화면 가운데로 스크롤된다. 입주 사진·전기가스 노드는 済 도장
3. `/tasks/jumin-zei/`를 새 탭으로 열면 "4구간 · 2번째 스테이지 · 지도에서 보기"와 아래 "다음 스테이지"가 보인다

- [ ] **Step 3: Review Focus 확인**

1. 시크릿 창(또는 개발자 도구에서 사이트 데이터 차단)에서 `/tasks/tennyu-todoke/` → 도장 받기 → 대화상자가 열리고 콘솔 오류 없음. `/stamps/`에 "이번 방문 동안만" 안내가 보인다
2. `localStorage.setItem('jsg:progress:v1','{"없는-할-일":true}')` → `/`의 도장 수 0, 말풍선 정상
3. 입국일을 미래(오늘+30일)로 → 말풍선이 1구간에, 입국일을 2년 전으로 → 4구간(첫 1년)에 남은 일 또는 앞 구간의 남은 일
4. 선택 아닌 할 일을 모두 체크(콘솔에서 `jsg:progress:v1`에 해당 id 전부) → 말풍선 없음, "랠리 완주!" 카드
5. 360px 폭에서 `--x: 96`인 노드(각 구간의 5번째 노드)가 지금 스테이지일 때 말풍선이 화면 안에 있다

- [ ] **Step 4: 라이트·다크·키보드**

- 테마를 바꿔 지도·도장·대화상자·스탬프북의 글자가 배경과 구분된다
- Tab으로 지도 노드를 이동하면 원에 초점 테두리가 보이고, 화면 낭독기 이름이 "3번째 스테이지, 전입신고 하기 (주소 등록), 지금 할 일" 형태다 (접근성 트리 확인)
- 대화상자: 열리면 제목에 초점, Esc로 닫힘, 닫힌 뒤 "도장 취소"에 초점

- [ ] **Step 5: dev 서버 정리**

Run: `npx astro dev stop`

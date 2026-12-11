// 스탬프 랠리 지도: 시기(구간)·단계(구분선)·할 일(스테이지)을 묶고, 지금 스테이지와 도장 수를 계산한다.
// DOM을 쓰지 않는다. 빌드(RallyMap.astro 등)와 브라우저(src/scripts/rally.ts 등)가 같이 쓴다. 검사: scripts/check-rally.mjs
import { currentPhase, daysBetween, isPastPreArrival, planItem, type Due } from './due.ts';
import { nextTask, PHASES, PHASE_STEPS, stepOf, type PhaseId } from './taxonomy.ts';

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

/** 기한이 이 일수 안으로 다가왔거나 이미 지났으면 지도 순서보다 먼저 보여 준다 */
export const SOON_DAYS = 3;

/**
 * 입국일이 있을 때, 기한이 임박한(SOON_DAYS 이내 또는 지난) 선택 아닌 일 중 가장 이른 것. 지난 구간의 밀린 일도 포함한다.
 * 정해진 날짜(exact)와 예상(estimate)만 본다. '권장' 시기(window)는 느슨해서 순서를 바꾸지 않는다.
 * 입국 전 항목이 입국일 이후까지 안 끝났으면 날짜가 의미 없으므로 뺀다 (isPastPreArrival)
 */
function urgentTask(phases: RallyPhase[], done: Done, arrival: string, today: string): RallyTask | undefined {
	let best: { t: RallyTask; date: string } | undefined;
	for (const t of phases.flatMap((p) => p.tasks)) {
		if (t.optional || done.has(t.id)) continue;
		const it = planItem(t, arrival);
		if (!it.date || it.kind === 'window' || it.kind === 'none' || isPastPreArrival(it, today)) continue;
		if (daysBetween(today, it.date) > SOON_DAYS) continue;
		if (!best || it.date < best.date) best = { t, date: it.date };
	}
	return best?.t;
}

/**
 * 말풍선이 붙는 스테이지. 입국일이 있고 기한이 임박한 일이 있으면 그 일(urgentTask),
 * 아니면 지금 구간 → 뒤 구간 → 앞 구간 순서로 도장 없는 선택 아닌 첫 할 일. 없으면 랠리 완주
 */
export function currentTask(phases: RallyPhase[], done: Done, arrival: string | null, today: string): RallyTask | undefined {
	const here = phases.findIndex((p) => p.id === activePhase(phases, done, arrival, today));
	if (arrival) {
		const urgent = urgentTask(phases, done, arrival, today);
		if (urgent) return urgent;
	}
	const left = (p: RallyPhase) => p.tasks.find((t) => !t.optional && !done.has(t.id));
	for (const p of [...phases.slice(here), ...phases.slice(0, here)]) {
		const t = left(p);
		if (t) return t;
	}
	return undefined;
}

/**
 * 도장 수. 선택 항목은 분모·분자에 넣지 않고 optionalDone/optionalTotal로 따로 센다
 * (선택을 몰라도 100%가 되게). 지도에 없는 id는 세지 않는다
 */
export function stampCounts(phases: RallyPhase[], done: Done) {
	const count = (tasks: RallyTask[]) => tasks.filter((t) => done.has(t.id)).length;
	const all = phases.flatMap((p) => p.tasks);
	const req = all.filter((t) => !t.optional);
	const opt = all.filter((t) => t.optional);
	return {
		done: count(req),
		total: req.length,
		optionalDone: count(opt),
		optionalTotal: opt.length,
		byPhase: Object.fromEntries(
			phases.map((p) => {
				const o = p.tasks.filter((t) => t.optional);
				return [p.id, { done: count(required(p)), total: required(p).length, optionalDone: count(o), optionalTotal: o.length }];
			}),
		) as Record<PhaseId, { done: number; total: number; optionalDone: number; optionalTotal: number }>,
	};
}

/** 할 일의 구간과 구간 안 순번(1부터, 필수 항목끼리만). 선택 항목은 0 */
export function positionOf(phases: RallyPhase[], id: string): { phase: RallyPhase; index: number } | undefined {
	for (const phase of phases) {
		const t = phase.tasks.find((x) => x.id === id);
		if (t) return { phase, index: t.optional ? 0 : required(phase).indexOf(t) + 1 };
	}
	return undefined;
}

/** 날짜가 지난 기한 표시. 선택 항목은 표시하지 않는다. 입국 전 항목은 연체가 아니라 '확인', 이 사이트의 권장 시기는 표시하지 않는다 */
export function lateLabel(t: RallyTask, done: Done, arrival: string | null, today: string): '지남' | '확인' | null {
	if (!arrival || done.has(t.id) || t.optional) return null;
	const item = planItem({ id: t.id, phase: t.phase, due: t.due }, arrival);
	if (!item.date || item.kind === 'window' || item.date >= today) return null;
	return item.preArrival ? '확인' : '지남';
}

/** 지도 순서(구간 → 단계 → order)로 본 다음 스테이지. tasks의 입력 순서에 기대지 않는다 */
export const nextInMap = (phases: RallyPhase[], id: string): RallyTask | undefined =>
	nextTask(phases.flatMap((p) => p.tasks), id);

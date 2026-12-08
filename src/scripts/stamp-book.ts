// 진행 현황(마감 일정 맨 위): 구간별 결재 칸 칠하기(입국일이 있으면 기한 지남·7일 안 칸 표시)와 요약 한 줄.
import { groupSchedule, planItem, todayYmd } from '../lib/due';
import { activePhase, buildRally, phaseComplete, stampCounts, type RallyTask } from '../lib/rally';
import { getArrival, onArrivalChange } from './arrival';
import { getProgress, PROGRESS_EVENT } from './checklist';

function storageOk() {
	try {
		localStorage.setItem('jsg:progress:v1', localStorage.getItem('jsg:progress:v1') ?? '{}');
		return true;
	} catch {
		return false;
	}
}

export function initStampBook() {
	const root = document.querySelector<HTMLElement>('[data-book]');
	if (!root) return;
	const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
	const tasks = JSON.parse($('[data-book-data]').textContent ?? '[]') as RallyTask[];
	const phases = buildRally(tasks).filter((p) => p.tasks.length > 0);
	$('[data-book-storage]').hidden = storageOk();

	let opened = false;
	function render() {
		const p = getProgress();
		const done = new Set(Object.keys(p).filter((k) => p[k]));
		const counts = stampCounts(phases, done);
		const arrival = getArrival();
		// 선택 항목은 기한 지남·7일 안으로 세지 않는다
		const g = arrival ? groupSchedule(tasks.filter((t) => !t.optional).map((t) => planItem(t, arrival)), todayYmd(), done) : null;
		const overdue = new Set(g?.overdue.map((it) => it.id));
		const soon = new Set(g?.thisWeek.map((it) => it.id));
		root.querySelectorAll<HTMLElement>('[data-book-cell]').forEach((c) => {
			const id = c.dataset.bookCell!;
			c.dataset.done = String(done.has(id));
			c.dataset.due = overdue.has(id) ? 'overdue' : soon.has(id) ? 'soon' : '';
		});
		$('[data-book-total]').textContent = `${counts.done} / ${counts.total}`;
		root.querySelectorAll<HTMLElement>('[data-book-phase]').forEach((el) => {
			const ph = phases.find((x) => x.id === el.dataset.bookPhase)!;
			el.querySelector('[data-book-count]')!.textContent = `${counts.byPhase[ph.id].done} / ${counts.byPhase[ph.id].total}`;
			el.dataset.complete = String(phaseComplete(ph, done));
		});
		root.querySelectorAll<HTMLElement>('[data-book-phase]').forEach((el) => {
			const mine = new Set(phases.find((x) => x.id === el.dataset.bookPhase)!.tasks.map((t) => t.id));
			const late = [...overdue].filter((id) => mine.has(id)).length;
			const near = [...soon].filter((id) => mine.has(id)).length;
			const chip = el.querySelector<HTMLElement>('[data-book-late]')!;
			chip.hidden = late + near === 0;
			chip.dataset.kind = late ? 'late' : 'soon';
			chip.textContent = late ? `기한 지남 ${late}` : `7일 안 ${near}`;
		});
		// 처음 한 번만 지금 구간을 펼친다 (이후 접고 펴는 것은 사용자가 정한다)
		if (!opened) {
			opened = true;
			const now = activePhase(phases, done, arrival, todayYmd());
			const details = root.querySelector<HTMLDetailsElement>(`[data-book-phase="${now}"] details`);
			if (details) details.open = true;
		}
		const parts = [`도장 ${counts.done}개`, `남은 할 일 ${counts.total - counts.done}개`];
		if (counts.optionalDone) parts.push(`선택 ${counts.optionalDone}개 완료`);
		if (g) parts.push(`기한 지남 ${g.overdue.length}개`, `7일 안 ${g.thisWeek.length}개`);
		$('[data-book-summary]').textContent = parts.join(' · ');
	}

	render();
	document.addEventListener(PROGRESS_EVENT, render);
	onArrivalChange(render);
}

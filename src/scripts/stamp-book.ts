// 결재 현황(결재함 맨 위): 구간별 결재 칸 칠하기(입국일이 있으면 기한 지남·7일 안 칸 표시)와 요약 한 줄.
import { groupSchedule, planItem, todayYmd } from '../lib/due';
import { buildRally, phaseComplete, stampCounts, type RallyTask } from '../lib/rally';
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

	function render() {
		const p = getProgress();
		const done = new Set(Object.keys(p).filter((k) => p[k]));
		const counts = stampCounts(phases, done);
		const arrival = getArrival();
		const g = arrival ? groupSchedule(tasks.map((t) => planItem(t, arrival)), todayYmd(), done) : null;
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
		const parts = [`결재 완료 ${counts.done}건`, `남은 안건 ${counts.total - counts.done}건`];
		if (g) parts.push(`기한 초과 ${g.overdue.length}건`, `7일 안 ${g.thisWeek.length}건`);
		$('[data-book-summary]').textContent = parts.join(' · ');
	}

	render();
	document.addEventListener(PROGRESS_EVENT, render);
	onArrivalChange(render);
}

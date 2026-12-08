// 마감 일정 페이지: 입국일로 할 일을 묶어 그린다.
// 지난 기한 / 다가오는 기한(날짜순) / 입국 전 할 일(입국 뒤 확인용) / 날짜 없는 일 / 완료. 진행 상황은 위의 스탬프북이 보여 준다.
// 체크칸은 기존 체크리스트와 같은 data-task-id를 써서 진행 상황이 공유된다.
import { groupSchedule, isPastPreArrival, planItem, todayYmd, type Due, type PlanItem } from '../lib/due.ts';
import { taskEvent } from '../lib/ics.ts';
import { getArrival, onArrivalChange } from './arrival.ts';
import { BADGE, downloadIcs, dueText } from './calendar.ts';
import { getProgress, PROGRESS_EVENT } from './checklist.ts';

interface TaskMeta {
	id: string;
	title: string;
	phase: string;
	topic: string;
	deadline: string;
	optional: boolean;
	due?: Due;
}

let tasks: TaskMeta[] = [];
let items: PlanItem[] = [];

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}) =>
	Object.assign(document.createElement(tag), props);

function row(item: PlanItem, done: boolean, today: string, overdue: boolean): HTMLLIElement {
	const t = tasks.find((x) => x.id === item.id)!;
	const li = el('li', { className: done ? 'schedule-item is-done' : 'schedule-item' });
	li.dataset.taskCard = t.id;

	const label = el('label', { className: 'task-check-wrap' });
	const input = el('input', { type: 'checkbox', className: 'task-check', checked: done });
	input.dataset.taskId = t.id;
	input.setAttribute('aria-label', `${t.title} 완료 표시`);
	label.append(input);

	const icon = document.querySelector(`[data-topic-icon="${t.topic}"] > *`)?.cloneNode(true);

	const body = el('div', { className: 'schedule-item-body' });
	body.append(el('a', { href: `/tasks/${t.id}/`, textContent: t.title, className: 'schedule-title' }));
	if (t.optional) body.append(el('span', { className: 'task-tag', textContent: '선택' }));
	// 입국일이 지난 입국 전 항목은 날짜 대신 기준 문장만 (출국 후에도 할 수 있는지가 여기 있다)
	const past = isPastPreArrival(item, today);
	const when = el('p', {
		className: overdue ? 'schedule-when is-overdue' : 'schedule-when',
		textContent: item.date && !past ? dueText(item, today) : t.deadline,
	});
	body.append(when);
	// 예상·권장 날짜는 원래 기준 문장을 함께 보여 준다
	if (!past && (item.kind === 'estimate' || item.kind === 'window')) {
		body.append(el('p', { className: 'schedule-basis', textContent: `기준: ${t.deadline}` }));
	}

	li.append(label);
	if (icon) li.append(icon);
	li.append(body);
	if (BADGE[item.kind] && !past) li.append(el('span', { className: 'home-chip is-window', textContent: BADGE[item.kind] }));
	return li;
}

function render() {
	const arrival = getArrival();
	document.querySelector<HTMLElement>('[data-schedule]')!.hidden = !arrival;
	document.querySelector<HTMLElement>('[data-schedule-empty]')!.hidden = Boolean(arrival);
	if (!arrival) return;

	// 체크칸을 다시 만들면 포커스가 사라지므로, 새로 만든 같은 체크칸으로 옮긴다
	const active = document.activeElement as HTMLElement | null;
	const focusedId = active?.closest?.('[data-schedule]') ? active.dataset.taskId : undefined;

	const today = todayYmd();
	const progress = getProgress();
	const done = new Set(Object.keys(progress).filter((id) => progress[id]));
	items = tasks.map((t) => planItem(t, arrival));
	const g = groupSchedule(items, today, done);

	const status = document.querySelector<HTMLElement>('[data-status]')!;
	status.className = g.overdue.length ? 'schedule-status is-overdue' : 'schedule-status is-ok';
	status.textContent = g.overdue.length
		? `지난 기한 ${g.overdue.length}개 — 아래 「지난 기한」에서 확인하세요`
		: '지난 기한 없음';

	const groups: Record<string, PlanItem[]> = { overdue: g.overdue, preArrival: g.preArrival, upcoming: [...g.thisWeek, ...g.upcoming], undated: g.undated, done: g.done };
	document.querySelectorAll<HTMLDetailsElement>('[data-group]').forEach((el) => {
		const key = el.dataset.group!;
		const list = groups[key];
		el.hidden = list.length === 0;
		el.querySelector('[data-group-count]')!.textContent = String(list.length);
		el.querySelector('[data-group-list]')!.replaceChildren(
			...list.map((it) => row(it, done.has(it.id), today, key === 'overdue')),
		);
	});

	if (focusedId) {
		const input = document.querySelector<HTMLInputElement>(`[data-schedule] input[data-task-id="${focusedId}"]`);
		const group = input?.closest<HTMLDetailsElement>('details');
		if (group) group.open = true;
		input?.focus();
	}
}

export function initSchedule() {
	const data = document.getElementById('jsg-task-data');
	if (!data) return;
	tasks = JSON.parse(data.textContent ?? '[]') as TaskMeta[];
	render();
	onArrivalChange(render);
	// checklist.ts가 진행 상황을 바꾼 뒤 보내는 이벤트로 다시 묶는다 (다른 탭에서 바꾼 것도 포함)
	document.addEventListener(PROGRESS_EVENT, render);

	document.querySelector('[data-ics-all]')?.addEventListener('click', () => {
		const progress = getProgress();
		const today = todayYmd();
		const events = items
			.filter((it) => it.date && !progress[it.id] && !isPastPreArrival(it, today))
			.map((it) => taskEvent(tasks.find((t) => t.id === it.id)!, it, location.origin));
		downloadIcs(events, 'japan-settle-guide.ics');
	});
}

// 마감 일정 페이지: 입국일로 할 일을 묶어 그린다. Todoist '다가오는 일'처럼 날짜 머리글 아래에 줄을 둔다.
// 지난 기한 / 다가오는 기한(날짜별) / 입국 전 할 일(입국 뒤 확인용) / 날짜 없는 일 / 완료. 진행 상황은 위의 스탬프북이 보여 준다.
// 줄: 둥근 체크칸(테 색 = 기한 종류: 기한 빨강·예상 주황·권장 회색) + 제목 + 작은 정보 줄(날짜·종류·주제).
// 체크칸은 기존 체크리스트와 같은 data-task-id를 써서 진행 상황이 공유된다.
import { daysBetween, formatKo, groupSchedule, isPastPreArrival, planItem, relLabel, todayYmd, type Due, type PlanItem } from '../lib/due.ts';
import { taskEvent } from '../lib/ics.ts';
import { getArrival, onArrivalChange } from './arrival.ts';
import { BADGE, downloadIcs } from './calendar.ts';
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
let topics: Record<string, string> = {};
let items: PlanItem[] = [];
/** 방금 체크한 줄이 사라지는 효과가 끝날 때까지 다시 그리기를 미룬다 */
let holdUntil = 0;
const LEAVE_MS = 300;
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}) =>
	Object.assign(document.createElement(tag), props);

/** 날짜 머리글: '오늘 · 12월 8일 · 화요일', '12월 16일 · 수요일 · 8일 남음' */
function dayLabel(ymd: string, today: string) {
	const left = daysBetween(today, ymd);
	const rel = left === 0 ? '오늘 · ' : left === 1 ? '내일 · ' : '';
	const wd = WEEK[new Date(`${ymd}T00:00:00Z`).getUTCDay()];
	return { main: `${rel}${formatKo(ymd, today)}`, sub: ` · ${wd}요일${left > 1 ? ` · ${relLabel(left)}` : ''}` };
}

/** showDate: 날짜 머리글 밑이 아닌 묶음(지난 기한·입국 전·날짜 없음·완료)은 정보 줄에 날짜를 쓴다 */
function row(item: PlanItem, done: boolean, today: string, showDate: boolean): HTMLLIElement {
	const t = tasks.find((x) => x.id === item.id)!;
	const li = el('li', { className: done ? 'schedule-item is-done' : 'schedule-item' });
	li.dataset.taskCard = t.id;
	li.dataset.kind = item.kind;

	const label = el('label', { className: 'task-check-wrap' });
	const input = el('input', { type: 'checkbox', className: 'task-check', checked: done });
	input.dataset.taskId = t.id;
	input.setAttribute('aria-label', `${t.title} 완료 표시`);
	label.append(input);

	const body = el('div', { className: 'schedule-item-body' });
	body.append(el('a', { href: `/tasks/${t.id}/`, textContent: t.title, className: 'schedule-title' }));
	if (t.optional) body.append(el('span', { className: 'task-tag', textContent: '선택' }));

	// 정보 줄: [날짜] [예상·권장] 주제. 입국일이 지난 입국 전 항목은 날짜 대신 기준 문장 (출국 후에도 할 수 있는지가 여기 있다)
	const past = isPastPreArrival(item, today);
	const meta = el('p', { className: 'schedule-meta' });
	if (showDate && item.date && !past) {
		const left = daysBetween(today, item.date);
		meta.append(el('span', { className: left < 0 && !done ? 'schedule-date is-overdue' : 'schedule-date', textContent: `${formatKo(item.date, today)} · ${relLabel(left)}` }));
	}
	if (BADGE[item.kind] && !past) meta.append(el('span', { className: 'schedule-kind', textContent: BADGE[item.kind] }));
	if (topics[t.topic]) meta.append(el('span', { textContent: topics[t.topic] }));
	body.append(meta);
	// 예상·권장 날짜, 날짜 없는 일은 원래 기준 문장을 함께 보여 준다
	if (past || !item.date || item.kind === 'estimate' || item.kind === 'window') {
		body.append(el('p', { className: 'schedule-basis', textContent: past || !item.date ? t.deadline : `기준: ${t.deadline}` }));
	}

	li.append(label, body);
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

	const groups: Record<string, PlanItem[]> = { overdue: g.overdue, preArrival: g.preArrival, undated: g.undated, done: g.done };
	document.querySelectorAll<HTMLDetailsElement>('[data-group]').forEach((el) => {
		const key = el.dataset.group!;
		const list = groups[key];
		el.hidden = list.length === 0;
		el.querySelector('[data-group-count]')!.textContent = String(list.length);
		el.querySelector('[data-group-list]')!.replaceChildren(...list.map((it) => row(it, done.has(it.id), today, true)));
	});

	// 다가오는 기한: 날짜별 머리글 + 그날의 줄 (같은 날은 기한 있는 일이 권장보다 먼저, groupSchedule 정렬)
	const upcoming = [...g.thisWeek, ...g.upcoming];
	const byDate = new Map<string, PlanItem[]>();
	for (const it of upcoming) byDate.set(it.date!, [...(byDate.get(it.date!) ?? []), it]);
	document.querySelector('[data-upcoming-count]')!.textContent = String(upcoming.length);
	document.querySelector<HTMLElement>('[data-upcoming-empty]')!.hidden = upcoming.length > 0;
	document.querySelector('[data-upcoming-days]')!.replaceChildren(
		...[...byDate].map(([ymd, list]) => {
			const day = el('section', { className: 'schedule-day' });
			const { main, sub } = dayLabel(ymd, today);
			const head = el('h3', { className: daysBetween(today, ymd) === 0 ? 'day-head is-today' : 'day-head', textContent: main });
			head.append(el('span', { textContent: sub }));
			const ul = el('ul', { className: 'schedule-list' });
			ul.append(...list.map((it) => row(it, false, today, false)));
			day.append(head, ul);
			return day;
		}),
	);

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
	topics = JSON.parse(document.getElementById('jsg-topic-data')?.textContent ?? '{}') as Record<string, string>;
	render();
	onArrivalChange(render);
	// 체크하면 그 줄을 잠깐 지운 표시로 흐리게 한 뒤 다시 묶는다 (checklist.ts보다 먼저 듣도록 캡처 단계)
	document.addEventListener(
		'change',
		(e) => {
			const input = e.target as HTMLInputElement;
			if (!input.matches?.('[data-schedule] .task-check') || !input.checked) return;
			input.closest('.schedule-item')?.classList.add('is-leaving');
			holdUntil = performance.now() + LEAVE_MS;
		},
		true,
	);
	// checklist.ts가 진행 상황을 바꾼 뒤 보내는 이벤트로 다시 묶는다 (다른 탭에서 바꾼 것도 포함)
	document.addEventListener(PROGRESS_EVENT, () => {
		const wait = holdUntil - performance.now();
		if (wait > 0) setTimeout(render, wait);
		else render();
	});

	document.querySelector('[data-ics-all]')?.addEventListener('click', () => {
		const progress = getProgress();
		const today = todayYmd();
		const events = items
			.filter((it) => it.date && !progress[it.id] && !isPastPreArrival(it, today))
			.map((it) => taskEvent(tasks.find((t) => t.id === it.id)!, it, location.origin));
		downloadIcs(events, 'japan-settle-guide.ics');
	});
}

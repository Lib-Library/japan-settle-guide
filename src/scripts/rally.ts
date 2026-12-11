// 시기별 할 일(RallyMap.astro)을 체크·입국일 상태로 칠한다: 시기 탭(주소 #시기id·#t-할일id 와 연동), 도장, 지금 할 일 카드, 지남 표시, 구간 도장, 도장 수.
import { daysBetween, dLabel, isPastPreArrival, isShown, planItem, todayYmd, toDots } from '../lib/due';
import { activePhase, buildRally, currentTask, lateLabel, phaseComplete, stampCounts, type RallyTask } from '../lib/rally';
import { getArrival, onArrivalChange } from './arrival';
import { BADGE, downloadScheduleIcs } from './calendar';
import { doneDate, getProgress, PROGRESS_EVENT } from './checklist';

const STATE_TEXT = { done: '완료', now: '지금 할 일', todo: '미완료' } as const;
const LATE_TEXT = { 지남: '기한 지남', 확인: '날짜 확인' } as const;

/** 지금 할 일 카드의 [data-b-*] 칸을 할 일로 채운다 */
function fillTask(el: Element, t: RallyTask, arrival: string | null, today: string) {
	const q = <T extends HTMLElement = HTMLElement>(s: string) => el.querySelector<T>(s)!;
	const item = arrival ? planItem({ id: t.id, phase: t.phase, due: t.due }, arrival) : null;
	const firm = item && isShown(item) ? item : null;
	const badge = firm ? BADGE[firm.kind] : undefined;
	q('[data-b-badge]').hidden = !badge;
	q('[data-b-badge]').textContent = badge ?? '';
	q('[data-b-d]').textContent = firm ? dLabel(daysBetween(today, firm.date)) : '';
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
	let scrolled = false;

	// 시기 탭: 고른 시기의 패널만 보인다. 주소에 #시기id 를 남겨 뒤로 가기·공유·돌아오기가 같은 탭을 연다
	const tablist = root.querySelector<HTMLElement>('.rally-tabs')!;
	const tabs = [...root.querySelectorAll<HTMLButtonElement>('[data-rally-tab]')];
	const panels = [...root.querySelectorAll<HTMLElement>('[data-rally-phase]')];
	const hasTab = (id: string | undefined): id is string => tabs.some((t) => t.dataset.rallyTab === id);
	function select(id: string, focus = false) {
		tabs.forEach((t) => {
			const on = t.dataset.rallyTab === id;
			t.setAttribute('aria-selected', String(on));
			t.tabIndex = on ? 0 : -1;
			if (on) {
				// 고른 카드를 가로 스크롤 가운데로 (스타일이 늦게 붙어도 맞도록 다음 프레임에)
				requestAnimationFrame(() => (tablist.scrollLeft = t.offsetLeft - (tablist.clientWidth - t.offsetWidth) / 2));
				if (focus) t.focus();
			}
		});
		panels.forEach((p) => (p.hidden = p.dataset.rallyPhase !== id));
	}
	/** 주소가 가리키는 시기: #시기id, 또는 #t-할일id 가 속한 시기 */
	function phaseFromHash() {
		const h = location.hash.slice(1);
		const id = h.startsWith('t-') ? document.getElementById(h)?.closest<HTMLElement>('[data-rally-phase]')?.dataset.rallyPhase : h;
		return hasTab(id) ? id : null;
	}
	tabs.forEach((t) =>
		t.addEventListener('click', () => {
			select(t.dataset.rallyTab!);
			history.replaceState(null, '', `#${t.dataset.rallyTab}`);
		}),
	);
	tablist.addEventListener('keydown', (e) => {
		const i = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
		const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
		if (next === undefined) return;
		e.preventDefault();
		const id = tabs[(next + tabs.length) % tabs.length].dataset.rallyTab!;
		select(id, true);
		history.replaceState(null, '', `#${id}`);
	});
	// 본문 안의 /#시기id 링크나 뒤로·앞으로 가기로 주소만 바뀐 경우
	window.addEventListener('hashchange', () => {
		const id = phaseFromHash();
		if (!id) return;
		select(id);
		const row = location.hash.startsWith('#t-') ? document.getElementById(location.hash.slice(1)) : null;
		(row ?? tablist).scrollIntoView({ block: row ? 'center' : 'start' });
	});
	{
		const p0 = getProgress();
		const done0 = new Set(Object.keys(p0).filter((k) => p0[k]));
		const now0 = activePhase(phases, done0, getArrival(), todayYmd());
		select(phaseFromHash() ?? (hasTab(now0) ? now0 : tabs[0].dataset.rallyTab!));
	}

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
			// 완료한 날: 날짜가 있으면 기한 문구 자리에 '12.10 완료'를 보인다
			const doneOn = state === 'done' ? doneDate(t.id) : undefined;
			const doneEl = li.querySelector<HTMLElement>('[data-rally-doneon]')!;
			doneEl.hidden = !doneOn;
			doneEl.textContent = doneOn ? `${toDots(doneOn).slice(5)} 완료` : '';
			li.toggleAttribute('data-doneon', Boolean(doneOn));
			const late = li.querySelector<HTMLElement>('[data-rally-late]')!;
			const label = lateLabel(t, done, arrival, today);
			// 입국일이 있으면 줄에 'D-8 · 12.12까지'. 지난 기한은 날짜 문장이 '○일 지남'을 말하므로 '지남' 칩은 겹쳐서 뺀다
			const item = arrival && !t.optional && !done.has(t.id) ? planItem({ id: t.id, phase: t.phase, due: t.due }, arrival) : null;
			const when = li.querySelector<HTMLElement>('[data-rally-when]')!;
			const show = Boolean(item && isShown(item)) && !isPastPreArrival(item!, today);
			when.hidden = !show;
			when.dataset.overdue = String(show && item!.date! < today);
			when.textContent = show ? [`${dLabel(daysBetween(today, item!.date!))} · ${toDots(item!.date!).slice(5)}까지`, BADGE[item!.kind]].filter(Boolean).join(' · ') : '';
			late.hidden = !label || (label === '지남' && show);
			late.textContent = label ? LATE_TEXT[label] : '';
		});

		root.querySelectorAll<HTMLElement>('[data-rally-tab]').forEach((tab) => {
			const c = counts.byPhase[tab.dataset.rallyTab as keyof typeof counts.byPhase];
			tab.querySelector('[data-rally-tab-count]')!.textContent = `${c.done} / ${c.total}`;
			tab.querySelector<HTMLElement>('[data-rally-tab-fill]')!.style.width = `${c.total ? (c.done / c.total) * 100 : 0}%`;
		});

		root.querySelectorAll<HTMLElement>('[data-rally-goal]').forEach((g) => {
			g.dataset.complete = String(phaseComplete(phases.find((p) => p.id === g.dataset.rallyGoal)!, done));
		});
		root.querySelectorAll('[data-rally-done]').forEach((el) => (el.textContent = String(counts.done)));
		root.querySelectorAll('[data-rally-opt-done]').forEach((el) => (el.textContent = String(counts.optionalDone)));
		root.querySelectorAll<HTMLElement>('[data-rally-goal]').forEach((g) => {
			const c = counts.byPhase[g.dataset.rallyGoal as keyof typeof counts.byPhase];
			const left = c.optionalTotal - c.optionalDone;
			const el = g.querySelector<HTMLElement>('[data-rally-goal-opt]')!;
			el.hidden = left === 0;
			el.textContent = `선택 항목 ${left}개가 남아 있습니다.`;
		});
		const finish = root.querySelector<HTMLElement>('[data-rally-finish]');
		if (finish) {
			finish.hidden = Boolean(now);
			const left = counts.optionalTotal - counts.optionalDone;
			const opt = finish.querySelector<HTMLElement>('[data-rally-finish-opt]')!;
			opt.hidden = left === 0;
			opt.textContent = `선택 항목 ${left}개가 남아 있습니다. 해당될 때만 하면 됩니다.`;
			// 남은 선택 항목 중 지도 순서의 첫 줄로 (#t-할일id 는 시기 탭을 바꾸고 그 줄로 간다)
			const rest = phases.flatMap((p) => p.tasks).find((t) => t.optional && !done.has(t.id));
			const link = finish.querySelector<HTMLAnchorElement>('[data-rally-finish-link]')!;
			link.hidden = !rest;
			if (rest) link.href = `#t-${rest.id}`;
		}
		const ics = root.querySelector<HTMLElement>('[data-rally-ics]');
		if (ics) ics.hidden = !arrival;

		const nowCard = root.querySelector<HTMLElement>('[data-rally-now]');
		if (nowCard) {
			nowCard.hidden = !now;
			if (now) fillTask(nowCard, now, arrival, today);
		}
		// 처음 그릴 때 한 번: 할 일 페이지에서 #t-… 로 돌아왔으면 그 줄을 화면 가운데로
		if (!scrolled && location.hash.startsWith('#t-')) {
			scrolled = true;
			document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'center', inline: 'nearest' });
		}
	}

	root.querySelector('[data-rally-ics]')?.addEventListener('click', () => {
		const arrival = getArrival();
		if (arrival) downloadScheduleIcs(tasks, arrival, getProgress(), todayYmd());
	});
	render();
	document.addEventListener(PROGRESS_EVENT, render);
	onArrivalChange(render);
}

// 시기별 할 일(RallyMap.astro)을 체크·입국일 상태로 칠한다: 시기 탭(주소 #시기id·#t-할일id 와 연동), 도장, 지금 할 일 카드, 지남 표시, 구간 도장, 도장 수, 첫 방문 안내.
import { arrivalSummary, daysBetween, dLabel, planItem, todayYmd, toDots } from '../lib/due';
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

/** 지금 할 일 카드의 [data-b-*] 칸을 할 일로 채운다 */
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
	const intro = root.querySelector<HTMLElement>('[data-rally-intro]');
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
			const late = li.querySelector<HTMLElement>('[data-rally-late]')!;
			const label = lateLabel(t, done, arrival, today);
			late.hidden = !label;
			late.textContent = label ?? '';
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
		const finish = root.querySelector<HTMLElement>('[data-rally-finish]');
		if (finish) {
			finish.hidden = Boolean(now);
			const left = counts.optionalTotal - counts.optionalDone;
			const opt = finish.querySelector<HTMLElement>('[data-rally-finish-opt]')!;
			opt.hidden = left === 0;
			opt.textContent = `선택 항목 ${left}개가 남아 있어요. 해당될 때만 하면 돼요.`;
		}
		const chip = root.querySelector<HTMLElement>('[data-rally-arrival]');
		if (chip) chip.textContent = arrival ? arrivalSummary(arrival, today) : '입국일 넣기';

		const nowCard = root.querySelector<HTMLElement>('[data-rally-now]');
		if (nowCard) {
			nowCard.hidden = !now;
			if (now) fillTask(nowCard, now, arrival, today);
		}
		// 지금 카드 아래: 지금 구간에서 안 끝낸 기한 있는 일 중 가장 급한 하나 (지금 할 일와 같으면 생략).
		// 입국일이 있으면 날짜가 가까운 순, 없으면 지도 순서의 첫 번째와 기한 문장
		const urgent = root.querySelector<HTMLElement>('[data-rally-urgent]');
		if (urgent) {
			const here = phases.find((p) => p.id === activePhase(phases, done, arrival, today))!;
			const rows = here.tasks
				.filter((t) => !t.optional && !done.has(t.id) && t.due && t.due.kind !== 'none')
				.map((t) => ({ t, date: arrival ? planItem({ id: t.id, phase: t.phase, due: t.due }, arrival).date : null }))
				.sort((x, y) => (x.date ?? '9999').localeCompare(y.date ?? '9999'));
			const top = rows[0];
			urgent.hidden = !top || top.t.id === now?.id;
			if (top) {
				urgent.querySelector('[data-u-title]')!.textContent = top.t.title;
				urgent.querySelector('[data-u-when]')!.textContent = top.date
					? `${dLabel(daysBetween(today, top.date))} · ${toDots(top.date).slice(5)}까지`
					: (top.t.deadline ?? '');
				urgent.querySelector<HTMLAnchorElement>('[data-u-link]')!.href = `/tasks/${top.t.id}/`;
			}
		}

		// 첫 방문(입국일·도장 없음)에만 안내. /?intro면 기록이 있어도 보이되, 닫았으면 숨긴다
		if (intro) {
			const forced = new URLSearchParams(location.search).has('intro');
			intro.hidden = introDismissed() || (!forced && (Boolean(arrival) || done.size > 0));
		}

		// 처음 그릴 때 한 번: 할 일 페이지에서 #t-… 로 돌아왔으면 그 줄을 화면 가운데로 (안내가 보이면 안내부터 읽게 둔다)
		if (!scrolled && (!intro || intro.hidden) && location.hash.startsWith('#t-')) {
			scrolled = true;
			document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'center', inline: 'nearest' });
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

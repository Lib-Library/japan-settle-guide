// 랠리 지도(RallyMap.astro)를 체크·입국일 상태로 칠한다: 도장, 지금 할 일 말풍선, 지남 표시, 구간 도장, 도장 수, 첫 방문 안내.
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

		// 말풍선은 하나뿐이라 지금 할 일 노드 안으로 옮긴다 (구간 페이지에서는 다른 구간이면 숨김)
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
		// 지금 카드 아래: 지금 구간에서 안 끝낸 기한 있는 일 중 가장 급한 하나 (지금 할 일와 같으면 생략).
		// 입국일이 있으면 날짜가 가까운 순, 없으면 지도 순서의 첫 번째와 기한 문장
		const urgent = root.querySelector<HTMLElement>('[data-rally-urgent]');
		if (urgent) {
			const here = phases.find((p) => p.id === activePhase(phases, done, arrival, today))!;
			const rows = here.tasks
				.filter((t) => !done.has(t.id) && t.due && t.due.kind !== 'none')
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

		// 처음 그릴 때 한 번 화면 가운데로: 할 일 페이지에서 #t-… 로 돌아왔으면 그 줄, 아니면 지금 할 일 (안내가 보이면 안내부터 읽게 둔다)
		if (!scrolled && (!intro || intro.hidden)) {
			const back = location.hash.startsWith('#t-') ? document.getElementById(location.hash.slice(1)) : null;
			// 좁은 화면은 맨 위의 지금 할 일 카드가 안내하므로 지금 줄로 끌고 가지 않는다
			const target = back ?? (full && matchMedia('(min-width: 72rem)').matches ? host : null);
			if (target) {
				scrolled = true;
				target.scrollIntoView({ block: 'center', inline: 'nearest' });
			}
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

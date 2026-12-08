// 입국일과 체크 상태로 시기 흐름(PhaseFlow.astro)의 현재 시기와 권장 날짜를 채운다.
// 마크업은 컴포넌트가 미리 그려 두고, 이 파일은 그 페이지에 있는 부분만 채운다.
import { addDays, currentPhase, formatKo, PHASE_WINDOW_DAYS, todayYmd } from '../lib/due.ts';
import { getArrival, onArrivalChange } from './arrival.ts';
import { getProgress, PROGRESS_EVENT } from './checklist.ts';
import { PHASES } from '../lib/taxonomy.ts';

interface TaskMeta {
	id: string;
	phase: string;
}

let tasks: TaskMeta[] = [];

const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel)!;

function render() {
	const arrival = getArrival();
	const today = todayYmd();
	const progress = getProgress();
	const done = new Set(Object.keys(progress).filter((id) => progress[id]));

	// 지금 시기: 입국일이 있으면 날짜로, 없으면 다 끝내지 않은 첫 시기
	const phase = arrival
		? currentPhase(arrival, today)
		: (PHASES.map((p) => p.id as string).find((p) => tasks.some((t) => t.phase === p && !done.has(t.id))) ??
			'pre-arrival');
	document.querySelectorAll<HTMLElement>('[data-home-phase]').forEach((li) => {
		const here = li.dataset.homePhase === phase;
		li.classList.toggle('is-current', here);
		$('.home-here', li).hidden = !here;
		const days = PHASE_WINDOW_DAYS[li.dataset.homePhase!];
		$('[data-phase-when]', li).textContent =
			arrival && days ? `${formatKo(addDays(arrival, days), today)}까지 권장` : '';
	});
}

export function initHome() {
	const data = document.getElementById('jsg-home-data');
	if (!data) return;
	tasks = JSON.parse(data.textContent ?? '[]') as TaskMeta[];
	render();
	onArrivalChange(render);
	document.addEventListener(PROGRESS_EVENT, render);
}

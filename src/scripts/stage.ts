// 할 일 페이지(스테이지): 진행 칸 표시, 아래 고정 버튼, 도장 받기·취소, 도장 획득 대화상자.
import { daysBetween, dLabel, planItem, todayYmd, toDots } from '../lib/due';
import { buildRally, nextInMap, phaseComplete, stampCounts, type RallyTask } from '../lib/rally';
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
	const bottom = document.querySelector<HTMLElement>('[data-stage-bottom]')!;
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
		bottom.hidden = nextLink.hidden && finalBtn.hidden;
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
	// 짧은 페이지는 맨 아래까지 내려도 마지막 구역이 가운데에 못 들어온다: 끝까지 내리면 마지막 칸으로
	window.addEventListener(
		'scroll',
		() => {
			if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2 && step !== sections.length - 1) {
				step = sections.length - 1;
				paint();
			}
		},
		{ passive: true },
	);

	const dialog = document.querySelector<HTMLDialogElement>('[data-stamp-dialog]')!;
	const $ = <T extends HTMLElement = HTMLElement>(s: string) => dialog.querySelector<T>(s)!;

	let wasComplete = false; // 이 도장을 찍기 전에 구간이 이미 완주였는지

	function openDialog() {
		const done = doneSet();
		const counts = stampCounts(phases, done);
		const today = todayYmd();
		// 이 도장으로 구간이 끝났으면 큰 도장을 구간 도장으로 바꿔 보여 준다
		const complete = !wasComplete && phaseComplete(phase, done);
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
		const nx = nextInMap(phases, id, done);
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
			wasComplete = phaseComplete(phase, doneSet());
			markDone(id, true);
			openDialog();
		} else if (target.closest('[data-stamp-undo]')) {
			markDone(id, false);
		}
	});
	// "완료로 표시" 체크박스로 끝내도 같은 도장 화면을 연다. checklist.ts가 저장하기 전에(캡처 단계) 완주 여부를 기억하고,
	// 저장이 끝난 다음 틱에 연다
	document.addEventListener(
		'change',
		(e) => {
			const input = e.target as HTMLInputElement;
			if (!input.matches?.('.task-check') || input.dataset.taskId !== id || !input.checked) return;
			wasComplete = phaseComplete(phase, doneSet());
			setTimeout(openDialog, 0);
		},
		true,
	);
	$('[data-sd-close]').addEventListener('click', () => dialog.close());
	// 바깥(배경)을 누르면 닫는다. dialog 자신의 여백 클릭도 target이 dialog라 좌표로 구분
	dialog.addEventListener('click', (e) => {
		if (e.target !== dialog) return;
		const r = dialog.getBoundingClientRect();
		if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
	});
	// 닫히면 도장 받기 버튼이 숨겨졌으므로 "도장 취소"로 초점을 돌린다
	dialog.addEventListener('close', () => document.querySelector<HTMLElement>('[data-stamp-done] [data-stamp-undo]')?.focus());

	paint();
	document.addEventListener(PROGRESS_EVENT, paint);
	onArrivalChange(paint);
}

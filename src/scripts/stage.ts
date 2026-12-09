// 할 일 페이지: 도장 받기·취소, 도장 획득 대화상자.
import { daysBetween, planItem, todayYmd, toDots } from '../lib/due';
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

	function paint() {
		const done = doneSet().has(id);
		document.querySelectorAll<HTMLElement>('[data-stamp-btn]').forEach((b) => (b.hidden = done));
		document.querySelectorAll<HTMLElement>('[data-stamp-done]').forEach((b) => (b.hidden = !done));
		// 위쪽 상태 줄: 도장 전엔 아래 도장 칸으로 가는 링크, 도장 후엔 취소 (취소는 위쪽 한 곳에만 둔다)
		document.querySelectorAll<HTMLElement>('[data-stamp-todo]').forEach((b) => (b.hidden = done));
		document.querySelector('[data-stamp-status]')?.classList.toggle('is-done', done);
		const state = document.querySelector('[data-stamp-state]');
		if (state) state.textContent = done ? '도장 받음' : '도장 전';
	}

	const dialog = document.querySelector<HTMLDialogElement>('[data-stamp-dialog]')!;
	const $ = <T extends HTMLElement = HTMLElement>(s: string) => dialog.querySelector<T>(s)!;

	let wasComplete = false; // 이 도장을 찍기 전에 구간이 이미 완주였는지

	function openDialog() {
		const done = doneSet();
		const counts = stampCounts(phases, done);
		const today = todayYmd();
		// 이 도장으로 구간이 끝났으면 큰 도장을 구간 도장으로 바꿔 보여 준다
		const complete = !wasComplete && phaseComplete(phase, done);
		$('[data-stamp-sub]').textContent = complete ? `${phase.label} 완주` : (me.term?.ja ?? phase.label);
		$('[data-stamp-date]').textContent = toDots(today);
		$('[data-sd-title]').textContent = complete ? `${phase.label}을 모두 마쳤어요` : `${me.short} 도장을 찍었어요`;
		const item = dueItem();
		const left = item?.date && item.kind !== 'window' ? daysBetween(today, item.date) : 0;
		$('[data-sd-note]').hidden = left <= 0;
		$('[data-sd-note]').textContent = left > 0 ? `기한 ${left}일을 남기고 끝냈어요.` : '';
		$('[data-sd-phase-label]').textContent = phase.label;
		$('[data-sd-phase]').textContent = `${counts.byPhase[phase.id].done} / ${counts.byPhase[phase.id].total}`;
		$('[data-sd-all]').textContent = `${counts.done} / ${counts.total}`;
		const nx = nextInMap(phases, id, done);
		$('[data-sd-next]').hidden = !nx;
		if (nx) {
			$('[data-sd-next-title]').textContent = nx.title;
			$<HTMLAnchorElement>('[data-sd-next]').href = `/tasks/${nx.id}/`;
		}
		// 이어서 할 일이 없으면 아래 "시기별 할 일 보기"만 남긴다
		$<HTMLAnchorElement>('[data-sd-continue]').hidden = !nx;
		if (nx) $<HTMLAnchorElement>('[data-sd-continue]').href = `/tasks/${nx.id}/`;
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
			if (dialog.open) dialog.close();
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
	dialog.addEventListener('close', () => document.querySelector<HTMLElement>('[data-stamp-undo]:not([hidden])')?.focus());

	paint();
	document.addEventListener(PROGRESS_EVENT, paint);
	onArrivalChange(paint);
}

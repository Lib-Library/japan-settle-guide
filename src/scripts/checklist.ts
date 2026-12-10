// 체크리스트 진행 상황을 localStorage에 저장/복원하고 진행률 막대를 갱신한다.
// 저장 형식: { "<task id>": "2026-12-10" | true, ... }  — 키는 tasks 폴더의 파일 이름. 값은 완료한 날(없으면 true: 날짜 기록 전에 찍은 도장).
// 값이 참인지만 보는 코드가 대부분이라 true와 날짜 문자열을 같은 '완료'로 다룬다.
import { todayYmd } from '../lib/due.ts';

const STORAGE_KEY = 'jsg:progress:v1';
/** 진행 상황이 바뀌면 document에 보내는 이벤트 (마감 일정 등이 다시 그린다) */
export const PROGRESS_EVENT = 'jsg:progress';

type Progress = Record<string, boolean | string>;

/** 저장된 문자열을 읽는다. 깨진 값('null', 배열 등)은 빈 진행 상황으로 본다. */
export function parseProgress(raw: string | null): Progress {
	if (!raw) return {};
	const value: unknown = JSON.parse(raw);
	return value && typeof value === 'object' && !Array.isArray(value) ? (value as Progress) : {};
}

export function loadProgress(): Progress {
	try {
		return parseProgress(localStorage.getItem(STORAGE_KEY));
	} catch {
		// 시크릿 모드 등에서 저장소를 쓸 수 없어도 페이지는 정상 동작해야 한다.
		return {};
	}
}

function save(progress: Progress) {
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
	} catch {
		/* 저장 실패는 무시 (이번 방문 동안만 유지) */
	}
}

let progress: Progress = {};

/** 지금 화면의 진행 상황 (저장소를 못 써도 이번 방문 동안의 체크가 들어 있다) */
export const getProgress = (): Progress => progress;

function render() {
	document.querySelectorAll<HTMLInputElement>('input[data-task-id]').forEach((input) => {
		const done = Boolean(progress[input.dataset.taskId!]);
		input.checked = done;
	});
	// 체크박스가 없는 읽기 전용 줄(주제 페이지)도 같은 저장소로 완료 표시를 한다.
	document.querySelectorAll<HTMLElement>('[data-task-card]').forEach((el) => {
		el.classList.toggle('is-done', Boolean(progress[el.dataset.taskCard!]));
	});

	document.querySelectorAll<HTMLElement>('[data-progress]').forEach((el) => {
		const ids = (el.dataset.progress ?? '').split(',').filter(Boolean);
		const done = ids.filter((id) => progress[id]).length;
		const pct = ids.length ? Math.round((done / ids.length) * 100) : 0;
		const doneEl = el.querySelector('[data-progress-done]');
		if (doneEl) doneEl.textContent = String(done);
		el.querySelector('[role="progressbar"]')?.setAttribute('aria-valuenow', String(done));
		el.querySelector<HTMLElement>('.progress-fill')?.style.setProperty('transform', `scaleX(${pct / 100})`);
		el.style.setProperty('--pct', `${pct}%`); // 원형 진행 표시(.task-ring)용
		el.classList.toggle('is-complete', ids.length > 0 && done === ids.length);
	});

	document.dispatchEvent(new CustomEvent(PROGRESS_EVENT));
}

/** 새로 그린 체크칸(사이드 패널 등)을 저장된 진행 상황에 맞춘다. initChecklist 뒤에 부른다. */
export const syncChecklist = render;

/** 완료한 날(YYYY-MM-DD). 날짜 기록 전에 찍은 도장은 알 수 없어 undefined */
export function doneDate(id: string): string | undefined {
	const v = progress[id];
	return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined;
}

/** 체크박스가 아닌 곳(도장 받기 버튼 등)에서 완료를 표시하거나 취소한다. 저장·다시 그리기는 체크박스와 같다. */
export function markDone(id: string, on: boolean) {
	if (on) progress[id] = todayYmd();
	else delete progress[id];
	save(progress);
	render();
}

/** 체크 표시·준비물 체크를 모두 지운다 (진행 상황 초기화) */
export function resetProgress() {
	progress = {};
	save(progress);
	render();
}

let initialized = false;

export function initChecklist() {
	if (initialized) return;
	initialized = true;
	progress = loadProgress();
	render();

	document.addEventListener('change', (e) => {
		const input = e.target as HTMLInputElement;
		if (!input.matches?.('input[data-task-id]')) return;
		const id = input.dataset.taskId!;
		markDone(id, input.checked);
	});

	document.addEventListener('click', (e) => {
		const target = e.target as HTMLElement;
		const dialog = document.querySelector<HTMLDialogElement>('[data-reset-confirm]');
		if (target.closest('[data-progress-reset]')) {
			dialog?.showModal();
		} else if (!dialog?.open) {
			return;
		} else if (target.closest('[data-reset-yes]')) {
			resetProgress();
			dialog.close();
			// 초기화는 페이지 아래쪽에서 누르므로, 처음 모습이 보이도록 맨 위로 올린다
			window.scrollTo({ top: 0, behavior: 'instant' });
		} else if (target.closest('[data-reset-cancel]')) {
			dialog.close();
		} else if (target === dialog) {
			// 창 바깥(배경)을 누르면 닫는다. 창 자신의 여백 클릭은 좌표로 구분
			const r = dialog.getBoundingClientRect();
			if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
		}
	});

	// 다른 탭에서 체크한 내용도 반영
	window.addEventListener('storage', (e) => {
		if (e.key !== STORAGE_KEY) return;
		progress = loadProgress();
		render();
	});

	// 뒤로 가기(bfcache)로 돌아온 페이지는 얼어 있던 값을 들고 있다: 저장소를 다시 읽어 다른 페이지의 도장을 덮어쓰지 않게 한다
	window.addEventListener('pageshow', (e) => {
		if (!e.persisted) return;
		try {
			progress = parseProgress(localStorage.getItem(STORAGE_KEY));
		} catch {
			/* 저장소를 못 읽으면 메모리 값을 유지 */
		}
		render();
	});
}

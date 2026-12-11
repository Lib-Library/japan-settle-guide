// 할 일 페이지: 도장 받기·취소. 도장을 받으면 도장 칸 자리에 큰 도장·진행 현황·이어서 할 일을 보여 준다 (팝업 없음).
import { daysBetween, planItem, todayYmd, toDots } from '../lib/due';
import { buildRally, nextInMap, phaseComplete, stampCounts, type RallyTask } from '../lib/rally';
import { getArrival, onArrivalChange } from './arrival';
import { doneDate, getProgress, markDone, PROGRESS_EVENT } from './checklist';

/** 도장 안 글자가 6자를 넘으면 두 줄로 나눈다: ・이나 띄어쓰기 뒤 중 가운데에 가까운 곳, 없으면 가운데 */
export function splitStampSub(s: string): string {
	if (s.length <= 6) return s;
	const mid = s.length / 2;
	let cut = Math.floor(mid); // 홀수면 위 줄을 짧게: 在留資格/認定証明書
	let best = Infinity;
	for (let i = 1; i < s.length; i++) {
		if ((s[i - 1] === '・' || s[i - 1] === ' ') && Math.abs(i - mid) < best) (best = Math.abs(i - mid)), (cut = i);
	}
	return `${s.slice(0, cut).trim()}\n${s.slice(cut).trim()}`;
}

export function initStage(id: string, tasks: RallyTask[]) {
	const phases = buildRally(tasks);
	const me = tasks.find((t) => t.id === id)!;
	const phase = phases.find((p) => p.id === me.phase)!;
	const isLast = phases.flatMap((p) => p.tasks).at(-1)?.id === id;
	const doneSet = () => {
		const p = getProgress();
		return new Set(Object.keys(p).filter((k) => p[k]));
	};
	const dueItem = () => {
		const arrival = getArrival();
		return arrival ? planItem({ id, phase: me.phase, due: me.due }, arrival) : null;
	};

	const result = document.querySelector<HTMLElement>('[data-stamp-result]')!;
	const $ = <T extends HTMLElement = HTMLElement>(s: string) => result.querySelector<T>(s)!;

	let fresh = false; // 방금 이 화면에서 도장을 찍었는지 (그때만 눌리는 효과와 구간 완주 문구)

	function fill() {
		const done = doneSet();
		const counts = stampCounts(phases, done);
		const complete = fresh && !me.optional && phaseComplete(phase, done); // 선택 항목 도장은 시기 완주가 아니다
		const sub = complete ? `${phase.label} 완주` : (me.term?.ja ?? phase.label);
		result.toggleAttribute('data-phase-complete', complete);
		$('[data-stamp-sub]').textContent = splitStampSub(sub);
		$('[data-stamp-sub]').closest('.stamp')?.toggleAttribute('data-long', sub.length > 6);
		$('[data-stamp-date]').textContent = toDots(doneDate(id) ?? todayYmd()); // 날짜 기록 전에 찍은 도장은 오늘로 보인다
		$('[data-sd-title]').textContent = complete ? `${phase.label} 할 일을 모두 마쳤습니다` : `${me.short} 완료`;
		const item = dueItem();
		const left = item?.date && item.kind !== 'window' ? daysBetween(todayYmd(), item.date) : 0;
		const mine = counts.byPhase[phase.id];
		const optLeft = mine.optionalTotal - mine.optionalDone;
		const notes = [
			me.optional ? '선택 항목은 완료한 일 개수에 포함되지 않습니다.' : left > 0 ? `기한보다 ${left}일 먼저 끝냈습니다.` : '',
			complete && optLeft > 0 ? `선택 항목 ${optLeft}개가 남아 있습니다.` : '',
		].filter(Boolean);
		$('[data-sd-note]').hidden = notes.length === 0;
		$('[data-sd-note]').textContent = notes.join(' ');
		const show = (key: string, d: number, t: number) => {
			$(`[data-sd-${key}]`).textContent = `${d} / ${t}`;
			$(`[data-sd-${key}-fill]`).style.width = `${t ? Math.round((d / t) * 100) : 0}%`;
		};
		$('[data-sd-phase-label]').textContent = phase.label;
		show('phase', mine.done, mine.total);
		show('all', counts.done, counts.total);
		// 이어서 할 일이 없으면 버튼은 시기별 할 일 목록으로
		const nx = nextInMap(phases, id);
		const go = $<HTMLAnchorElement>('[data-sd-continue]');
		if (isLast) return go.setAttribute('hidden', ''); // 마지막 할 일: 이어지는 일이 없어 버튼을 두지 않는다
		go.href = nx ? `/tasks/${nx.id}/` : '/';
		go.textContent = nx ? '다음 할 일 보기' : '체크리스트 보기';
		go.title = nx ? nx.title : '';
	}

	function paint() {
		const done = doneSet().has(id);
		document.querySelectorAll<HTMLElement>('[data-stamp-btn]').forEach((b) => (b.hidden = done));
		document.querySelectorAll<HTMLElement>('[data-stamp-done]').forEach((b) => (b.hidden = !done));
		// 위쪽 상태 줄: 도장 전엔 아래 도장 칸으로 가는 링크, 도장 후엔 취소
		document.querySelectorAll<HTMLElement>('[data-stamp-todo]').forEach((b) => (b.hidden = done));
		document.querySelector('[data-stamp-status]')?.classList.toggle('is-done', done);
		result.classList.toggle('is-fresh', done && fresh);
		if (done) fill();
	}

	document.addEventListener('click', (e) => {
		const target = e.target as HTMLElement;
		if (target.closest('[data-stamp-btn]')) {
			fresh = true;
			markDone(id, true);
			// 누른 버튼이 사라지므로 결과 제목으로 초점을 옮긴다 (화면 읽기 프로그램에도 알려진다)
			$('[data-sd-title]').focus();
		} else if (target.closest('[data-stamp-undo]')) {
			fresh = false;
			markDone(id, false);
			document.querySelector<HTMLElement>('[data-stamp-btn]:not([hidden])')?.focus();
		}
	});

	paint();
	document.addEventListener(PROGRESS_EVENT, paint);
	onArrivalChange(paint);
}

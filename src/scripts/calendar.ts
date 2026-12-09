// 브라우저에서 .ics 파일을 만들어 내려받게 한다 (서버 없음).
import { isPastPreArrival, isShown, planItem, type PlanTask } from '../lib/due.ts';
import { buildIcs, taskEvent, type IcsEvent } from '../lib/ics.ts';

export function downloadIcs(events: IcsEvent[], filename: string) {
	const blob = new Blob([buildIcs(events, new Date())], { type: 'text/calendar;charset=utf-8' });
	const url = URL.createObjectURL(blob);
	const a = Object.assign(document.createElement('a'), { href: url, download: filename });
	document.body.append(a);
	a.click();
	a.remove();
	// iOS는 캘린더 가져오기 화면이 늦게 열리므로 넉넉히 기다린 뒤 해제한다
	setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const BADGE: Record<string, string> = { estimate: '예상' };

/** 날짜가 있고 아직 안 한 일을 모두 캘린더 파일로 (홈·마감 일정의 "캘린더에 넣기"가 같이 쓴다) */
export function downloadScheduleIcs(tasks: (PlanTask & { title: string })[], arrival: string, progress: Record<string, boolean>, today: string) {
	const events = tasks
		.map((t) => ({ t, it: planItem(t, arrival) }))
		.filter(({ t, it }) => isShown(it) && !progress[t.id] && !isPastPreArrival(it, today))
		.map(({ t, it }) => taskEvent(t, it, location.origin));
	downloadIcs(events, 'japan-settle-guide.ics');
}

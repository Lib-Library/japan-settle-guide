// 할 일의 "내 마감일" 상자([data-my-due])를 채운다. 할 일 페이지와 사이드 패널(drawer.ts)이 함께 쓴다.
import { daysBetween, dLabel, formatKo, planItem, todayYmd, type Due, type PlanItem } from '../lib/due';
import { taskEvent } from '../lib/ics';
import { editArrival, getArrival, onArrivalChange } from './arrival';
import { BADGE, downloadIcs } from './calendar';

export function initMyDue(box: HTMLElement) {
	let current: PlanItem | null = null;

	function render() {
		// 사이드 패널의 내용이 바뀌어 떨어져 나간 상자는 더 그리지 않는다
		if (!box.isConnected) return;
		const arrival = getArrival();
		const result = box.querySelector<HTMLElement>('[data-my-due-result]')!;
		const empty = box.querySelector<HTMLElement>('[data-my-due-empty]')!;
		// 입력칸에서 저장하면 입력칸이 숨겨지므로, 포커스를 결과 날짜로 옮긴다
		if (arrival && empty.contains(document.activeElement)) {
			setTimeout(() => box.querySelector<HTMLElement>('[data-my-due-text]')!.focus());
		}
		empty.hidden = Boolean(arrival);
		result.hidden = !arrival;
		if (!arrival) return;
		const { id, phase, due, deadline } = box.dataset;
		current = planItem({ id: id!, phase: phase!, due: due ? (JSON.parse(due) as Due) : undefined }, arrival);
		const today = todayYmd();
		const left = daysBetween(today, current.date!);
		const d = box.querySelector<HTMLElement>('[data-my-due-d]')!;
		d.textContent = dLabel(left);
		d.classList.toggle('is-late', left < 0);
		box.querySelector('[data-my-due-text]')!.textContent = `${formatKo(current.date!, today)}까지`;
		const badge = box.querySelector<HTMLElement>('[data-my-due-badge]')!;
		badge.hidden = !BADGE[current.kind];
		badge.textContent = BADGE[current.kind] ?? '';
		const basis =
			current.kind === 'estimate'
				? `입국일로 어림한 날짜예요. 실제 기준: ${deadline}`
				: current.kind === 'window'
					? `이 사이트가 권하는 시기예요 (법정 기한 아님). 기준: ${deadline}`
					: `기준: ${deadline}`;
		box.querySelector('[data-my-due-basis]')!.textContent = basis;
	}

	render();
	onArrivalChange(render);
	// 결과 대신 입력칸을 다시 보여 준다. 저장하면 onArrivalChange로 결과 화면으로 돌아온다.
	box.querySelector('[data-my-due-edit]')?.addEventListener('click', () => {
		box.querySelector<HTMLElement>('[data-my-due-result]')!.hidden = true;
		box.querySelector<HTMLElement>('[data-my-due-empty]')!.hidden = false;
		editArrival(box.querySelector<HTMLElement>('[data-arrival]')!);
	});
	box.querySelector('[data-ics-one]')?.addEventListener('click', () => {
		if (!current) return;
		downloadIcs([taskEvent({ id: box.dataset.id!, title: box.dataset.title! }, current, location.origin)], `${box.dataset.id}.ics`);
	});
}

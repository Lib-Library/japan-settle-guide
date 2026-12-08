// 스탬프북(마감 일정 맨 위): 구간별 도장 칠하기(입국일이 있으면 기한 지남·7일 안 칸 표시), 공유 이미지 만들기·공유·저장, 사이트 주소 보내기.
import { arrivalSummary, groupSchedule, planItem, todayYmd } from '../lib/due';
import { buildRally, phaseComplete, stampCounts, type RallyTask } from '../lib/rally';
import { getArrival, onArrivalChange } from './arrival';
import { getProgress, PROGRESS_EVENT } from './checklist';
import { drawStampCard } from './share-card';

const FILE_NAME = 'japan-settle-stamps.png';

function storageOk() {
	try {
		localStorage.setItem('jsg:progress:v1', localStorage.getItem('jsg:progress:v1') ?? '{}');
		return true;
	} catch {
		return false;
	}
}

export function initStampBook() {
	const root = document.querySelector<HTMLElement>('[data-book]');
	if (!root) return;
	const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!;
	const tasks = JSON.parse($('[data-book-data]').textContent ?? '[]') as RallyTask[];
	const phases = buildRally(tasks).filter((p) => p.tasks.length > 0);
	const status = $('[data-book-status]');
	$('[data-book-storage]').hidden = storageOk();

	function summary() {
		const p = getProgress();
		const done = new Set(Object.keys(p).filter((k) => p[k]));
		const counts = stampCounts(phases, done);
		const arrival = getArrival();
		const sub = arrival ? `${arrivalSummary(arrival, todayYmd())} · 도장 ${counts.done}개` : `도장 ${counts.done}개`;
		return { done, counts, sub };
	}

	function render() {
		const { done, counts, sub } = summary();
		const arrival = getArrival();
		const g = arrival ? groupSchedule(tasks.map((t) => planItem(t, arrival)), todayYmd(), done) : null;
		const overdue = new Set(g?.overdue.map((it) => it.id));
		const soon = new Set(g?.thisWeek.map((it) => it.id));
		root.querySelectorAll<HTMLElement>('[data-book-cell]').forEach((c) => {
			const id = c.dataset.bookCell!;
			c.dataset.done = String(done.has(id));
			c.dataset.due = overdue.has(id) ? 'overdue' : soon.has(id) ? 'soon' : '';
		});
		$('[data-book-total]').textContent = `${counts.done} / ${counts.total}`;
		root.querySelectorAll<HTMLElement>('[data-book-phase]').forEach((el) => {
			const p = phases.find((x) => x.id === el.dataset.bookPhase)!;
			el.querySelector('[data-book-count]')!.textContent = `${counts.byPhase[p.id].done} / ${counts.byPhase[p.id].total}`;
			el.dataset.complete = String(phaseComplete(p, done));
		});
		$('[data-book-sub]').textContent = sub;
	}

	let file: File | null = null;
	$('[data-book-make]').addEventListener('click', async () => {
		const btn = $<HTMLButtonElement>('[data-book-make]');
		status.textContent = '';
		btn.disabled = true;
		try {
			const { counts, sub } = summary();
			const png = await drawStampCard({
				headline: '일본 정착 스탬프 랠리',
				sub,
				phases: phases.map((p) => ({ label: `${p.no}구간 · ${p.label}`, ...counts.byPhase[p.id] })),
				footer: ['일본 정착 기초 가이드', location.host],
			});
			file = new File([png], FILE_NAME, { type: 'image/png' });
			const img = $<HTMLImageElement>('[data-book-img]');
			URL.revokeObjectURL(img.src);
			img.src = URL.createObjectURL(png);
			img.alt = `도장 ${counts.done}개 스탬프북 요약 이미지`;
			$<HTMLAnchorElement>('[data-book-save]').href = img.src;
			// 공유 시트는 사용자가 누른 순간에 열어야 해서 버튼을 따로 둔다 (만들기를 기다리는 사이 Safari가 막는다)
			$('[data-book-share]').hidden = !navigator.canShare?.({ files: [file] });
			$('[data-book-made]').hidden = false;
		} catch {
			status.textContent = '이미지를 만들지 못했습니다.';
		} finally {
			btn.disabled = false;
		}
	});
	$('[data-book-share]').addEventListener('click', () => {
		if (!file) return;
		navigator.share({ files: [file], text: `${location.origin}/` }).catch((e) => {
			if (e.name !== 'AbortError') status.textContent = '공유하지 못했습니다. 이미지 저장을 이용하세요.';
		});
	});
	$('[data-book-link]').addEventListener('click', () => {
		const url = `${location.origin}/`;
		if (navigator.share) {
			navigator.share({ url }).catch(() => {});
			return;
		}
		if (!navigator.clipboard) {
			status.textContent = `주소: ${url}`;
			return;
		}
		navigator.clipboard.writeText(url).then(
			() => (status.textContent = '사이트 주소를 복사했어요.'),
			() => (status.textContent = `주소를 복사하지 못했습니다: ${url}`),
		);
	});

	render();
	document.addEventListener(PROGRESS_EVENT, render);
	onArrivalChange(render);
}

// 할 일을 끝낸 뒤 "다음 할 일"을 고른다. 체크할 때마다 다시 고르고, 이 할 일을 끝냈으면 완료 버튼 아래에 알려 준다.
// 할 일 페이지(document)와 사이드 패널(패널 안쪽 요소)이 함께 쓴다.
import { nextTask } from '../lib/taxonomy';
import { getProgress, PROGRESS_EVENT } from './checklist';

export type Flow = { id: string; title: string; phase: string; phaseLabel: string; optional?: boolean };

export function initTaskNext(root: ParentNode & Node, flow: Flow[], id: string) {
	const $ = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;

	function render() {
		// 사이드 패널이 다른 할 일로 바뀌면 이 듣기는 스스로 거둔다
		if (!root.isConnected) return document.removeEventListener(PROGRESS_EVENT, render);
		const progress = getProgress();
		const done = new Set(Object.keys(progress).filter((k) => progress[k]));
		const next = nextTask(flow, id, done);
		root.querySelectorAll<HTMLAnchorElement>('[data-next-link]').forEach((a) => (a.href = next ? `/tasks/${next.id}/` : '/'));
		$('[data-next-done] [data-next-link]').textContent = next?.title ?? '시기별 할 일 보기';
		$('[data-next-phase]').textContent = next?.phaseLabel ?? '모든 할 일을 마쳤어요';
		$('[data-next-title]').textContent = next?.title ?? '시기별 할 일 보기';
		$('[data-next-done]').hidden = !done.has(id);
		const here = flow.find((t) => t.id === id)!;
		$('[data-next-done-text]').textContent =
			next && next.phase !== here.phase ? `${here.phaseLabel} 할 일을 모두 마쳤어요.` : '완료했어요.';
	}

	document.addEventListener(PROGRESS_EVENT, render);
	render();
}

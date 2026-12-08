// 빌드 때 tasks 컬렉션을 랠리 지도용 데이터로 바꾼다 (astro:content를 쓰므로 검사 스크립트에서는 import하지 않는다).
import { getCollection } from 'astro:content';
import type { Due } from './due.ts';
import { shortOf, type RallyTask } from './rally.ts';

export async function getRallyTasks(): Promise<RallyTask[]> {
	return (await getCollection('tasks')).map((t) => ({
		id: t.id,
		title: t.data.title,
		short: shortOf(t.data.title, t.data.short),
		phase: t.data.phase,
		order: t.data.order,
		optional: t.data.optional,
		due: t.data.due as Due | undefined,
		deadline: t.data.deadline,
		term: t.data.term,
	}));
}

/** <script type="application/json">에 넣을 JSON (</script> 끊김 방지) */
export const toJson = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');

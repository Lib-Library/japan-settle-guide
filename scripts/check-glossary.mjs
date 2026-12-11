// 용어집 데이터(src/content/glossary.yaml) 검사. 사용법: npm run check
// Astro 로더는 YAML 중복 키·없는 할 일 id를 [ERROR]로 찍고 이전 데이터를 남길 수 있어서(캐시가 있으면 빌드가 통과한다) 여기서 확실히 막는다.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const lines = readFileSync(new URL('../src/content/glossary.yaml', import.meta.url), 'utf8').split(/\r?\n/);
const terms = new Map();
let key = null;
for (const line of lines) {
	if (!line.trim() || line.startsWith('#')) continue;
	const k = /^(\S.*):$/.exec(line);
	if (k) {
		key = k[1];
		assert.ok(!terms.has(key), `용어집 중복 원어: ${key}`);
		terms.set(key, {});
		continue;
	}
	const f = /^ {2}(r|meaning|topic|tasks): (.+)$/.exec(line);
	assert.ok(f && key, `용어집 형식 오류: ${line}`);
	terms.get(key)[f[1]] = f[2];
}

for (const [t, x] of terms) {
	for (const field of ['r', 'meaning', 'topic', 'tasks']) assert.ok(x[field], `용어집 ${t}: ${field} 없음`);
	const ids = /^\[(.*)\]$/.exec(x.tasks)?.[1];
	assert.ok(ids !== undefined, `용어집 ${t}: tasks는 [a, b] 형식`);
	for (const id of ids.split(',').map((s) => s.trim()).filter(Boolean)) {
		assert.ok(existsSync(new URL(`../src/content/tasks/${id}.md`, import.meta.url)), `용어집 ${t}: 없는 할 일 ${id}`);
	}
}

console.log(`용어집 검사 통과 (${terms.size}개)`);

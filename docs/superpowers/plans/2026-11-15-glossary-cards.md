# 용어집 카드 화면 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 용어집 90줄 목록을 데이터 파일(`glossary.yaml`) + 원어가 크게 보이는 카드 화면으로 바꾸고, 각 용어에서 관련 할 일로 이동하게 한다.

**Architecture:** 용어를 Astro 콘텐츠 컬렉션 `glossary`(file 로더, 원어를 키로 쓰는 YAML 매핑 — spec의 목록+`t` 필드에서 바꿈: file 로더는 배열 id 중복을 경고만 하지만 YAML 파서는 중복 키에서 오류를 낸다)로 옮기고 `tasks`를 `reference('tasks')`로 연결해 빌드 때 검증한다. `GlossaryCards.astro`가 빌드 시 정적 HTML 카드 격자를 그린다. 브라우저 스크립트는 없다.

**Tech Stack:** Astro 7.3 + Starlight 0.42, astro/zod, js-yaml(Astro 내장), 순수 CSS grid

**Spec:** `docs/superpowers/specs/2026-11-15-glossary-cards-design.md`

## Global Constraints

- 테스트 러너 없음. 검증은 `npm run build` + `npm run check` + 브라우저 확인 (CLAUDE.md)
- tasks 파일명 변경 금지 (CLAUDE.md 규칙 1)
- 일본어는 `原語(한글 독음)` 형식, 국립국어원 표기법 (규칙 6). 기존 독음은 바꾸지 않고 그대로 옮긴다
- 모바일 기준: 3열 이상 표 금지 (규칙 5). 카드 격자는 390px에서 1열
- 카드: 원어 `--sl-text-2xl`·600·`lang="ja"`, 독음 `--sl-color-gray-3`, 아이콘·색 배경·배지 없음 (spec 2절)
- 격자: `repeat(auto-fill, minmax(15rem, 1fr))`, 간격 `0.75rem`, `align-items: start`
- 관련 할 일은 용어당 최대 3개, 용어가 그 할 일의 중심(제출 서류·찾아가는 창구)일 때만
- 카드 수 93 (원래 90줄, 2줄 분할로 +3)

## Review Focus

1. 긴 원어(在留資格認定証明書, 携帯品・別送品申告書)가 좁은 카드에서 넘치지 않고 줄바꿈된다 — `body { word-break: keep-all }`이 일본어에도 걸려 띄어쓰기 없는 원어가 안 꺾이므로 카드 원어에 `word-break: normal`을 준다 (Task 2 Step 4에서 확인)
2. 관련 할 일이 없는 용어는 구분선·빈 목록 없이 끝난다 (Task 2 Step 4)
3. 같은 원어를 YAML에 두 번 쓰면 빌드가 실패한다 — js-yaml이 중복 매핑 키에서 오류를 낸다 (Task 1 Step 6)
4. 없는 할 일 id를 쓰면 빌드가 실패한다 (Task 1 Step 6)
5. 다크 모드에서 흐린 독음이 배경 위에서 읽힌다 (Task 2 Step 5)

---

### Task 1: 용어 데이터 컬렉션과 옮기기

**Files:**
- Create: `src/content/glossary.yaml`
- Modify: `src/content.config.ts` (collections에 `glossary` 추가)
- Modify: `CONTRIBUTING.md:87`, `CLAUDE.md` (규칙 6, 구조 목록)
- 일회용(커밋 안 함): `<scratchpad>/migrate-glossary.mjs`

**Interfaces:**
- Produces: 컬렉션 `glossary`. 항목 `id` = 원어(예: `転入届`), `data` = `{ r: string; meaning: string; topic: TopicId; tasks: { collection: 'tasks'; id: string }[] }`. YAML 매핑 순서 = 화면 순서

- [ ] **Step 1: 옮기기 스크립트 작성** (`<scratchpad>/migrate-glossary.mjs`)

```js
// 사용법: node migrate-glossary.mjs <repo>  → <repo>/src/content/glossary.yaml 초안 + 할 일 후보 출력
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const repo = process.argv[2];
const mdx = readFileSync(join(repo, 'src/content/docs/glossary.mdx'), 'utf8').replace(/\r\n/g, '\n');
const JA = /<Ja t="([^"]+)" r="([^"]+)" \/>/g;
const terms = [];
let topic = null;
for (const line of mdx.split('\n')) {
	const h = /^## .*\(\/topics\/([a-z-]+)\/\)/.exec(line);
	if (h) { topic = h[1]; continue; }
	if (!line.startsWith('- <Ja')) continue;
	const [head, meaningRaw] = line.slice(2).split(' — ');
	const meaning = meaningRaw.replace(/\s*\(\[[^\]]+\]\([^)]+\)\)\s*$/, '').trim(); // 初期費用의 계산기 링크 제거
	const jas = [...head.matchAll(JA)];
	if (jas.length === 1) terms.push({ t: jas[0][1], r: jas[0][2], meaning, topic });
	else {
		// 管理費 / 共益費 — 관리비·공익비, 電気 · ガス · 水道 — 전기·가스·수도 → 뜻을 ·로 나눠 한 장씩
		const parts = meaning.split('·');
		if (parts.length !== jas.length) throw new Error(`분할 실패: ${line}`);
		jas.forEach((m, i) => terms.push({ t: m[1], r: m[2], meaning: parts[i].trim(), topic }));
	}
}
if (terms.length !== 93) throw new Error(`카드 수 ${terms.length} (93이어야 함)`);
for (const x of terms) if (!x.t || !x.r || !x.meaning || !x.topic) throw new Error(`빈 필드: ${JSON.stringify(x)}`);
if (new Set(terms.map((x) => x.t)).size !== terms.length) throw new Error('중복 원어');

// 할 일 후보: 원어가 나오는 tasks 파일
const dir = join(repo, 'src/content/tasks');
const tasks = readdirSync(dir).map((f) => ({ id: f.replace(/\.md$/, ''), text: readFileSync(join(dir, f), 'utf8') }));
for (const x of terms) {
	const hits = tasks.filter((k) => k.text.includes(x.t)).map((k) => k.id);
	console.log(`${x.t}\t${hits.join(', ')}`);
}

const q = (s) => JSON.stringify(s); // YAML은 JSON 문자열을 그대로 받는다
const out = ['# 용어집 카드 데이터. 키 = 원어(중복 금지), 순서 = 화면 순서. 새 용어는 알맞은 주제 위치에 추가', ''];
for (const x of terms) out.push(`${x.t}:`, `  r: ${q(x.r)}`, `  meaning: ${q(x.meaning)}`, `  topic: ${x.topic}`, `  tasks: []`);
writeFileSync(join(repo, 'src/content/glossary.yaml'), out.join('\n') + '\n');
console.log(`\n${terms.length}개 작성`);
```

- [ ] **Step 2: 스크립트 실행**

Run: `node <scratchpad>/migrate-glossary.mjs .`
Expected: 용어별 후보 93줄 + `93개 작성`. 오류가 나면 해당 줄을 고쳐 다시 실행

- [ ] **Step 3: 관련 할 일 채우기**

후보 목록을 보고 `glossary.yaml`의 `tasks: []`를 고친다. 기준: 그 용어가 할 일의 중심(제출하는 서류, 찾아가는 창구)일 때만, 최대 3개. 여러 곳에 지나가듯 나오는 용어(市区町村役所 등)는 `[]`. 예:

```yaml
転入届:
  r: "덴뉴토도케"
  meaning: "전입신고. 살 곳을 정한 날부터 14일 이내"
  topic: registration
  tasks: [tennyu-todoke]
```

- [ ] **Step 4: 컬렉션 등록** (`src/content.config.ts`)

import 줄을 `import { file, glob } from 'astro/loaders';`로, `defineCollection` import에 `reference`를 더하고 collections 끝에 추가:

```ts
	// 용어집 카드. 키(id)가 원어. 관련 할 일 id가 틀리면 빌드가 실패한다.
	glossary: defineCollection({
		loader: file('src/content/glossary.yaml'),
		schema: z.object({
			r: z.string().min(1),
			meaning: z.string().min(1),
			topic: z.enum(TOPIC_IDS),
			tasks: z.array(reference('tasks')).max(3).default([]),
		}),
	}),
```

- [ ] **Step 5: 빌드 확인**

Run: `npm run build`
Expected: 오류 없이 완료 (아직 화면은 예전 MDX 목록)

- [ ] **Step 6: 실패해야 하는 경우 확인 후 되돌리기**

1. `転入届`의 `tasks`를 `[no-such-task]`로 바꾸고 `npm run build` → 실패해야 함. 되돌림
2. 파일 끝에 `転入届:` 항목을 한 번 더 붙이고 `npm run build` → 중복 키로 실패해야 함. 되돌림

어느 쪽이든 빌드가 통과하면 멈추고 원인을 확인한다(검증이 없다는 뜻이므로 스키마 refine이나 check 스크립트 보강이 필요).

- [ ] **Step 7: 문서 수정**

`CONTRIBUTING.md:87`:
```
- 새 일본어 용어를 쓰면 `src/content/glossary.yaml`의 알맞은 주제 위치에도 한 항목 추가합니다 (독음은 용어집 표기에 맞춤). 관련 할 일이 있으면 `tasks`에 파일명을 적습니다.
```
`CLAUDE.md` 규칙 6 끝 `새 용어는 `glossary.mdx`에도 추가.` → `새 용어는 `src/content/glossary.yaml`에도 추가.` 구조 목록 `src/content/docs/` 줄 다음에 `- `src/content/glossary.yaml` — 용어집 카드 데이터(키 = 원어, `tasks`는 빌드 때 검증). 화면은 `GlossaryCards.astro``

- [ ] **Step 8: 커밋하지 않음**

CLAUDE.md에 앞선 작업의 미커밋 변경이 섞여 있고 이 환경은 대화형 `git add -p`를 못 쓴다. 커밋은 Task 2 끝에서 사용자에게 나눌 방법을 확인한 뒤 한다.

---

### Task 2: 카드 화면

**Files:**
- Create: `src/components/GlossaryCards.astro`
- Modify: `src/content/docs/glossary.mdx` (목록 → 컴포넌트), `src/styles/custom.css` (끝에 카드 격자)

**Interfaces:**
- Consumes: Task 1의 `glossary` 컬렉션, `TOPICS`(`src/lib/taxonomy.ts`), `tasks` 컬렉션의 `title`

- [ ] **Step 1: 컴포넌트 작성** (`src/components/GlossaryCards.astro`)

```astro
---
// 용어집 카드: 주제(TOPICS 순서)별 섹션, 카드마다 원어·독음·뜻·관련 할 일. 데이터는 src/content/glossary.yaml.
import { getCollection, getEntry } from 'astro:content';
import { TOPICS } from '../lib/taxonomy';

const terms = await getCollection('glossary');
const sections = await Promise.all(
	TOPICS.map(async (topic) => ({
		topic,
		cards: await Promise.all(
			terms
				.filter((x) => x.data.topic === topic.id)
				.map(async (x) => ({
					...x,
					tasks: await Promise.all(x.data.tasks.map(async (ref) => (await getEntry(ref))!)),
				})),
		),
	})),
);
---

{
	sections
		.filter((s) => s.cards.length > 0)
		.map(({ topic, cards }) => (
			<section class="glossary-section">
				<h2 id={`glossary-${topic.id}`}>{topic.label}</h2>
				<p class="glossary-topic-link">
					<a href={`/topics/${topic.id}/`}>{topic.label} 가이드 보기</a>
				</p>
				<ul class="glossary-grid not-content">
					{cards.map((x) => (
						<li class="home-card glossary-card">
							<p class="glossary-ja" lang="ja">{x.id}</p>
							<p class="glossary-reading">{x.data.r}</p>
							<p class="glossary-meaning">{x.data.meaning}</p>
							{x.tasks.length > 0 && (
								<ul class="glossary-tasks">
									{x.tasks.map((k) => (
										<li>
											<a href={`/tasks/${k.id}/`}>→ {k.data.title}</a>
										</li>
									))}
								</ul>
							)}
						</li>
					))}
				</ul>
			</section>
		))
}
```

`<h2>`는 `not-content` 밖에 둬서 Starlight 목차에 잡히게 한다.

- [ ] **Step 2: MDX 교체** (`src/content/docs/glossary.mdx`)

프론트매터와 안내 문단은 유지하고, `import Ja …` 줄을 `import GlossaryCards from '../../components/GlossaryCards.astro';`로, 첫 `## 입국·체류` 줄부터 파일 끝까지를 `<GlossaryCards />` 한 줄로 바꾼다. `lastVerified`는 그대로 둔다(내용 재대조가 아니므로).

- [ ] **Step 3: 스타일** (`src/styles/custom.css` 끝)

```css
/* 용어집 카드 (GlossaryCards.astro): 원어 하나만 크게, 나머지는 조용하게 */
.glossary-topic-link {
	margin-top: 0.25rem;
	font-size: var(--sl-text-sm);
}
.glossary-grid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
	align-items: start;
	gap: 0.75rem;
	margin: 1rem 0 0;
	padding: 0;
	list-style: none;
}
.glossary-card {
	display: flex;
	flex-direction: column;
	gap: 0.25rem;
}
.glossary-card p {
	margin: 0;
}
.glossary-ja {
	font-size: var(--sl-text-2xl);
	font-weight: 600;
	line-height: 1.3;
	color: var(--sl-color-white);
	/* body의 keep-all은 띄어쓰기 없는 일본어도 안 꺾으므로 원어는 글자 단위로 줄바꿈 */
	word-break: normal;
	overflow-wrap: anywhere;
}
.glossary-reading {
	font-size: var(--sl-text-sm);
	color: var(--sl-color-gray-3);
}
.glossary-meaning {
	margin-top: 0.25rem !important;
}
.glossary-tasks {
	margin: 0.5rem 0 0;
	padding: 0.5rem 0 0;
	border-top: 1px solid var(--sl-color-hairline);
	list-style: none;
	font-size: var(--sl-text-sm);
}
.glossary-tasks a {
	display: inline-flex;
	min-height: 32px;
	align-items: center;
	text-decoration: none;
}
```

- [ ] **Step 4: 빌드·검사**

Run: `npm run build && npm run check`
Expected: 59 pages, 오류 없음. 이어서 `grep -o 'class="home-card glossary-card"' dist/glossary/index.html | wc -l` → `93`, `grep -c 'glossary-tasks' dist/glossary/index.html`이 0보다 큼, 할 일이 없는 카드(簡易書留)에 `glossary-tasks`가 없어야 함

- [ ] **Step 5: 브라우저 확인** (dev 서버, `astro dev --background`)

1. 390px `/glossary/`: 1열, 在留資格認定証明書가 카드 안에서 줄바꿈되고 가로 스크롤 없음 (`document.documentElement.scrollWidth <= innerWidth`)
2. 1280px: 3열, 오른쪽 목차에 주제 9개
3. 할 일 링크 하나를 눌러 해당 할 일 페이지로 이동
4. 다크 모드(`document.documentElement.dataset.theme = 'dark'`)에서 독음이 읽히는지 스크린샷으로 확인
5. 빌드 결과로 검색 확인: `npx astro preview` 후 검색창에 「転入届」 → 용어집 결과가 나옴

- [ ] **Step 6: 커밋 방법 확인**

custom.css·CLAUDE.md에 앞선 작업(입국 전 항목, 탭바, 디자인 다듬기)의 미커밋 변경이 섞여 있다. 사용자에게 커밋 순서·묶음을 확인한 뒤 커밋한다.

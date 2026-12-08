// 데스크톱의 마감 일정 목록에서 할 일을 누르면 페이지를 옮기지 않고 오른쪽 패널로 연다.
// 내용은 /tasks/<id>/ 페이지의 .task-page를 그대로 가져온다 (한 곳에서 고치면 두 곳이 같이 바뀐다).
// 주소는 #task=<id>로 바뀌어 뒤로가기·새로고침·링크 공유가 되고, 좁은 화면에서는 이 패널을 쓰지 않고 원래 페이지로 간다.
import { getArrival } from './arrival';
import { syncChecklist } from './checklist';
import { initMyDue } from './my-due';
import { initTaskNext, type Flow } from './task-next';

const WIDE = '(min-width: 50rem)';
const LINK_RE = /^\/tasks\/([^/]+)\/?$/;
const HASH_RE = /^#task=([a-z0-9-]+)$/;
// 패널 안에서 눌러도 되는 목록: 이 안의 할 일 링크만 가로챈다
const LISTS = '[data-schedule]';

const pages = new Map<string, Document>();
let dlg: HTMLDialogElement;
let body: HTMLElement;
let where: HTMLElement;
let pageLink: HTMLAnchorElement;
let token = 0;

const wide = () => matchMedia(WIDE).matches;
const idOf = (href: string) => LINK_RE.exec(new URL(href, location.href).pathname)?.[1];

async function load(id: string) {
	let doc = pages.get(id);
	if (!doc) {
		const res = await fetch(`/tasks/${id}/`);
		if (!res.ok) throw new Error(String(res.status));
		doc = new DOMParser().parseFromString(await res.text(), 'text/html');
		pages.set(id, doc);
	}
	return doc;
}

async function show(id: string) {
	// 입국일이 없으면 패널 안의 입력칸이 동작하지 않으니 원래 페이지로 간다
	if (!getArrival()) return void (location.href = `/tasks/${id}/`);
	const mine = ++token;
	pageLink.href = `/tasks/${id}/`;
	if (!dlg.open) dlg.showModal();
	body.setAttribute('aria-busy', 'true');
	let doc: Document;
	try {
		doc = await load(id);
	} catch {
		return void (location.href = `/tasks/${id}/`);
	}
	if (mine !== token) return; // 그사이 다른 할 일을 눌렀다

	const page = document.importNode(doc.querySelector('.task-page')!, true) as HTMLElement;
	where.textContent = page.querySelector('.task-page-crumb')?.textContent ?? '';
	page.querySelector('.task-page-crumb')?.remove();
	page.querySelector('.task-page-links')?.remove();
	// 스테이지 진행 칸·도장 버튼·대화상자는 stage.ts가 있어야 동작한다. 패널의 완료 처리는 MyDue 체크박스가 맡는다
	// #stage-stamp 구역은 출처·다음 스테이지 카드도 담고 있어 도장 버튼 묶음(.stage-stamp)과 숨은 "도장" 제목만 지운다
	page.querySelectorAll('.stage-nav, .stage-stamp, #stage-stamp-title, .stage-bottom, [data-stamp-dialog]').forEach((el) => el.remove());
	page.querySelector('#stage-stamp')?.removeAttribute('aria-labelledby');
	// 입국일 바꾸기·전체 일정 링크는 패널에서는 쓰지 않는다 (입국일 입력칸은 이 패널에 연결돼 있지 않다)
	page.querySelector('[data-my-due-result] .arrival-actions')?.remove();
	const title = document.createElement('h2');
	title.id = 'drawer-title';
	title.className = 'drawer-title';
	title.textContent = doc.querySelector('h1')?.textContent ?? '';
	body.replaceChildren(title, page);
	body.scrollTop = 0;
	body.removeAttribute('aria-busy');

	const box = page.querySelector<HTMLElement>('[data-my-due]');
	if (box) initMyDue(box);
	const flow = doc.getElementById('jsg-flow-data')!;
	initTaskNext(page, JSON.parse(flow.textContent ?? '[]') as Flow[], id);
	syncChecklist(); // 새로 그린 체크칸과 준비물 진행률을 저장된 상태에 맞춘다
}

function open(id: string, mode: 'push' | 'replace' | 'none') {
	if (mode !== 'none') history[mode === 'push' ? 'pushState' : 'replaceState']({ drawer: true }, '', `#task=${id}`);
	void show(id);
}

function close() {
	// 우리가 쌓은 기록이면 뒤로 가서 같이 정리하고(popstate가 닫는다), 아니면(링크로 바로 들어온 경우) 그냥 닫는다
	if (history.state?.drawer) history.back();
	else dlg.close();
}

function build() {
	dlg = document.createElement('dialog');
	dlg.className = 'task-drawer';
	dlg.setAttribute('aria-labelledby', 'drawer-title');
	dlg.innerHTML = `
		<div class="drawer-bar">
			<button type="button" class="drawer-close" aria-label="닫기">
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
			</button>
			<span class="drawer-where"></span>
			<a class="drawer-page" href="#">전체 페이지로 열기</a>
		</div>
		<div class="drawer-body"></div>`;
	document.body.append(dlg);
	body = dlg.querySelector('.drawer-body')!;
	where = dlg.querySelector('.drawer-where')!;
	pageLink = dlg.querySelector('.drawer-page')!;

	dlg.addEventListener('click', (e) => {
		const t = e.target as Element;
		if (t === dlg || t.closest('.drawer-close')) return close(); // 바깥(어두운 곳)을 눌러도 닫는다
		const next = t.closest<HTMLAnchorElement>('a[data-next-link]');
		if (!next) return;
		e.preventDefault();
		const id = idOf(next.href);
		if (id) open(id, 'replace');
		else close(); // 모두 끝내서 /my/로 가는 링크: 마감 일정 위에서는 패널만 닫는다
	});
	// Esc로 닫힌 경우도 주소를 되돌린다
	dlg.addEventListener('close', () => {
		if (!HASH_RE.test(location.hash)) return;
		if (history.state?.drawer) history.back();
		else history.replaceState(null, '', location.pathname + location.search);
	});
}

export function initDrawer() {
	// 마감 일정 페이지의 MySchedule이 부른다
	if (dlg || typeof HTMLDialogElement === 'undefined') return;
	build();

	document.addEventListener('click', (e) => {
		if (!wide() || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
		const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="/tasks/"]');
		const id = a && a.closest(LISTS) ? idOf(a.href) : undefined;
		if (!id) return;
		e.preventDefault();
		open(id, 'push');
	});

	window.addEventListener('popstate', () => {
		const id = HASH_RE.exec(location.hash)?.[1];
		if (id && wide()) void show(id);
		else if (dlg.open) dlg.close();
	});

	// 공유받은 #task=<id> 링크: 넓은 화면은 패널로, 좁은 화면은 원래 페이지로
	const first = HASH_RE.exec(location.hash)?.[1];
	if (first) wide() ? open(first, 'none') : location.replace(`/tasks/${first}/`);
}

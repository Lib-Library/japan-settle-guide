// 링크 공유 미리보기 이미지(public/og.png, 1200x630)를 만든다. 사용법: node scripts/make-og.mjs
// 홈 화면의 컴포넌트(도장·지금 할 일 카드·시기 탭)를 SVG로 옮긴 것. 색은 custom.css 라이트 테마 값.
import sharp from 'sharp';

const font = "'Pretendard', 'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
const jaFont = "'Yu Mincho', 'Hiragino Mincho ProN', 'Noto Serif JP', serif";
const indigo = '#213f6b'; // --jsg-indigo
const hanko = '#c8372d'; // --jsg-hanko
const ink = '#1e2124';
const muted = '#58616a';
const line = '#e6e8ea';

const text = (x, y, size, fill, weight, body, extra = '') =>
	`<text x="${x}" y="${y}" font-family="${font}" font-size="${size}" font-weight="${weight}" fill="${fill}" ${extra}>${body}</text>`;

const stamp = (cx, cy, r) => `<g transform="rotate(-8 ${cx} ${cy})">
	<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${hanko}" stroke-width="${r * 0.1}"/>
	<circle cx="${cx}" cy="${cy}" r="${r * 0.8}" fill="none" stroke="${hanko}" stroke-width="${r * 0.025}"/>
	<text x="${cx}" y="${cy}" dy="0.35em" text-anchor="middle" font-family="${jaFont}" font-size="${r * 0.9}" font-weight="700" fill="${hanko}">済</text>
</g>`;

// [이름, 끝낸 수, 전체]: 홈 화면의 시기 탭. 두 번째 탭을 고른 상태
const tabs = [['입국 전', 8, 8], ['입국 후 2주', 0, 11], ['입국 후 3개월', 0, 4], ['입국 후 1년', 0, 3], ['귀국 준비', 0, 3]];
const tabW = 196;
const phaseTabs = tabs.map(([name, done, total], i) => {
	const x = 80 + i * (tabW + 15);
	const on = i === 1;
	return `<rect x="${x}" y="462" width="${tabW}" height="112" rx="14" fill="${on ? '#e9ecf0' : '#ffffff'}" stroke="${on ? indigo : line}" stroke-width="${on ? 4 : 2}"/>
	${text(x + 18, 498, 23, ink, 600, name)}
	<rect x="${x + 18}" y="520" width="${tabW - 36}" height="8" rx="4" fill="${line}"/>
	${done ? `<rect x="${x + 18}" y="520" width="${((tabW - 36) * done) / total}" height="8" rx="4" fill="${indigo}"/>` : ''}
	${text(x + 18, 556, 19, muted, 500, `${done} / ${total}`)}`;
}).join('\n');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
	<rect width="1200" height="630" fill="#ffffff"/>
	<rect x="80" y="56" width="52" height="6" rx="3" fill="${indigo}"/>
	${text(80, 104, 28, indigo, 600, '일본 이주 가이드')}
	${text(80, 178, 54, ink, 700, '일본에 취업한 한국인을 위한')}
	${text(80, 248, 54, ink, 700, '이주 행정 절차 안내 서비스')}
	${stamp(1010, 160, 104)}

	<rect x="80" y="296" width="1040" height="138" rx="16" fill="#ffffff" stroke="${line}" stroke-width="2"/>
	${text(112, 336, 21, indigo, 600, '지금 할 일')}
	${text(112, 376, 30, ink, 600, '전입신고 하기 (주소 등록)')}
	${text(112, 411, 21, muted, 500, '転入届(덴뉴토도케)')}
	<rect x="928" y="334" width="160" height="62" rx="12" fill="${indigo}"/>
	${text(1008, 374, 24, '#ffffff', 600, '할 일 보기', 'text-anchor="middle"')}

	${phaseTabs}
</svg>`;

await sharp(Buffer.from(svg)).png().toFile('public/og.png');
console.log('public/og.png 생성');

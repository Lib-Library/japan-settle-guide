// 스탬프북 진행 상황을 공유용 PNG로 그린다. cost-share-image.ts와 같은 방식: 다크 모드와 상관없이 밝은 카드, 폭 400 × 3배.
export interface StampCard {
	headline: string;
	sub: string;
	phases: { label: string; done: number; total: number }[];
	footer: string[];
}

const WIDTH = 400;
const PAD = 24;
const SCALE = 3;
const FONT = `'Pretendard Variable', Pretendard, -apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif`;
const FONT_JA = `'Noto Sans JP', 'Hiragino Sans', 'Yu Gothic', sans-serif`;
const INDIGO = '#213f6b';
const HANKO = '#c8372d';

export async function drawStampCard(card: StampCard): Promise<Blob> {
	const css = getComputedStyle(document.documentElement);
	const token = (name: string) => css.getPropertyValue(`--krds-color-light-${name}`).trim();
	const ink = token('gray-90');
	const muted = token('gray-60');
	const line = token('gray-20');

	// 글꼴은 글자 범위별로 내려받으므로 그릴 글자를 알려 준다. CDN이 느리면 2초 뒤 시스템 글꼴로 그린다.
	const text = [card.headline, card.sub, ...card.footer, ...card.phases.map((p) => p.label), '0123456789 /'].join('');
	await Promise.race([
		Promise.all([document.fonts.load(`400 16px ${FONT}`, text), document.fonts.load(`700 16px ${FONT}`, text), document.fonts.load(`700 30px ${FONT_JA}`, '済')]).catch(() => {}),
		new Promise((r) => setTimeout(r, 2000)),
	]);

	const height = PAD * 2 + 72 + 12 + 30 + 44 + card.phases.length * 40 + 16 + card.footer.length * 18;
	const canvas = document.createElement('canvas');
	canvas.width = WIDTH * SCALE;
	canvas.height = height * SCALE;
	const ctx = canvas.getContext('2d')!;
	ctx.scale(SCALE, SCALE);
	ctx.fillStyle = '#ffffff';
	ctx.fillRect(0, 0, WIDTH, height);

	// 도장
	let y = PAD;
	ctx.save();
	ctx.translate(PAD + 36, y + 36);
	ctx.rotate(-0.14);
	ctx.strokeStyle = HANKO;
	ctx.lineWidth = 3;
	ctx.beginPath();
	ctx.arc(0, 0, 34, 0, Math.PI * 2);
	ctx.stroke();
	ctx.lineWidth = 1.5;
	ctx.beginPath();
	ctx.arc(0, 0, 28, 0, Math.PI * 2);
	ctx.stroke();
	ctx.fillStyle = HANKO;
	ctx.font = `700 30px ${FONT_JA}`;
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.fillText('済', 0, 1);
	ctx.restore();
	y += 72 + 12;

	ctx.textAlign = 'left';
	ctx.textBaseline = 'alphabetic';
	ctx.fillStyle = ink;
	ctx.font = `700 22px ${FONT}`;
	ctx.fillText(card.headline, PAD, y + 22);
	y += 30;
	ctx.fillStyle = muted;
	ctx.font = `400 15px ${FONT}`;
	ctx.fillText(card.sub, PAD, y + 16);
	y += 44;

	const barWidth = WIDTH - PAD * 2;
	const bar = (x: number, w: number) => {
		ctx.beginPath();
		ctx.roundRect(x, y + 22, w, 8, 4);
		ctx.fill();
	};
	for (const p of card.phases) {
		ctx.fillStyle = ink;
		ctx.font = `700 14px ${FONT}`;
		ctx.fillText(p.label, PAD, y + 14);
		ctx.fillStyle = muted;
		ctx.font = `400 14px ${FONT}`;
		ctx.textAlign = 'right';
		ctx.fillText(`${p.done} / ${p.total}`, WIDTH - PAD, y + 14);
		ctx.textAlign = 'left';
		ctx.fillStyle = line;
		bar(PAD, barWidth);
		if (p.done > 0) {
			ctx.fillStyle = p.done === p.total ? HANKO : INDIGO;
			bar(PAD, Math.max(8, (barWidth * p.done) / p.total));
		}
		y += 40;
	}
	y += 16;

	ctx.fillStyle = muted;
	ctx.font = `400 12px ${FONT}`;
	for (const f of card.footer) {
		ctx.fillText(f, PAD, y + 12);
		y += 18;
	}

	return new Promise((resolve, reject) =>
		canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('이미지를 만들지 못했습니다'))), 'image/png'),
	);
}

// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { unified } from '@astrojs/markdown-remark';
import remarkVerify from './src/plugins/remark-verify.mjs';

const SITE = 'https://japan-settle-guide.lib-library.workers.dev';
// Cloudflare Web Analytics 토큰. 빌드 환경 변수로 넣는다 (docs/analytics.md). 없으면 통계 스크립트를 넣지 않는다.
const CF_BEACON_TOKEN = process.env.PUBLIC_CF_BEACON_TOKEN;

// https://astro.build/config
export default defineConfig({
	site: SITE,
	// 압축기가 min-width를 (width>=…)로 바꾸면 Safari 16.4 미만 아이패드가 화면 폭 규칙을 모두 무시한다
	vite: { build: { cssTarget: 'safari15' } },
	// 스탬프북·마감 일정·시기별 페이지는 홈(시기 탭)으로 합쳤다 (예전 링크·공유 주소용)
	redirects: {
		'/stamps/': '/',
		'/my/': '/',
		'/timeline/': '/',
		'/timeline/pre-arrival/': '/#pre-arrival',
		'/timeline/arrival-2w/': '/#arrival-2w',
		'/timeline/first-3m/': '/#first-3m',
		'/timeline/first-1y/': '/#first-1y',
		'/timeline/leaving/': '/#leaving',
	},
	markdown: {
		// 본문의 [확인 필요]를 배지로 바꾸는 remark 플러그인을 쓰기 위해 unified 처리기를 사용한다.
		processor: unified({ remarkPlugins: [remarkVerify] }),
	},
	integrations: [
		starlight({
			title: '일본 이주 가이드',
			description: '일본에 취업한 한국인을 위한 이주 행정 절차 안내 서비스',
			// 한국어가 기본(루트 경로). 일본어 버전은 src/content/docs/ja/ 에 파일을 추가하고
			// 아래 ja 항목의 주석을 풀면 된다. 번역이 없는 페이지는 한국어로 표시된다.
			defaultLocale: 'root',
			locales: {
				root: { label: '한국어', lang: 'ko' },
				// ja: { label: '日本語', lang: 'ja' },
			},
			head: [
				{
					tag: 'link',
					attrs: {
						rel: 'stylesheet',
						href: 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css',
					},
				},
				{ tag: 'link', attrs: { rel: 'preconnect', href: 'https://fonts.googleapis.com' } },
				{ tag: 'link', attrs: { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: true } },
				{
					tag: 'link',
					attrs: {
						rel: 'stylesheet',
						href: 'https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700&display=swap',
					},
				},
				{ tag: 'meta', attrs: { property: 'og:image', content: `${SITE}/og.png` } },
				...(CF_BEACON_TOKEN
					? [
							{
								tag: 'script',
								attrs: {
									defer: true,
									src: 'https://static.cloudflareinsights.com/beacon.min.js',
									'data-cf-beacon': JSON.stringify({ token: CF_BEACON_TOKEN }),
								},
							},
						]
					: []),
			],
			customCss: ['krds-uiux/resources/css/token/krds_tokens.css', './src/styles/custom.css'],
			pagefind: false,
			tableOfContents: false, // 목차는 쓰지 않는다
			pagination: false, // 이전·다음 페이지 버튼은 쓰지 않는다
			components: {
				PageTitle: './src/components/overrides/PageTitle.astro',
				MarkdownContent: './src/components/overrides/MarkdownContent.astro',
				SkipLink: './src/components/overrides/SkipLink.astro',
				SocialIcons: './src/components/overrides/SocialIcons.astro',
				Footer: './src/components/overrides/Footer.astro',
				Search: './src/components/overrides/Search.astro',
			},
			// 사이드바는 쓰지 않는다 (src/routeData.ts). 메뉴는 src/lib/nav.ts
			routeMiddleware: './src/routeData.ts',
		}),
	],
});

// 주요 메뉴 3개. 데스크톱 헤더(overrides/SocialIcons.astro)와 모바일 하단 탭(BottomNav.astro)이 같이 쓴다.
// 할 일은 체크리스트, 주제·계산기는 가이드, 용어 사전은 따로 한 메뉴. 소개(/about/)는 어느 메뉴에도 넣지 않는다
export const NAV = [
	{
		href: '/',
		label: '체크리스트',
		match: (p: string) => p === '/' || p.startsWith('/tasks/'),
		icon: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14',
	},
	{
		href: '/topics/',
		label: '가이드',
		match: (p: string) => p.startsWith('/topics/'),
		icon: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11',
	},
	{
		href: '/glossary/',
		label: '용어 사전',
		match: (p: string) => p.startsWith('/glossary/'),
		icon: 'm5 8 6 6M4 14l6-6 2-3M2 5h12M7 2h1m14 20-5-10-5 10m2-4h6',
	},
];

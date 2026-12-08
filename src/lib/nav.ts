// 주요 메뉴 3개. 데스크톱 헤더(overrides/SocialIcons.astro)와 모바일 하단 탭(BottomNav.astro)이 같이 쓴다.
// 구간·할 일·스탬프북은 지도 소속, 주제·용어집·소개는 찾아보기 소속
export const NAV = [
	{
		href: '/',
		label: '지도',
		match: (p: string) => p === '/' || p.startsWith('/timeline/') || p.startsWith('/tasks/') || p.startsWith('/stamps/'),
		icon: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14',
	},
	{
		href: '/my/',
		label: '마감 일정',
		match: (p: string) => p.startsWith('/my/'),
		icon: 'M4 6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v14H4zM4 10h16M8 3v4M16 3v4',
	},
	{
		href: '/topics/',
		label: '찾아보기',
		match: (p: string) => p.startsWith('/topics/') || p.startsWith('/glossary/') || p.startsWith('/about/'),
		icon: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
	},
];

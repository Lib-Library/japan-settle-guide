// 왼쪽 사이드바를 쓰지 않는다. 메뉴는 헤더(데스크톱)와 하단 탭(모바일)의 3개뿐 (src/lib/nav.ts)
import { defineRouteMiddleware } from '@astrojs/starlight/route-data';

export const onRequest = defineRouteMiddleware((context) => {
	const route = context.locals.starlightRoute;
	route.hasSidebar = false;
	// 목차 맨 위의 "개요"(= 페이지 제목 '_top')는 처음 보는 사람에게 뜻이 모호해 뺀다
	if (route.toc) route.toc = { ...route.toc, items: route.toc.items.filter((i) => i.slug !== '_top') };
});

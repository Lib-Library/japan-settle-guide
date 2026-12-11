// 왼쪽 사이드바를 쓰지 않는다. 메뉴는 헤더(데스크톱)와 하단 탭(모바일)의 3개뿐 (src/lib/nav.ts)
import { defineRouteMiddleware } from '@astrojs/starlight/route-data';

export const onRequest = defineRouteMiddleware((context) => {
	const route = context.locals.starlightRoute;
	route.hasSidebar = false;
});

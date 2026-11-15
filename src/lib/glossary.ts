// 용어집 데이터(src/content/glossary.yaml)를 주제별로 묶는다. 목록 페이지와 카테고리 페이지가 같이 쓴다.
import { getCollection, type CollectionEntry } from 'astro:content';
import raw from '../content/glossary.yaml?raw';
import { TOPICS } from './taxonomy';

export type Term = CollectionEntry<'glossary'>;

// getCollection은 id(원어) 유니코드 순으로 주므로, YAML에 적은 순서(관련 용어끼리 붙여 둔 순서)로 되돌린다
// ponytail: 원문 위치로 정렬. 키 형식은 check-glossary.mjs가 보장한다
const text = raw.replace(/\r\n/g, '\n');
const pos = (id: string) => text.indexOf(`\n${id}:\n`);

/** 용어가 있는 주제만, TOPICS 순서로. 주제 안은 YAML 순서 */
export async function glossaryTopics() {
	const terms = (await getCollection('glossary')).sort((a, b) => pos(a.id) - pos(b.id));
	if (terms.length === 0) throw new Error('용어집 데이터가 비었습니다 (src/content/glossary.yaml을 읽지 못함)');
	return TOPICS.map((topic) => ({ topic, terms: terms.filter((x) => x.data.topic === topic.id) })).filter(
		(s) => s.terms.length > 0,
	);
}

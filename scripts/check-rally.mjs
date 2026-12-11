// 스탬프 랠리 지도 계산 검사. 사용법: npm run check
import assert from 'node:assert/strict';
import {
	activePhase,
	buildRally,
	currentTask,
	lateLabel,
	nextInMap,
	offsetAt,
	phaseComplete,
	positionOf,
	shortOf,
	stampCounts,
} from '../src/lib/rally.ts';

const t = (id, phase, order, extra = {}) => ({ id, title: id, short: id, phase, order, optional: false, ...extra });
const TASKS = [
	t('coe', 'pre-arrival', 10, { due: { kind: 'arrival', days: 0 } }),
	t('army', 'pre-arrival', 5, { optional: true }),
	t('photo', 'arrival-2w', 8),
	t('gas', 'arrival-2w', 9),
	t('tennyu', 'arrival-2w', 10, { due: { kind: 'estimate', days: 14 } }),
	t('bank', 'arrival-2w', 40),
	t('mynumber', 'first-3m', 10),
	t('leave', 'leaving', 10),
];
const phases = buildRally(TASKS);
const done = (...ids) => new Set(ids);
const ALL = done('coe', 'photo', 'gas', 'tennyu', 'bank', 'mynumber', 'leave');
const byId = (id) => TASKS.find((x) => x.id === id);

// 묶기: 구간 5개와 번호, 구간 안은 order 순, 할 일이 없는 단계는 뺀다
assert.deepEqual(phases.map((p) => p.no), [1, 2, 3, 4, 5]);
assert.deepEqual(phases[0].tasks.map((x) => x.id), ['army', 'coe']);
assert.deepEqual(phases[1].steps.map((s) => s.label), ['입주 당일', '전입신고', '휴대폰·은행 계좌']);
assert.equal(phases[1].tagline, '입국 후 2주 안에 할 일');
assert.deepEqual(phases[3].tasks, []);

// 지그재그 가로 위치 (반복)
assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(offsetAt), [0, -72, 0, 72, 96, 72, 0]);

// 짧은 이름: short가 있으면 그대로, 없으면 괄호를 빼고 12자까지
assert.equal(shortOf('전입신고 하기 (주소 등록)', '전입신고'), '전입신고');
assert.equal(shortOf('전입신고 하기 (주소 등록)'), '전입신고 하기');
assert.equal(shortOf('재류자격인정증명서(COE) 받고 취업 비자 신청하기'), '재류자격인정증명서 받…');

// 구간 도장: 선택 항목은 빼고 계산, 할 일이 없는 구간은 완료가 아니다
assert.equal(phaseComplete(phases[0], done('coe')), true);
assert.equal(phaseComplete(phases[0], done('army')), false);
assert.equal(phaseComplete(phases[3], done()), false);

// 지금 구간: 입국일이 있으면 입국일 기준 (미래 입국일 → 입국 전, 1년 넘음 → 입국 후 1년)
assert.equal(activePhase(phases, done(), '2026-11-24', '2026-11-29'), 'arrival-2w');
assert.equal(activePhase(phases, done(), '2026-12-24', '2026-11-29'), 'pre-arrival');
assert.equal(activePhase(phases, done(), '2025-01-01', '2026-11-29'), 'first-1y');
// 입국일이 없으면 선택 아닌 할 일이 남은 첫 구간, 다 끝났으면 마지막 구간
assert.equal(activePhase(phases, done(), null, '2026-11-29'), 'pre-arrival');
assert.equal(activePhase(phases, done('coe'), null, '2026-11-29'), 'arrival-2w');
assert.equal(activePhase(phases, ALL, null, '2026-11-29'), 'leaving');

// 지금 스테이지: 퍼소나 B (입국 6일째, 입주 사진·전기가스 끝, 입국 전 항목은 체크 안 함) → 전입신고
assert.equal(currentTask(phases, done('photo', 'gas'), '2026-11-24', '2026-11-29')?.id, 'tennyu');
// 지금 구간을 다 했으면 다음 구간
assert.equal(currentTask(phases, done('photo', 'gas', 'tennyu', 'bank'), '2026-11-24', '2026-11-29')?.id, 'mynumber');
// 뒤 구간도 다 했으면 앞 구간에 남은 일
assert.equal(currentTask(phases, done('photo', 'gas', 'tennyu', 'bank', 'mynumber', 'leave'), '2026-11-24', '2026-11-29')?.id, 'coe');
// 입국일 없음 + 아무것도 안 함 → 첫 구간의 선택 아닌 첫 할 일
assert.equal(currentTask(phases, done(), null, '2026-11-29')?.id, 'coe');
// 기한 임박: 입국 14일째, 전입신고(예상 14일)가 하루 남았으면 지도 순서(photo)보다 먼저. 기한이 지났어도 그대로
assert.equal(currentTask(phases, done(), '2026-11-16', '2026-11-29')?.id, 'tennyu');
assert.equal(currentTask(phases, done(), '2026-11-16', '2026-12-03')?.id, 'tennyu');
// 기한이 3일 넘게 남았으면 순서대로 (입국 6일째: 전입신고 9일 남음)
assert.equal(currentTask(phases, done(), '2026-11-24', '2026-11-29')?.id, 'photo');
// 임박한 일을 끝내면 다시 순서대로
assert.equal(currentTask(phases, done('tennyu'), '2026-11-16', '2026-11-29')?.id, 'photo');
// 입국일이 없으면 기한을 모르니 순서대로
assert.equal(currentTask(phases, done(), null, '2026-11-29')?.id, 'coe');
// 선택 항목만 남으면 지금 스테이지가 없다 (랠리 완주)
assert.equal(currentTask(phases, ALL, null, '2026-11-29'), undefined);
// 저장소에 남은 없는 할 일 id는 영향이 없다
assert.equal(currentTask(phases, done('deleted-task'), null, '2026-11-29')?.id, 'coe');

// 도장 수: 선택 항목은 따로 세고, 없는 할 일 id는 세지 않는다
const c = stampCounts(phases, done('army', 'gas', 'deleted-task'));
assert.equal(c.done, 1);
assert.equal(c.total, 7);
assert.equal(c.optionalDone, 1);
assert.equal(c.optionalTotal, 1);
assert.deepEqual(c.byPhase['arrival-2w'], { done: 1, total: 4, optionalDone: 0, optionalTotal: 0 });
assert.deepEqual(c.byPhase['pre-arrival'], { done: 0, total: 1, optionalDone: 1, optionalTotal: 1 });
assert.deepEqual(c.byPhase['first-1y'], { done: 0, total: 0, optionalDone: 0, optionalTotal: 0 });

// 위치: 전입신고는 2구간 3번째
const pos = positionOf(phases, 'tennyu');
assert.equal(pos?.phase.no, 2);
assert.equal(pos?.index, 3);
assert.equal(positionOf(phases, 'nope'), undefined);
assert.equal(positionOf(phases, 'army')?.index, 0); // 선택 항목은 번호가 없다
assert.equal(positionOf(phases, 'coe')?.index, 1); // 번호는 필수끼리만

// 지남 표시: 날짜가 지난 기한만. 입국 전 항목은 '확인', 권장 시기(날짜 근거 없음)는 표시하지 않는다
assert.equal(lateLabel(byId('tennyu'), done(), '2026-11-01', '2026-11-29'), '지남');
assert.equal(lateLabel(byId('tennyu'), done(), '2026-11-24', '2026-11-29'), null);
assert.equal(lateLabel(byId('tennyu'), done('tennyu'), '2026-11-01', '2026-11-29'), null);
assert.equal(lateLabel(byId('tennyu'), done(), null, '2026-11-29'), null);
assert.equal(lateLabel(byId('coe'), done(), '2026-11-24', '2026-11-29'), '확인');
assert.equal(lateLabel(byId('gas'), done(), '2026-11-01', '2026-11-29'), null);

// 다음 스테이지는 입력 순서가 아니라 지도 순서 (tasks를 파일명 순처럼 뒤섞어도 같다)
const shuffled = buildRally([...TASKS].reverse());
assert.equal(nextInMap(shuffled, 'photo').id, 'gas');
assert.equal(nextInMap(shuffled, 'coe').id, 'photo');
assert.equal(nextInMap(shuffled, 'tennyu').id, 'bank');

console.log('스탬프 랠리 계산 검사 통과');

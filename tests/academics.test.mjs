import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  forTerm,
  planYear,
  estimateLoad,
  courseTypeForDiscipline,
  courseLevelForDiscipline,
  sharedMatch,
  matchesDiscipline,
  emptyTerm,
} from '../lib/academics.ts';
const read = (name, term) =>
  JSON.parse(readFileSync('public/data/' + name + '.json', 'utf8')).map(
    forTerm(term),
  );
const fall = read('courses', 'fall2026');
const spring = read('spring-2027', 'spring2027');
const remote = '遥感科学与技术';
const extract = fall.find((c) => c.code === '180084070503P3011H');
const acquire = fall.find((c) => c.code === '1802151404X2P2001H');
const analysis = spring.find((c) => c.code === '180084070503P2004H');
const microwave = spring.find((c) => c.code === '180093080904P3001H');
const both = { doctoral: '免修', masters: 'MOOC' };
const term = (plan, englishPlan = emptyTerm.englishPlan) => ({
  plan,
  degreeCodes: new Set(plan.map((c) => c.id)),
  englishPlan,
});
const year = (a, b = emptyTerm, type = '直博研究生') =>
  planYear({ fall2026: a, spring2027: b }, type, remote);
await test('shared discipline applies to real classes and suffixed sections', () => {
  assert.equal(sharedMatch(extract, remote).type, '专业课');
  assert.equal(courseTypeForDiscipline(acquire, remote), '专业核心课');
  assert.equal(
    sharedMatch(
      fall.find((c) => c.code === '180093081002P2001H-2'),
      remote,
    ).type,
    '专业核心课',
  );
  assert.equal(matchesDiscipline(extract, '地理学'), true);
  assert.equal(matchesDiscipline(extract, '计算机科学与技术'), false);
  assert.equal(
    matchesDiscipline(
      forTerm('fall2026')({
        code: '180081070200P1001H',
        discipline: '理论物理',
      }),
      '地球物理学',
    ),
    false,
  );
});
await test('shared columns are indexed together, not individually deduplicated', () => {
  const radar = fall.find((c) => c.name === '现代雷达系统');
  assert.equal(courseTypeForDiscipline(radar, remote), '专业课');
  assert.equal(courseTypeForDiscipline(radar, '电子科学与技术'), '专业核心课');
  assert.equal(courseTypeForDiscipline(radar, '信息与通信工程'), '学科核心课');
  assert.equal(courseLevelForDiscipline(analysis, remote), '硕博通用课程');
  assert.equal(courseLevelForDiscipline(analysis, '土木工程'), '硕士课程');
});
await test('both terms jointly complete 2+2, credits and exemptions stay separate', () => {
  const y = year(term([extract, acquire], both), term([analysis, microwave]));
  assert.deepEqual(
    [y.fall2026.total, y.spring2027.total, y.total],
    [9, 5.5, 14.5],
  );
  assert.deepEqual(
    [y.coreCount, y.professionalCount, y.degreeCredits, y.structureGap],
    [2, 2, 9.5, 0],
  );
  assert.deepEqual(estimateLoad(y, 38, 2), {
    gap: 23.5,
    byTotal: 12,
    degreeGap: 6.5,
    byDegree: 4,
    count: 12,
  });
  assert.equal(estimateLoad(y, 14, 2).count, 4);
});
await test('English is awarded only once across modes, semesters and identities', () => {
  const a = fall.find((c) => c.name.startsWith('英语A'));
  const b = spring.find((c) => c.name.startsWith('英语B'));
  assert.equal(year(term([], both), term([], both)).total, 5);
  assert.equal(year(term([a], both), term([b], both)).total, 5);
  assert.equal(year(term([], both), emptyTerm, '硕士研究生').total, 3);
  assert.equal(
    year(term([], { doctoral: '免修', masters: '未选择' })).total,
    2,
  );
  assert.equal(year(term([a, b])).total, a.credit + b.credit);
  assert.equal(
    year(term([], { doctoral: '线下课', masters: '免修' })).total,
    0,
  );
});
await test('same code, disabled degree flags and regular doctoral requirements', () => {
  const selected = term([extract, acquire]);
  selected.degreeCodes.delete(extract.id);
  const y = year(selected, term([acquire]));
  assert.equal(y.total, 4);
  assert.equal(y.degreeCredits, 2);
  assert.equal(y.professionalCount, 0);
  assert.equal(y.coreCount, 1);
  const dr = year(term([analysis]), emptyTerm, '普通招考博士研究生');
  assert.equal(dr.structureGap, 0);
  assert.equal(dr.doctoralCount, 1);
});

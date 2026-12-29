import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCatalog } from '../lib/import-catalog.ts';
import {
  normalizeCourse,
  dateRangeForWeek,
  lastWeek,
  matchesCatalogTimeFilter,
  reconcile,
  slotAt,
  terms,
  timeIndex,
  countsForCredits,
  weekAgenda,
} from '../lib/planner.ts';

const spring = JSON.parse(
  readFileSync('public/data/spring-2027.json', 'utf8'),
).map(normalizeCourse);
const fall = JSON.parse(readFileSync('public/data/courses.json', 'utf8')).map(
  normalizeCourse,
);
const sample = (code, weeks, dayPeriods) =>
  normalizeCourse({ code, name: code, sessions: [{ weeks, dayPeriods }] });
const fields = [
  '序号',
  '课程编码',
  '课程名称',
  '课程属性',
  '课时/学分',
  '开课周',
  '星期节次',
  '教室',
];
const row = [
  1,
  'ABC',
  '甲',
  '专业课',
  '50/2.5',
  '第1,3-5周',
  '周三(5-7)',
  '教一楼101',
];

await test('both packaged catalogs have unique class identifiers and distinct storage', () => {
  assert.notEqual(terms.spring2027.storage, terms.fall2026.storage);
  for (const items of [spring, fall]) {
    assert.equal(items.length, new Set(items.map((c) => c.id)).size);
    assert.ok(
      items.every((c) => c.code && c.name && Number.isFinite(c.credit)),
    );
  }
  assert.equal(lastWeek(fall, 20), 22);
  assert.equal(lastWeek(spring, 16), 22);
  assert.equal(spring.length, 1885);
  assert.equal(
    spring.reduce((n, c) => n + c.sessions.length, 0),
    2380,
  );
  assert.equal(spring.filter((c) => c.code === '180088010106PX004H').length, 5);
});
await test('calendar spans the new year, summer boundary and extended weeks', () => {
  assert.equal(dateRangeForWeek('fall2026', 20), '2027年1月11日–2027年1月17日');
  assert.equal(
    dateRangeForWeek('spring2027', 1),
    '2027年2月22日–2027年2月28日',
  );
  assert.equal(
    dateRangeForWeek('spring2027', 16),
    '2027年6月7日–2027年6月13日',
  );
  assert.equal(
    dateRangeForWeek('spring2027', 22),
    '2027年7月19日–2027年7月25日',
  );
});
await test('group by serial, preserve different classes and apply teacher fallback', () => {
  const other = [...row];
  other[0] = 2;
  other[2] = '乙';
  const again = [...row];
  again[6] = '周四(3-4)';
  const courses = parseCatalog([
    [...fields, '首席教授'],
    [...row, '张老师'],
    again,
    other,
  ]).map(normalizeCourse);
  assert.equal(courses[0].credit, 2.5);
  assert.equal(courses[0].teacher, '张老师');
  assert.equal(courses[0].sessions.length, 2);
  assert.notEqual(courses[0].id, courses[1].id);
});
await test('incomplete or malformed imports fail before replacement', () => {
  assert.throws(() => parseCatalog([]));
  assert.throws(() => parseCatalog([fields]));
  for (const [i, v] of [
    [4, '无'],
    [5, '第12-5周'],
    [6, '周日(2-14)'],
  ]) {
    const invalid = [...row];
    invalid[i] = v;
    assert.throws(() => parseCatalog([fields, row, invalid]), /第 3 行/);
  }
});
await test('only matching week, day and period conflict, self is excluded', () => {
  const a = sample('a', '第1,3-5周', '周五(1-3)');
  const check = timeIndex([a]);
  assert.equal(check(a).length, 0);
  for (const c of [
    sample('b', '第2周', '周五(1-3)'),
    sample('c', '第1周', '周五(4-5)'),
    sample('d', '第1周', '周四(1-3)'),
    normalizeCourse({ code: 'online' }),
  ])
    assert.deepEqual(check(c), []);
  const b = sample('b', '第2-7周', '周五(2-4)');
  assert.deepEqual(check(b), [{ other: a, week: 3, day: '周五', period: 2 }]);
  assert.ok(weekAgenda([a, b], 4).every((e) => e.conflict));
  assert.equal(weekAgenda([a, b], 2)[0].conflict, false);
});
await test('real multi-room courses use the matching session in filters and timetable', () => {
  const c = spring.find((c) => c.code === '180101050102PB001Y-01');
  assert.equal(slotAt(c, '周一', 1, 22).room, '教学楼304');
  assert.equal(slotAt(c, '周四', 2, 22).room, '教学楼604');
  assert.equal(matchesCatalogTimeFilter(c, '周一', 2, 8), false);
  assert.equal(matchesCatalogTimeFilter(c, '周四', 2, 8), true);
});
await test('unmatched selections survive an update and the latest room is used for matches', () => {
  const [a, b] = spring;
  const changed = { ...a, sessions: [] };
  assert.deepEqual(reconcile([a, b], [changed]), {
    plan: [changed, b],
    stale: [b.id],
  });
});

await test('doctoral and shared courses remain eligible for regular doctors', () => {
  assert.equal(countsForCredits('专业课', '硕士课程', true), false);
  assert.equal(countsForCredits('专业课', '硕士课程', false), true);
  assert.equal(countsForCredits('专业课', '硕博通用课程', true), true);
  assert.equal(countsForCredits('专业课', '博士课程', true), true);
  assert.equal(countsForCredits('科学前沿讲座', '硕博通用课程', false), false);
});

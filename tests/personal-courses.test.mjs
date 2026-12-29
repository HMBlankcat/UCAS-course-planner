import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkDuplicates,
  parsePersonalRows,
  personalCourse,
  readPersonal,
  tableRows,
  template,
} from '../lib/personal-courses.ts';
import { timeIndex, slotAt, weekAgenda } from '../lib/planner.ts';
import { planYear, emptyTerm } from '../lib/academics.ts';

const term = 'spring2027';
const parse = (s) => parsePersonalRows(tableRows(s), term);
const base = { name: '专题讲习', credit: '1.5', sessions: [] };

await test('minimal personal courses can be saved without sessions and edited without changing identity', () => {
  const course = personalCourse(base, term);
  assert.equal(course.credit, 1.5);
  assert.equal(course.type, '其他');
  assert.deepEqual(weekAgenda([course], 1), []);
  const edit = personalCourse(
    { ...base, name: '专题讲习 II', credit: '2' },
    term,
    course.id,
  );
  assert.equal(edit.code, course.code);
  assert.equal(edit.credit, 2);
  assert.deepEqual(readPersonal(JSON.parse(JSON.stringify([edit])), term), [
    edit,
  ]);
  assert.throws(() => readPersonal([course, course], term), /重复/);
});

await test('template works with BOM, quoted CSV and Excel clipboard data', () => {
  const courses = parse('\uFEFF' + template);
  assert.equal(courses.length, 2);
  assert.equal(courses[0].sessions[0].day, '周三');
  assert.equal(courses[1].sessions.length, 0);
  assert.equal(
    parse('课程名称,学分\r\n"研讨, ""实践""",0')[0].name,
    '研讨, "实践"',
  );
  assert.equal(parse('课程名称\t学分\n自定义课\t1.5')[0].credit, 1.5);
  assert.throws(() => parse('课程名称,学分\n"专题,2'), /双引号/);
});

await test('multiple meeting rows count once and join conflict and degree checks', () => {
  const [course] = parse(
    '课程编码,课程名称,学分,课程属性,一级学科,教学周,星期,节次,教室\nPX,遥感专题,2,专业核心课,遥感科学与技术,"1-3,5",星期三,2-3,A101\nPX,遥感专题,2,专业核心课,遥感科学与技术,第1-6周,五,第4节,A102',
  );
  assert.equal(course.sessions.length, 2);
  assert.equal(slotAt(course, '周三', 2, 4), undefined);
  assert.equal(slotAt(course, '周五', 4, 1).room, 'A102');
  assert.equal(timeIndex([course])(parse(template)[0])[0].period, 3);
  const year = planYear(
    {
      fall2026: emptyTerm,
      spring2027: {
        ...emptyTerm,
        plan: [course],
        degreeCodes: new Set([course.id]),
      },
    },
    '硕士研究生',
    '遥感科学与技术',
  );
  assert.equal(year.total, 2);
  assert.equal(year.degreeCredits, 2);
  assert.equal(year.coreCount, 1);
});

await test('duplicate codes and unnumbered names are skipped, explicit different sections remain', () => {
  const saved = parse(template);
  const items = parse(
    '课程名称,学分,课程编码\n新名称,3,EXAMPLE01\n示例线上课,1,\n示例专题课,2,EXAMPLE02',
  );
  const { fresh, duplicates } = checkDuplicates(items, saved);
  assert.deepEqual(
    fresh.map((c) => c.code),
    ['EXAMPLE02'],
  );
  assert.equal(duplicates.length, 2);
});

await test('invalid rows never return a partial batch', () => {
  for (const value of ['-1', 'NaN', '1.25', '', 'abc'])
    assert.throws(
      () => parse('课程名称,学分\n正确,2\n错误,' + value),
      /第 3 行/,
    );
  for (const time of [
    '0,周三,2',
    '2-1,周三,4',
    '1,周三,14',
    '1,周八,1',
    '1,周日,',
    '54,周五,1',
  ])
    assert.throws(
      () => parse('课程名称,学分,教学周,星期,节次\n课,1,' + time),
      /第 2 行/,
    );
  assert.throws(
    () => parse('课程名称,学分,课程编码\n课,2,X\n课,1,X'),
    /不一致/,
  );
  assert.throws(() => parse('课名,教师\n课,张老师'), /学分/);
});

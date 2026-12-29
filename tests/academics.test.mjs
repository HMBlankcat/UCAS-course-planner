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
  const y = planYear(
    {
      fall2026: term([extract, acquire], both),
      spring2027: term([analysis, microwave]),
    },
    '直博研究生',
    remote,
  );
  assert.deepEqual(
    [y.fall2026.total, y.spring2027.total, y.total],
    [9, 5.5, 14.5],
  );
  assert.deepEqual(
    [
      y.coreCount,
      y.professionalCount,
      y.professionalCredits,
      y.publicCredits,
      y.degreeCredits,
      y.structureGap,
    ],
    [2, 2, 9.5, 5, 14.5, 0],
  );
  const forecast = estimateLoad(y, 38, 2);
  assert.equal(forecast.gap, 23.5);
  assert.equal(forecast.professionalGap, 6.5);
  assert.equal(forecast.degreeGap, 12.5);
  assert.equal(forecast.count, 14);
  assert.equal(estimateLoad(y, 14, 2).count, 10);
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
  assert.equal(year(term([a, b])).total, a.credit);
  assert.equal(
    year(term([], { doctoral: '线下课', masters: '免修' })).total,
    3,
  );
});
await test('master exemption counts once, even with an English A class or MOOC in the other term', () => {
  const a = fall.find((c) => c.name.startsWith('英语A'));
  const exempt = term([], { doctoral: '未选择', masters: '免修' });
  const springOnly = year(term([a]), exempt, '硕士研究生');
  assert.equal(springOnly.fall2026.total, 0);
  assert.equal(springOnly.spring2027.english, 3);
  assert.equal(springOnly.mastersMode, '免修');
  assert.equal(springOnly.professionalCredits, 0);
  assert.equal(springOnly.degreeCredits, 3);
  assert.equal(springOnly.total, 3);
  assert.equal(estimateLoad(springOnly, 38, 2).gap, 35);
  for (const [fallPlan, springPlan, mode] of [
    [exempt, exempt, '免修'],
    [exempt, term([], both), '免修'],
    [term([], both), exempt, 'MOOC'],
  ]) {
    const result = year(fallPlan, springPlan, '硕士研究生');
    assert.deepEqual(
      [result.fall2026.english, result.spring2027.english, result.mastersMode],
      [3, 0, mode],
    );
  }
  assert.equal(year(term([], { doctoral: '免修', masters: '免修' })).total, 5);
  assert.equal(year(exempt, emptyTerm, '未选择').total, 0);
});
await test('same code, disabled degree flags and regular doctoral requirements', () => {
  const selected = term([extract, acquire]);
  selected.degreeCodes.delete(extract.id);
  const y = year(selected, term([acquire]), '硕士研究生');
  assert.equal(y.total, 4);
  assert.equal(y.degreeCredits, 2);
  assert.equal(y.professionalCount, 0);
  assert.equal(y.coreCount, 1);
  const dr = year(term([analysis]), emptyTerm, '普通招考博士研究生');
  assert.equal(dr.structureGap, 0);
  assert.equal(dr.doctoralCount, 1);
});

const theory = fall.find((c) =>
  c.name.startsWith('新时代中国特色社会主义理论与实践'),
);
const nature = spring.find((c) => c.name.startsWith('自然辩证法概论'));
const general = fall.filter((c) => c.name.includes('写作规范-通论'));
const specific = spring.filter((c) => c.name.includes('写作规范-分论'));
const whole = fall.find(
  (c) => c.name.startsWith('学术道德与学术写作规范') && c.credit === 1,
);
const marx = spring.find((c) => c.name.startsWith('中国马克思主义与当代'));
const englishA = fall.find((c) => c.name.startsWith('英语A'));
const englishB = spring.filter((c) => c.name.startsWith('英语B'));
await test('7 public credits for a master and 11 for combined or direct doctoral students, never double-added', () => {
  const first = term([theory, general[0], extract, acquire], both);
  const second = term([nature, specific[0], analysis, microwave]);
  const m = year(first, second, '硕士研究生');
  assert.deepEqual(
    [m.defaultTarget, m.publicTarget, m.professionalTarget, m.degreeTarget],
    [30, 7, 12, 19],
  );
  assert.deepEqual(
    [
      m.publicCredits,
      m.professionalCredits,
      m.total,
      m.degreeCredits,
      m.publicGap,
    ],
    [7, 9.5, 16.5, 16.5, 0],
  );
  for (const student of ['直博研究生', '硕博连读研究生']) {
    const d = year(first, term([...second.plan, marx], both), student);
    assert.deepEqual(
      [d.defaultTarget, d.publicTarget, d.professionalTarget, d.degreeTarget],
      [38, 11, 16, 27],
    );
    assert.deepEqual(
      [
        d.publicCredits,
        d.professionalCredits,
        d.total,
        d.degreeCredits,
        d.publicGap,
      ],
      [11, 9.5, 20.5, 20.5, 0],
    );
    assert.deepEqual(
      [d.coreCount, d.professionalCount, d.structureGap],
      [2, 2, 0],
    );
  }
});
await test('writing halves are distinct and one-credit alternatives fill only missing halves', () => {
  const one = year(term(general.slice(0, 2)), term([]));
  assert.equal(one.total, 0);
  assert.equal(one.publicMissing, 7);
  assert.equal(one.publicRows.find((r) => r.key === 'specific').earned, 0);
  const pair = year(term([general[0]]), term(specific.slice(0, 2)));
  assert.equal(pair.total, 1);
  const replaced = year(term([general[0], whole]), term([specific[0]]));
  assert.equal(replaced.total, 1);
  assert.equal(replaced.fall2026.publicByID.get(whole.id), 0.5);
  assert.equal(year(term([whole])).publicCredits, 1);
});
const reading = englishB.find((c) => c.name.includes('读写'));
const listening = englishB.find((c) => c.name.includes('听说'));
await test('only named public subjects count, and English B classes accumulate up to two', () => {
  const other = fall.find((c) => c.name.startsWith('初级汉语'));
  const d = year(
    term([other, englishA]),
    term([reading, listening, englishB[1]]),
  );
  assert.equal(d.publicCredits, 5);
  assert.equal(d.professionalCredits, 0);
  assert.equal(d.total, 5 + other.credit);
  assert.equal(d.spring2027.excluded.size, 1);
  const regular = year(
    term([englishA]),
    term([marx, reading, listening]),
    '普通招考博士研究生',
  );
  assert.equal(regular.publicCredits, 4);
  assert.equal(regular.total, 4);
  assert.equal(regular.professionalTarget, 4);
  assert.equal(regular.publicGap, 1);
  const duplicate = year(
    term([theory]),
    term([
      spring.find((c) => c.name.startsWith('新时代中国特色社会主义理论与实践')),
    ]),
  );
  assert.equal(duplicate.total, 2);
  assert.equal(duplicate.publicCredits, 2);
});
await test('professional surplus cannot replace public requirements and electives are separate', () => {
  const d = year(term([{ ...extract, credit: 40 }]), emptyTerm, '直博研究生');
  assert.equal(d.degreeCredits, 40);
  assert.equal(d.publicGap, 11);
  assert.equal(estimateLoad(d, 38, 2).degreeGap, 11);
  assert.ok(estimateLoad(d, 38, 2).count >= d.publicMissing);
  const e = year(
    term([fall.find((c) => c.type === '公共选修课' && c.credit === 2)]),
  );
  assert.equal(e.electiveCredits, 2);
  assert.equal(e.publicCredits, 0);
  assert.equal(e.degreeCredits, 0);
});

const classes = (type, count, credit = 2) =>
  Array.from({ length: count }, (_, i) =>
    forTerm('spring2027')({
      code: 'TEST-' + type + i,
      name: type + i,
      type,
      credit,
      level: '硕博通用课程',
      sessions: [],
    }),
  );
const cores = classes('学科核心课', 3);
const professionalCores = classes('专业核心课', 2);
const special = classes('专业课', 2);
const seminars = classes('研讨课', 2);
await test('seminars never qualify as degree courses, even with a saved degree flag', () => {
  for (const type of ['普通招考博士研究生', '硕博连读研究生', '直博研究生']) {
    const d = year(term(seminars), emptyTerm, type);
    assert.deepEqual(
      [d.professionalCredits, d.specialtyCredits, d.total],
      [0, 4, 4],
    );
    assert.equal(d.structureDone, false);
  }
});
await test('both kinds of core count toward the two core slots, not professional slots', () => {
  const local = (courses) =>
    courses.map((c) => ({ ...c, 所属一级学科: remote }));
  const a = term(local([cores[0], professionalCores[0], ...seminars]));
  for (const type of [
    '硕士研究生',
    '直博研究生',
    '硕博连读研究生',
    '工程硕士',
    '其他专业学位硕士',
    '工程硕博连读/直博生',
  ]) {
    const d = year(a, emptyTerm, type);
    assert.deepEqual(
      [d.coreCount, d.professionalCount, d.structureGap],
      [2, 0, 2],
    );
    const done = year(a, term(local(special)), type);
    assert.equal(done.structureDone, true);
    assert.equal(done.professionalCredits, 8);
  }
});
await test('ordinary PhD requires the school minimum without an elective minimum', () => {
  const d = year(
    term([general[0], theory, extract, acquire], both),
    term([specific[0], marx]),
    '普通招考博士研究生',
  );
  assert.deepEqual(
    [
      d.defaultTarget,
      d.publicCredits,
      d.professionalCredits,
      d.degreeTarget,
      d.total,
      d.electiveTarget,
    ],
    [9, 5, 4, 9, 9, 0],
  );
  assert.equal(d.masters, undefined);
  assert.equal(estimateLoad(d, 9, 2).count, 0);
});

await test('2026 regular PhD: 5 public, 4 professional and a doctoral or shared-level course in the chosen field', () => {
  const identity = '普通招考博士研究生';
  const d = year(
    term([marx, whole, extract, acquire, ...seminars], both),
    emptyTerm,
    identity,
  );
  assert.deepEqual(
    [
      d.publicTarget,
      d.professionalTarget,
      d.defaultTarget,
      d.degreeTarget,
      d.professionalCredits,
      d.publicCredits,
    ],
    [5, 4, 9, 9, 4, 5],
  );
  assert.equal(d.structureDone, true);
  assert.equal(estimateLoad(d, 9, 2).count, 0);
  const foreign = year(
    term([marx, whole, ...cores], both),
    emptyTerm,
    identity,
  );
  assert.equal(foreign.structureDone, false);
  assert.equal(estimateLoad(foreign, 9, 2).count, 1);
  const onlyMasters = planYear(
    { fall2026: emptyTerm, spring2027: term([analysis]) },
    identity,
    '土木工程',
  );
  assert.equal(onlyMasters.professionalCredits, 0);
  assert.equal(onlyMasters.structureDone, false);
  const shared = year(term([analysis]), emptyTerm, identity);
  assert.equal(shared.doctoralCount, 1);
  assert.equal(shared.professionalCredits, 3);
});
await test('doctoral public courses excluded for masters even with no level on a personal record', () => {
  const d = year(
    term([
      marx,
      reading,
      listening,
      { ...marx, id: 'p', code: 'personal', level: '', type: '其他' },
    ]),
    emptyTerm,
    '硕士研究生',
  );
  assert.equal(d.total, 0);
  assert.equal(d.fall2026.excluded.size, 4);
});
await test('English B needs both components within the same semester, no duplicate or cross-term credit', () => {
  const fallSpeak = fall.find(
    (c) => c.name.startsWith('英语B') && c.name.includes('口语'),
  );
  const partial = year(term([fallSpeak]), term([reading]));
  assert.equal(partial.publicCredits, 0);
  assert.equal(partial.publicMissing, 7);
  assert.match(partial.publicRows.at(-1).pending, /读写/);
  assert.equal(
    year(term(englishB.filter((c) => c.name.includes('听说')).slice(0, 2)))
      .publicCredits,
    0,
  );
  const pair = year(term([fallSpeak]), term([reading, listening]));
  assert.deepEqual([pair.fall2026.total, pair.spring2027.total], [0, 2]);
  assert.equal(year(term([reading, listening]), term([], both)).total, 5);
});
await test('2026 engineering ethics is non-degree, electives and lectures have separate requirements', () => {
  const ethics = {
    ...theory,
    id: 'eth',
    code: 'eth',
    name: '工程伦理（慕课）',
    type: '公共必修非学位课',
    credit: 1,
  };
  const humanities = {
    ...ethics,
    id: 'hum',
    code: 'hum',
    type: '人文系列讲座',
    name: '人文系列讲座',
  };
  const eng = year(
    term([ethics, humanities, ...seminars, ...classes('实验课', 1)], both),
    emptyTerm,
    '工程硕士',
  );
  assert.deepEqual(
    [
      eng.total,
      eng.fall2026.termCredits,
      eng.electiveCredits,
      eng.ethicsCredits,
      eng.specialtyCredits,
    ],
    [11, 10, 1, 1, 6],
  );
  assert.deepEqual(
    [
      eng.publicCredits,
      eng.publicTarget,
      eng.degreeCredits,
      eng.professionalCredits,
      eng.specialtyGap,
    ],
    [3, 7, 3, 0, 0],
  );
  const missing = year(
    term([fall.find((c) => c.name.startsWith('工程伦理'))]),
    emptyTerm,
    '工程硕士',
  );
  assert.equal(missing.ethicsGap, 1);
  assert.equal(missing.specialtyGap, 2);
  assert.equal(estimateLoad(missing, 1, 3).bySpecialty, 1);
  const cross = year(
    term([ethics], both),
    term([{ ...ethics, id: 'eth2', code: 'eth2' }]),
    '工程硕博连读/直博生',
  );
  assert.deepEqual(
    [
      cross.total,
      cross.publicTarget,
      cross.professionalTarget,
      cross.ethicsGap,
    ],
    [6, 11, 16, 0],
  );
  const other = year(emptyTerm, emptyTerm, '其他专业学位硕士');
  assert.deepEqual(
    [
      other.publicTarget,
      other.professionalTarget,
      other.ethicsGap,
      other.electiveTarget,
    ],
    [7, 12, 0, 2],
  );
});
await test('engineering students can select a professional category or a particular field', () => {
  const course = fall.find((c) => c.code === '180086085404M3003Y');
  assert.ok(matchesDiscipline(course, '电子信息'));
  assert.ok(matchesDiscipline(course, '电子信息-计算机技术'));
  assert.ok(!matchesDiscipline(course, '电子信息-软件工程'));
  assert.ok(matchesDiscipline(course, '机械-机械工程'));
});

await test('annual lecture credits require recognition and never inflate either semester minimum', () => {
  const a = term([
    ...classes('科学前沿讲座', 1, 1),
    ...classes('人文系列讲座', 1, 1),
  ]);
  const b = term([
    ...classes('科学前沿讲座（已认定）', 2, 1),
    ...classes('人文系列讲座', 2, 1),
  ]);
  const y = year(a, b, '工程硕士');
  assert.deepEqual(
    [
      y.total,
      y.electiveCredits,
      y.specialtyCredits,
      y.fall2026.termCredits,
      y.spring2027.termCredits,
    ],
    [2, 1, 1, 0, 0],
  );
});

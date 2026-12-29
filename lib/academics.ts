import rules from './degree-rules.json' with { type: 'json' };
import {
  type Course,
  type SharedRule,
  type Term,
  countsForCredits,
  normalizeCourse,
} from './planner.ts';

export type EnglishMode = '未选择' | '免修' | '线下课' | 'MOOC';
export type EnglishPlan = { doctoral: EnglishMode; masters: EnglishMode };
export type StudentType =
  | '未选择'
  | '硕士研究生'
  | '直博研究生'
  | '普通招考博士研究生';

export const PRIMARY_DISCIPLINE_BY_CODE: Record<string, string> = {
  '0101': '哲学',
  '0202': '应用经济学',
  '0251': '金融',
  '0252': '应用统计',
  '0270': '统计学',
  '0301': '法学',
  '0305': '马克思主义理论',
  '0354': '知识产权',
  '0402': '心理学',
  '0403': '体育学',
  '0454': '应用心理',
  '0501': '中国语言文学',
  '0502': '外国语言文学',
  '0503': '传播学',
  '0551': '翻译',
  '0601': '考古学',
  '0701': '数学',
  '0702': '物理学',
  '0703': '化学',
  '0704': '天文学',
  '0705': '地理学',
  '0706': '大气科学',
  '0708': '地球物理学',
  '0709': '地质学',
  '0710': '生物学',
  '0711': '系统科学',
  '0712': '科学技术史',
  '0713': '生态学',
  '0714': '统计学',
  '0801': '力学',
  '0803': '光学工程',
  '0804': '仪器科学与技术',
  '0805': '材料科学与工程',
  '0807': '动力工程及工程热物理',
  '0808': '电气工程',
  '0809': '电子科学与技术',
  '0810': '信息与通信工程',
  '0811': '控制科学与工程',
  '0812': '计算机科学与技术',
  '0813': '建筑学',
  '0816': '测绘科学与技术',
  '0817': '化学工程与技术',
  '0818': '地质资源与地质工程',
  '0825': '航空宇航科学与技术',
  '0827': '核科学与技术',
  '0830': '环境科学与工程',
  '0831': '生物医学工程',
  '0835': '软件工程',
  '0839': '网络空间安全',
  '0854': '电子信息',
  '0856': '材料与化工',
  '0857': '资源与环境',
  '0858': '能源动力',
  '0860': '生物与医药',
  '0901': '作物学',
  '0902': '园艺学',
  '0903': '农业资源与环境',
  '0905': '畜牧学',
  '0907': '林学',
  '0908': '水产',
  '0951': '农业',
  '1001': '基础医学',
  '1007': '药学',
  '1008': '中药学',
  '1055': '药学',
  '1201': '管理科学与工程',
  '1202': '工商管理学',
  '1204': '公共管理学',
  '1205': '信息资源管理',
  '1251': '工商管理',
  '1252': '公共管理',
  '1256': '工程管理',
  '1301': '艺术学',
  '1401': '集成电路科学与工程',
  '1402': '国家安全学',
  '1404': '遥感科学与技术',
  '1406': '纳米科学与工程',
  '1452': '密码科学与技术',
  '9901': '行星科学',
  '99J1': '人居科学',
};

function splitDisciplineValues(values: unknown[]) {
  return Array.from(
    new Set(
      values
        .filter(Boolean)
        .flatMap((value) =>
          String(value)
            .replace(/<br\s*\/?>/gi, '\n')
            .split(/[、,，;/；|／\n\r]+/),
        )
        .map((value) => value.replace(/\s+/g, ' ').trim())
        .filter(Boolean),
    ),
  );
}

function codeDisciplineValues(course: Course) {
  const code = String(course.code ?? '');
  return PRIMARY_DISCIPLINE_BY_CODE[code.slice(6, 10)]
    ? [PRIMARY_DISCIPLINE_BY_CODE[code.slice(6, 10)]]
    : [];
}

type Rule = { primary: string; shared?: SharedRule[] };
const index: Record<Term, Record<string, Rule>> = rules;
export function forTerm(term: Term) {
  return (raw: Parameters<typeof normalizeCourse>[0]) => {
    const c = normalizeCourse(raw);
    const records = index[term];
    const rule = records[c.code] ?? records[c.code.split('-')[0]];
    c.sharedRules = rule?.shared;
    if (rule?.primary) c['所属一级学科'] = rule.primary;
    return c;
  };
}
function canonical(label: string) {
  return label
    .replace(/\s+/g, '')
    .replace(/[—–－]/g, '-')
    .toLowerCase();
}
function match(value: string, discipline: string) {
  const v = canonical(value),
    d = canonical(discipline);
  return !!d && (v === d || v.startsWith(d + '-') || v.startsWith(d + '（'));
}
// Legacy snapshots may use parallel lists. Keep repeated properties at their original indices.
function ordered(...values: (string | undefined)[]) {
  return String(values.find(Boolean) ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .split(/[、,，;/；|／\n\r]+/)
    .map((x) => x.trim())
    .filter(Boolean);
}
function sharedEntries(c: Course): SharedRule[] {
  if (c.sharedRules) return c.sharedRules;
  const labels = ordered(
    c.eligibleDiscipline,
    c.degreeDiscipline,
    c['共享学科所属一级学科/专业学位'],
    c['共享学科所属一级学科／专业学位'],
    c.sharedDiscipline,
    c.sharedDisciplines,
    c['共享学科'],
  );
  const types = ordered(
    c.sharedProperty,
    c.sharedProperties,
    c.sharedTypes,
    c.sharedCourseProperty,
    c['共享课程属性'],
    c['共享课程类型'],
  );
  const levels = ordered(
    c.sharedLevel,
    c.sharedLevels,
    c.sharedCourseLevel,
    c['共享课程层次'],
    c['共享课程培养层次'],
  );
  return labels.map((discipline, i) => ({
    discipline,
    type: types[i] || c.type,
    level: levels[i] || c.level || '',
  }));
}
function own(c: Course) {
  const direct = splitDisciplineValues([c['所属一级学科']]);
  if (direct.length) return direct;
  const code = codeDisciplineValues(c);
  return code.length ? code : splitDisciplineValues([c.discipline]);
}
export function primaryDisciplineValues(c: Course) {
  return splitDisciplineValues([
    ...own(c),
    ...sharedEntries(c).map((rule) => rule.discipline),
  ]);
}
export function disciplineValues(c: Course) {
  return splitDisciplineValues([
    ...primaryDisciplineValues(c),
    c.discipline,
    c.sharedDiscipline,
    c.sharedDisciplines,
    c['共享学科'],
  ]);
}
export function sharedMatch(c: Course, discipline: string) {
  if (!discipline || own(c).some((v) => match(v, discipline))) return undefined;
  const list = sharedEntries(c);
  return (
    list.find((r) => canonical(r.discipline) === canonical(discipline)) ??
    list.find((r) => match(r.discipline, discipline))
  );
}
export function courseTypeForDiscipline(c: Course, discipline = '') {
  return sharedMatch(c, discipline)?.type ?? c.type;
}
export function courseLevelForDiscipline(c: Course, discipline = '') {
  return sharedMatch(c, discipline)?.level ?? c.level ?? '';
}
export function matchesDiscipline(c: Course, discipline: string) {
  return (
    !!discipline && primaryDisciplineValues(c).some((v) => match(v, discipline))
  );
}
export function isCoreCourse(course: Course, discipline = '') {
  return courseTypeForDiscipline(course, discipline).includes('核心');
}

export function isProfessionalCourse(course: Course, discipline = '') {
  return courseTypeForDiscipline(course, discipline) === '专业课';
}

export function isCoreOrProfessionalCourse(course: Course, discipline = '') {
  return (
    isCoreCourse(course, discipline) || isProfessionalCourse(course, discipline)
  );
}

export type TermPlan = {
  plan: Course[];
  degreeCodes: Set<string>;
  englishPlan: EnglishPlan;
};
export const emptyTerm: TermPlan = {
  plan: [],
  degreeCodes: new Set<string>(),
  englishPlan: { doctoral: '未选择', masters: '未选择' },
};
const order: Term[] = ['fall2026', 'spring2027'];

export function planYear(
  plans: Record<Term, TermPlan>,
  student: StudentType,
  discipline: string,
) {
  const regular = student === '普通招考博士研究生';
  const doctoral =
    regular || student === '直博研究生'
      ? order.find((t) => plans[t].englishPlan.doctoral === '免修')
      : undefined;
  const masters =
    student !== '未选择'
      ? order.find((t) => plans[t].englishPlan.masters === 'MOOC')
      : undefined;
  const degreeTarget = regular
    ? 4
    : student === '硕士研究生'
      ? 12
      : student === '直博研究生'
        ? 16
        : 0;
  const seen = new Set<string>();
  const degree: Course[] = [];
  function summarize(term: Term) {
    const info = plans[term];
    const excluded = new Map<string, string>();
    const eligible = info.plan.filter((c) => {
      const type = courseTypeForDiscipline(c, discipline);
      const level = courseLevelForDiscipline(c, discipline);
      let reason = '';
      if (
        type === '公共必修课' &&
        ((masters && /^英语A/i.test(c.name)) ||
          (doctoral && /^英语B/i.test(c.name)))
      )
        reason = '已按英语免修或慕课计分，线下课不重复计入';
      else if (!countsForCredits(type, level, regular))
        reason =
          type === '科学前沿讲座'
            ? '讲座学分待认定'
            : '硕士层次课程不计入普博毕业学分';
      else if (seen.has(c.code))
        reason = '秋季已有相同课程编码，学年内只计算一次';
      if (reason) {
        excluded.set(c.id, reason);
        return false;
      }
      seen.add(c.code);
      if (
        info.degreeCodes.has(c.id) &&
        isCoreOrProfessionalCourse(c, discipline)
      )
        degree.push(c);
      return true;
    });
    const courses = eligible.reduce((n, c) => n + c.credit, 0);
    const english = (doctoral === term ? 2 : 0) + (masters === term ? 3 : 0);
    const elective = eligible.reduce(
      (n, c) => n + (c.type === '公共选修课' ? c.credit : 0),
      0,
    );
    return {
      courses,
      english,
      total: courses + english,
      eligible,
      excluded,
      elective,
    };
  }
  const fall2026 = summarize('fall2026');
  const spring2027 = summarize('spring2027');
  const matched = degree.filter((c) => matchesDiscipline(c, discipline));
  const coreCount = matched.filter((c) => isCoreCourse(c, discipline)).length;
  const professionalCount = matched.filter((c) =>
    isProfessionalCourse(c, discipline),
  ).length;
  const doctoralCount = matched.filter((c) =>
    /硕博通用|博士/.test(courseLevelForDiscipline(c, discipline)),
  ).length;
  const degreeCredits = degree.reduce((n, c) => n + c.credit, 0);
  return {
    fall2026,
    spring2027,
    doctoral,
    masters,
    total: fall2026.total + spring2027.total,
    degreeCredits,
    degreeTarget,
    coreCount,
    professionalCount,
    doctoralCount,
    structureGap:
      !discipline || !degreeTarget
        ? 0
        : regular
          ? Math.max(0, 1 - doctoralCount)
          : Math.max(0, 2 - coreCount) + Math.max(0, 2 - professionalCount),
  };
}

export function estimateLoad(
  year: ReturnType<typeof planYear>,
  target: number,
  average: number,
) {
  const gap = Math.max(0, target - year.total);
  const degreeGap = Math.max(0, year.degreeTarget - year.degreeCredits);
  const byTotal = Math.ceil(gap / average);
  const byDegree = Math.ceil(degreeGap / average);
  return {
    gap,
    degreeGap,
    byTotal,
    byDegree,
    count: Math.max(byTotal, byDegree, year.structureGap),
  };
}

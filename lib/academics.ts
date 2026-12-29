import {
  publicLedger,
  publicSubjects,
  pairedSubjects,
} from './public-degree.ts';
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
  | '工程硕士'
  | '其他专业学位硕士'
  | '工程硕博连读/直博生'
  | '直博研究生'
  | '硕博连读研究生'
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
  '0855': '机械',
  '0856': '材料与化工',
  '0857': '资源与环境',
  '0858': '能源动力',
  '0859': '土木水利',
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
  const code = codeDisciplineValues(c);
  if (
    code.length &&
    /^08(5[4-9]|60)/.test(c.code.slice(6, 10)) &&
    c.discipline &&
    c.discipline !== code[0]
  ) {
    return [...direct, code[0], code[0] + '-' + c.discipline];
  }
  if (direct.length) return direct;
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

export function requirements(student: StudentType) {
  const regular = student === '普通招考博士研究生';
  const engineering =
    student === '工程硕士' || student === '工程硕博连读/直博生';
  const combined =
    student === '硕博连读研究生' ||
    student === '直博研究生' ||
    student === '工程硕博连读/直博生';
  const two = student !== '未选择' && !regular;
  const master = two && !combined;
  return {
    regular,
    combined,
    engineering,
    two,
    total: regular ? 9 : master ? 30 : 38,
    professional: regular ? 4 : combined ? 16 : master ? 12 : 0,
    elective: master || combined ? 2 : 0,
    ethics: engineering ? 1 : 0,
    specialty: student === '工程硕士' ? 2 : 0,
    core: two ? 2 : 0,
    group: two ? 2 : 0,
    note: two
      ? '本学科或专业领域至少 2 门核心课和 2 门专业课，专业核心课归入核心课'
      : regular
        ? '至少 1 门本学科或专业领域的硕博通用或博士层次核心课、专业课'
        : '请先选择研究生身份',
  };
}

export function planYear(
  plans: Record<Term, TermPlan>,
  student: StudentType,
  discipline: string,
) {
  const rules = requirements(student);
  const { regular, combined, two, professional: professionalTarget } = rules;
  const ledger = publicLedger(student, regular || combined);
  const doctoral =
    regular || combined
      ? order.find((t) => plans[t].englishPlan.doctoral === '免修')
      : undefined;
  const masters =
    !regular && student !== '未选择'
      ? order.find((t) =>
          ['免修', 'MOOC'].includes(plans[t].englishPlan.masters),
        )
      : undefined;
  const pairs = pairedSubjects(plans, regular, !!doctoral);
  const seen = new Set<string>();
  let ethicsCredits = 0;
  let humanitiesCredits = 0;
  let scienceCredits = 0;
  const degree: Course[] = [];
  function summarize(term: Term) {
    const info = plans[term];
    const excluded = new Map<string, string>();
    const publicByID = new Map<string, number>();
    const autoRole = new Map<string, string>();
    let specialty = 0;
    let lectures = 0;
    if (doctoral === term) ledger.apply(['doctoral'], 2, term, '免修');
    if (masters === term)
      ledger.apply(['masters'], 3, term, info.englishPlan.masters);
    const eligible = info.plan.filter((c) => {
      const type = courseTypeForDiscipline(c, discipline);
      const level = courseLevelForDiscipline(c, discipline);
      const subjects = publicSubjects(c);
      let reason = '';
      if (
        (masters && subjects.includes('masters')) ||
        (doctoral && subjects.includes('doctoral'))
      )
        reason = '已按英语免修或慕课计分，线下课不重复计入';
      else if (!countsForCredits(type, level, regular))
        reason =
          type === '科学前沿讲座'
            ? '讲座学分待认定'
            : '硕士层次课程不计入普博毕业学分';
      else if (seen.has(c.code))
        reason = '秋季已有相同课程编码，学年内只计算一次';
      const ethics =
        /^工程伦理(?:$|[(（]慕课[)）])/.test(c.name.trim()) &&
        c.credit === 1 &&
        ['其他', '公共必修课', '公共必修非学位课'].includes(type);
      const science = type === '科学前沿讲座（已认定）';
      if (!reason && science && (scienceCredits || c.credit !== 1))
        reason = '科学前沿讲座满 20 学时后按学年计 1 分';
      const humanities =
        type === '人文系列讲座' ||
        (type === '公共选修课' && c.name.startsWith('人文系列讲座'));
      if (!reason && ethics && ethicsCredits) reason = '工程伦理已计满 1 分';
      if (!reason && humanities && (humanitiesCredits || c.credit !== 1))
        reason = '人文系列讲座满 20 学时后按学年计 1 分';
      if (!reason && subjects.length && student !== '未选择') {
        if (!ledger.applies(subjects))
          reason = '该公共课不计入当前身份的毕业学分';
        else reason = pairs.reason(c, term) || '';
      }
      if (!reason && subjects.length) {
        const value = ledger.apply(subjects, c.credit, term, '选课');
        if (value !== undefined) {
          if (value > 0) publicByID.set(c.id, value);
          else reason = '本项公共学位课已计满或没有可计学分，不重复计入';
        }
      }
      if (reason) {
        excluded.set(c.id, reason);
        return false;
      }
      seen.add(c.code);
      if (!publicByID.has(c.id)) {
        const marked = info.degreeCodes.has(c.id);
        if (ethics) {
          ethicsCredits = 1;
          autoRole.set(c.id, '工程伦理 · 非学位课');
        } else if (science) {
          lectures += c.credit;
          specialty += c.credit;
          scienceCredits += c.credit;
          autoRole.set(c.id, '专业选修 · 不计学期下限');
        } else if (humanities) {
          lectures += c.credit;
          humanitiesCredits += c.credit;
          autoRole.set(c.id, '公选 · 不计学期下限');
        } else if (marked && isCoreOrProfessionalCourse(c, discipline)) {
          degree.push(c);
        } else if (
          ['专业选修课', '研讨课', '实践课', '实验课'].includes(type) ||
          isCoreOrProfessionalCourse(c, discipline)
        ) {
          specialty += c.credit;
          if (!isCoreOrProfessionalCourse(c, discipline))
            autoRole.set(c.id, '专业选修');
        }
      }
      return true;
    });
    const courses = eligible.reduce(
      (n, c) => n + (publicByID.get(c.id) ?? c.credit),
      0,
    );
    const english = (doctoral === term ? 2 : 0) + (masters === term ? 3 : 0);
    const elective = eligible.reduce(
      (n, c) =>
        n +
        (['公共选修课', '人文系列讲座'].includes(
          courseTypeForDiscipline(c, discipline),
        ) && !publicByID.has(c.id)
          ? c.credit
          : 0),
      0,
    );
    return {
      courses,
      publicByID,
      autoRole,
      specialty,
      english,
      total: courses + english,
      termCredits: courses + english - lectures,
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
  const coreGap = Math.max(0, rules.core - coreCount);
  const groupGap = Math.max(0, rules.group - professionalCount);
  const doctoralCount = matched.filter((c) =>
    /硕博通用|博士/.test(courseLevelForDiscipline(c, discipline)),
  ).length;
  const doctoralGap = Number(regular && doctoralCount === 0);
  const structureGap = coreGap + groupGap + doctoralGap;
  const ethicsGap = Math.max(0, rules.ethics - ethicsCredits);
  const specialtyCredits = fall2026.specialty + spring2027.specialty;
  const specialtyGap = Math.max(0, rules.specialty - specialtyCredits);
  const structureText =
    (two || regular) && !discipline
      ? '请选择一级学科或专业领域'
      : regular
        ? `本学科硕博通用或博士层次核心课、专业课 ${doctoralCount}/1 门`
        : two
          ? `本学科核心课 ${coreCount}/2 门 · 专业课 ${professionalCount}/2 门`
          : '请先选择身份';
  const structureDone =
    student !== '未选择' && !!discipline && structureGap === 0;
  const professionalCredits = degree.reduce((n, c) => n + c.credit, 0);
  const required = ledger.summary(pairs);
  const degreeCredits = required.publicCredits + professionalCredits;
  const degreeTarget = required.publicTarget + professionalTarget;
  const electiveCredits = fall2026.elective + spring2027.elective;
  const electiveTarget = rules.elective;
  return {
    fall2026,
    spring2027,
    doctoral,
    masters,
    mastersMode: masters ? plans[masters].englishPlan.masters : undefined,
    total: fall2026.total + spring2027.total,
    ...required,
    professionalCredits,
    professionalTarget,
    degreeCredits,
    degreeTarget,
    electiveCredits,
    electiveTarget,
    defaultTarget: rules.total,
    rules,
    structureText,
    structureDone,
    coreCount,
    professionalCount,
    coreGap,
    groupGap,
    structureGap,
    doctoralCount,
    doctoralGap,
    ethicsCredits,
    ethicsGap,
    specialtyCredits,
    specialtyGap,
  };
}

export function estimateLoad(
  year: ReturnType<typeof planYear>,
  target: number,
  average: number,
) {
  const gap = Math.max(0, target - year.total);
  const professionalGap = Math.max(
    0,
    year.professionalTarget - year.professionalCredits,
  );
  const degreeGap = year.publicGap + professionalGap;
  const electiveGap = Math.max(0, year.electiveTarget - year.electiveCredits);
  const byTotal = Math.ceil(gap / average);
  const byProfessional = Math.max(
    Math.ceil(professionalGap / average),
    year.structureGap,
  );
  const byElective = Math.ceil(electiveGap / average);
  const bySpecialty = Math.ceil(year.specialtyGap / average);
  // Reserve the fixed subjects first. Public credits cannot fill professional gaps.
  const variable = Math.ceil(
    Math.max(0, gap - year.publicGap - year.ethicsGap) / average,
  );
  const count =
    year.publicMissing +
    year.ethicsGap +
    Math.max(variable, byProfessional + byElective + bySpecialty);
  return {
    gap,
    degreeGap,
    professionalGap,
    electiveGap,
    byTotal,
    byProfessional,
    byElective,
    bySpecialty,
    count,
  };
}

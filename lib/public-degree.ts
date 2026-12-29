import type { Course, Term } from './planner.ts';
import type { StudentType, TermPlan } from './academics.ts';

const items = [
  [
    'theory',
    '新时代中国特色社会主义理论与实践',
    2,
    '新时代中国特色社会主义理论与实践',
  ],
  ['nature', '自然辩证法概论', 1, '自然辩证法概论'],
  ['general', '学术道德与学术写作规范 · 通论', 0.5, '通论'],
  ['specific', '学术道德与学术写作规范 · 分论', 0.5, '分论'],
  ['masters', '硕士学位英语', 3, '英语A'],
  ['marx', '中国马克思主义与当代', 2, '中国马克思主义与当代'],
  ['doctoral', '博士学位英语', 2, '英语B'],
] as const;
type Subject = (typeof items)[number][0];
type Row = {
  key: Subject;
  name: string;
  target: number;
  search: string;
  earned: number;
  pending?: string;
  sources: { term: Term; mode: string; credit: number }[];
};

export function publicSubjects(course: Course): Subject[] {
  if (!['公共必修课', '公共学位课', '其他'].includes(course.type)) return [];
  const name = course.name.normalize('NFKC').replace(/\s/g, '');
  if (/^新时代中国特色社会主义理论与实践(?:$|\(|-|[0-9])/.test(name))
    return ['theory'];
  if (/^自然辩证法概论(?:$|\(|-|[0-9])/.test(name)) return ['nature'];
  if (/^中国马克思主义与当代(?:$|\(|-|[0-9])/.test(name)) return ['marx'];
  if (name.startsWith('学术道德与学术写作规范')) {
    if (name.includes('通论') && !name.includes('分论')) return ['general'];
    if (name.includes('分论') && !name.includes('通论')) return ['specific'];
    if (course.credit === 1) return ['general', 'specific'];
  }
  if (/^(?:英语A|硕士(?:学位)?英语)(?:$|[-(0-9])/i.test(name))
    return ['masters'];
  if (/^(?:英语B|博士(?:学位)?英语)(?:$|[-(0-9])/i.test(name))
    return ['doctoral'];
  return [];
}

function englishPart(c: Course) {
  if (
    /-(?:S|L)\d+$/i.test(c.code) ||
    /听说|听力|口语|学术会议英语/.test(c.name)
  )
    return '听说';
  if (/-(?:W|R)\d+$/i.test(c.code) || /读写|写作/.test(c.name)) return '读写';
  return undefined;
}

// Writing can span semesters. English B must be completed in one semester.
export function pairedSubjects(
  plans: Record<Term, TermPlan>,
  regular: boolean,
  exempt: boolean,
) {
  const writing = new Set<Subject>();
  const parts = new Map<Term, Map<string, Course>>();
  let doctoralTerm: Term | undefined;
  const order: Term[] = ['fall2026', 'spring2027'];
  for (const term of order) {
    const classes = new Map<string, Course>();
    parts.set(term, classes);
    for (const c of plans[term].plan) {
      if (regular && c.level?.includes('硕士') && !c.level.includes('硕博'))
        continue;
      const keys = publicSubjects(c);
      if (keys.includes('general') || keys.includes('specific')) {
        if (c.credit >= 0.5) for (const key of keys) writing.add(key);
      }
      if (exempt || !keys.includes('doctoral')) continue;
      if (c.credit === 2) classes.set('整门', c);
      const part = englishPart(c);
      if (part && c.credit === 1 && !classes.has(part)) classes.set(part, c);
    }
    if (classes.has('整门') || (classes.has('读写') && classes.has('听说')))
      doctoralTerm ??= term;
  }
  const pending = new Map<Subject, string>();
  if (writing.size === 1) {
    if (writing.has('general')) pending.set('general', '已选通论，待补分论');
    else pending.set('specific', '已选分论，待补通论');
  }
  if (!doctoralTerm) {
    const term = order.find((t) => parts.get(t)?.size);
    if (term)
      pending.set(
        'doctoral',
        (term === 'fall2026' ? '秋季' : '春季') +
          '还需同学期' +
          (parts.get(term)?.has('读写') ? '听说' : '读写') +
          '班',
      );
  }
  function reason(c: Course, term: Term) {
    const key = publicSubjects(c)[0];
    if (pending.has(key)) return pending.get(key);
    if (key !== 'doctoral') return;
    if (!doctoralTerm)
      return '英语 B 需同学期读写和听说各一班，或录入完整 2 分课程';
    const classes = parts.get(doctoralTerm);
    if (
      term !== doctoralTerm ||
      (classes?.get('整门') ?? classes?.get(englishPart(c) ?? '')) !== c
    )
      return '英语 B 已有完整组合，其他班级不重复计入';
  }
  return { pending, reason };
}

// One ledger for both semesters. A one-credit writing course can fill both parts,
// but two sections of the same half never complete the other half.
export function publicLedger(student: StudentType, includeDoctoral: boolean) {
  const rows: Row[] = [];
  for (const [key, name, target, search] of items) {
    const doctoral = key === 'marx' || key === 'doctoral';
    if (
      student === '未选择' ||
      (!includeDoctoral && doctoral) ||
      (student === '普通招考博士研究生' &&
        !doctoral &&
        key !== 'general' &&
        key !== 'specific')
    )
      continue;
    rows.push({ key, name, target, search, earned: 0, sources: [] });
  }
  function apply(keys: Subject[], credit: number, term: Term, mode: string) {
    let accepted = 0,
      applicable = false;
    for (const key of keys) {
      const row = rows.find((r) => r.key === key);
      if (!row) continue;
      applicable = true;
      const amount = Math.min(credit - accepted, row.target - row.earned);
      if (amount <= 0) continue;
      row.earned += amount;
      row.sources.push({ term, mode, credit: amount });
      accepted += amount;
    }
    return applicable ? accepted : undefined;
  }
  function applies(keys: Subject[]) {
    return rows.some((row) => keys.includes(row.key));
  }
  function summary({ pending }: ReturnType<typeof pairedSubjects>) {
    for (const row of rows) row.pending = pending.get(row.key);
    const publicTarget = rows.reduce((n, r) => n + r.target, 0);
    const publicCredits = rows.reduce((n, r) => n + r.earned, 0);
    const publicGap = publicTarget - publicCredits;
    const publicMissing = rows.reduce(
      (n, r) =>
        n +
        (r.key === 'doctoral'
          ? Math.ceil(r.target - r.earned) - Number(!!r.pending)
          : Number(r.earned < r.target && !r.pending)),
      0,
    );
    return {
      publicRows: rows,
      publicTarget,
      publicCredits,
      publicGap,
      publicMissing,
    };
  }
  return { apply, applies, summary };
}

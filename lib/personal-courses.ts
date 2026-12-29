import { forTerm } from './academics.ts';
import type { Course, Term } from './planner.ts';

export const courseTypes = [
  '学科核心课',
  '专业核心课',
  '专业课',
  '专业选修课',
  '公共必修课',
  '公共必修非学位课',
  '人文系列讲座',
  '公共学位课',
  '公共选修课',
  '研讨课',
  '实践课',
  '实验课',
  '科学前沿讲座',
  '科学前沿讲座（已认定）',
  '其他',
];
export const levels = ['硕士课程', '硕博通用课程', '博士课程'];
export const days = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
export const template = [
  '课程名称,学分,课程编码,课程属性,一级学科,培养层次,教师,校区,教学周,星期,节次,教室,考核方式,开课院系',
  '示例专题课,2,EXAMPLE01,专业课,遥感科学与技术,硕博通用课程,示例教师,雁栖湖,第1-8周,周三,第3-4节,教一楼101,读书报告,示例学院',
  '示例线上课,1,,公共选修课',
].join('\r\n');

function text(value: unknown) {
  if (value == null) return '';
  if (typeof value !== 'string' && typeof value !== 'number')
    throw new Error('表中包含日期或无效单元格，请将教学周和节次设为文本。');
  return String(value).trim();
}

function range(raw: string, max: number, name: string) {
  const value = raw
    .replace(/\s/g, '')
    .replace(/^第|[周节]$/g, '')
    .replace(/[，、]/g, ',')
    .replace(/[~～—–至]/g, '-');
  for (const part of value.split(',')) {
    const [a, b = a] = part.split('-').map(Number);
    if (!/^\d+(-\d+)?$/.test(part) || a < 1 || b < a || b > max)
      throw new Error(`${name}须在 1–${max} 之间，可用短横线和逗号分段。`);
  }
  return value;
}

export function personalSession(
  weeks: string,
  day: string,
  periods: string,
  room: string,
) {
  day = day.replace(/^(星期|礼拜)/, '周').replace('天', '日');
  if (/^[1-7]$/.test(day)) day = days[Number(day) - 1];
  if (/^[一二三四五六日]$/.test(day)) day = '周' + day;
  if (!days.includes(day)) throw new Error('请填写周一至周日。');
  return {
    weeks: '第' + range(weeks, 53, '教学周') + '周',
    day,
    periods: range(periods, 13, '节次'),
    room: room.trim(),
  };
}

export type PersonalInput = {
  name: string;
  credit: string;
  code?: string;
  type?: string;
  discipline?: string;
  level?: string;
  teacher?: string;
  campus?: string;
  exam?: string;
  academy?: string;
  sessions: ReturnType<typeof personalSession>[];
};

export function personalCourse(
  input: PersonalInput,
  term: Term,
  existingID?: string,
) {
  const name = text(input.name),
    credit = text(input.credit),
    type = text(input.type) || '其他';
  if (!name) throw new Error('请填写课程名称。');
  if (
    !/^\d+(?:\.\d+)?$/.test(credit) ||
    !Number.isFinite(+credit) ||
    !Number.isInteger(+credit * 10)
  )
    throw new Error('学分须为非负数，最多保留一位小数。');
  if (!courseTypes.includes(type))
    throw new Error(`无法识别课程属性「${type}」，不确定时可留空。`);
  const level = text(input.level);
  if (level && !levels.includes(level))
    throw new Error('培养层次可填硕士课程、硕博通用课程或博士课程。');
  const id =
    existingID ??
    'personal:' +
      Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) =>
        b.toString(16).padStart(2, '0'),
      ).join('');
  const code = text(input.code) || '自定-' + id.slice(-10).toUpperCase();
  const sessions = input.sessions.map((s) =>
    personalSession(s.weeks, s.day, s.periods, s.room),
  );
  const seen = new Set<string>();
  for (const s of sessions) {
    const key = [s.weeks, s.day, s.periods].join('/');
    if (seen.has(key)) throw new Error('同一门课的时段重复，请核对。');
    seen.add(key);
  }
  return forTerm(term)({
    id,
    code,
    name,
    credit: +credit,
    type,
    level,
    所属一级学科: text(input.discipline),
    teacher: text(input.teacher),
    academy: text(input.academy),
    campus: text(input.campus),
    exam: text(input.exam) || '待确认',
    sessions,
  });
}

export function readPersonal(items: unknown, term: Term): Course[] {
  if (!Array.isArray(items)) throw new Error('自定义课程格式有误。');
  const ids = new Set<string>(),
    codes = new Set<string>();
  return items.map((c) => {
    if (
      !c ||
      typeof c.id !== 'string' ||
      !/^personal:[a-f0-9]{24}$/.test(c.id) ||
      !text(c.code) ||
      ids.has(c.id) ||
      codes.has(c.code) ||
      !Array.isArray(c.sessions)
    )
      throw new Error('自定义课程重复或不完整。');
    ids.add(c.id);
    codes.add(c.code);
    return personalCourse({ ...c, discipline: c.所属一级学科 }, term, c.id);
  });
}

// Excel clipboard text uses tabs. CSV fields may contain commas, quotes and line breaks.
export function tableRows(source: string) {
  const value = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const sep = value.split('\n', 1)[0].includes('\t') ? '\t' : ',';
  const rows: string[][] = [];
  let row: string[] = [],
    field = '',
    quoted = false;
  for (let i = 0; i <= value.length; i++) {
    const char = value[i] ?? '\n';
    if (char === '"' && quoted && value[i + 1] === '"') {
      field += '"';
      i++;
    } else if (char === '"' && (quoted || !field)) quoted = !quoted;
    else if (!quoted && (char === sep || char === '\n')) {
      row.push(field);
      field = '';
      if (char === '\n') {
        rows.push(row);
        row = [];
      }
    } else field += char;
  }
  if (quoted) throw new Error('表格中有未闭合的双引号。');
  return rows;
}

export function parsePersonalRows(rows: unknown[][], term: Term) {
  const start = rows.findIndex((row) =>
    row.some((x) => ['课程名称', '课程名', '课名'].includes(text(x))),
  );
  if (start < 0)
    throw new Error('首行需包含「课程名称」和「学分」，请参考模板。');
  const header = rows[start].map(text);
  if (!header.includes('学分') && !header.includes('课时/学分'))
    throw new Error('缺少「学分」列。');
  const groups = new Map<string, { input: PersonalInput; line: number }>();
  for (let i = start + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row.some((x) => text(x))) continue;
    const get = (...names: string[]) =>
      text(row[header.findIndex((h) => names.includes(h))]);
    const code = get('课程编码', '课程代码', '课程编号');
    const name = get('课程名称', '课程名', '课名');
    const credit = get('学分') || get('课时/学分').split('/')[1] || '';
    const data: PersonalInput = {
      code,
      name,
      credit,
      type: get('课程属性', '课程类型'),
      level: get('培养层次'),
      teacher: get('教师', '主讲教师', '任课教师'),
      campus: get('校区'),
      academy: get('开课院系'),
      discipline: get('一级学科', '所属一级学科'),
      exam: get('考核方式', '考试方式'),
      sessions: [],
    };
    const key = code ? 'code:' + code : 'name:' + name;
    const previous = groups.get(key);
    const fail = (msg: string) => new Error(`第 ${i + 1} 行：${msg}`);
    if (
      previous &&
      JSON.stringify({ ...previous.input, sessions: [] }) !==
        JSON.stringify(data)
    )
      throw fail('重复课程的基本信息不一致，分班请使用不同编码。');
    const weeks = get('教学周', '开课周', '周次');
    const combined = get('星期节次')
      .replace(/\s/g, '')
      .match(/^(周.|星期.)[（(](.+?)[）)]$/);
    const day = get('星期') || combined?.[1] || '';
    const periods = get('节次') || combined?.[2] || '';
    const entry = previous ?? { input: data, line: i + 1 };
    if (weeks || day || periods || get('星期节次') || get('教室', '地点')) {
      try {
        entry.input.sessions.push(
          personalSession(weeks, day, periods, get('教室', '地点')),
        );
      } catch (e) {
        throw fail(e instanceof Error ? e.message : '上课时间有误。');
      }
    } else if (previous) throw fail('重复课程请填写不同的上课时段。');
    groups.set(key, entry);
  }
  if (!groups.size) throw new Error('请在表头下方填写课程。');
  return Array.from(groups.values(), ({ input, line }) => {
    try {
      return personalCourse(input, term);
    } catch (e) {
      throw new Error(
        `第 ${line} 行：${e instanceof Error ? e.message : '课程有误。'}`,
      );
    }
  });
}

export function checkDuplicates(incoming: Course[], existing: Course[]) {
  const codes = new Set(existing.map((c) => c.code.toUpperCase())),
    names = new Set(existing.map((c) => c.name));
  const fresh: Course[] = [],
    duplicates: Course[] = [];
  for (const c of incoming) {
    const code = c.code.toUpperCase();
    if (
      codes.has(code) ||
      (/^自定-[A-F0-9]{10}$/.test(code) && names.has(c.name))
    )
      duplicates.push(c);
    else {
      fresh.push(c);
      codes.add(code);
      names.add(c.name);
    }
  }
  return { fresh, duplicates };
}

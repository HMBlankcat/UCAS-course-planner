// Read the rows themselves. UCAS exports can report A1 as the entire used range.
export function parseCatalog(
  rows: (string | number | Date | boolean | null)[][],
) {
  const first = rows.findIndex(
    (row) => row.includes('课程编码') && row.includes('课程名称'),
  );
  if (first < 0)
    throw new Error('未找到国科大课程表表头，请检查第一个工作表。');
  const headers = rows[first].map((value) => String(value).trim());
  for (const name of [
    '序号',
    '课程属性',
    '课时/学分',
    '开课周',
    '星期节次',
    '教室',
  ]) {
    if (!headers.includes(name)) throw new Error(`课表缺少“${name}”列。`);
  }

  type Session = { weeks: string; dayPeriods: string; room: string };
  const groups = new Map<
    string,
    ReturnType<typeof describe> & { sessions: Session[] }
  >();
  function describe(get: (field: string) => string) {
    const code = get('课程编码');
    const campus =
      ({ H: '雁栖湖', Y: '玉泉路', Z: '中关村' } as Record<string, string>)[
        code[17]
      ] || get('校区');
    return {
      code,
      name: get('课程名称'),
      academy: get('开课院系'),
      englishName: get('英文名称'),
      property: get('课程属性'),
      level: get('培养层次'),
      discipline: get('所属学科/专业'),
      hoursCredits: get('课时/学分'),
      capacity: Number(get('限选人数')) || 0,
      teachingMode: get('授课方式'),
      examMode: get('考试方式'),
      leadProfessor: get('首席教授'),
      teachers: get('主讲教师'),
      campus,
    };
  }
  for (let index = first + 1; index < rows.length; index++) {
    const row = rows[index];
    if (!row.some((x) => x != null && x !== '')) continue;
    const get = (field: string) =>
      String(row[headers.indexOf(field)] ?? '').trim();
    const serial = get('序号');
    const info = describe(get);
    const fail = (field: string) =>
      new Error(`第 ${index + 1} 行的${field}有误，请核对原表。`);
    if (!serial || !info.code || !info.name || !info.property)
      throw fail('课程信息');
    if (!/^\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?$/.test(info.hoursCredits))
      throw fail('课时或学分');
    const course = groups.get(serial) ?? { ...info, sessions: [] as Session[] };
    if (
      course.code !== info.code ||
      course.name !== info.name ||
      course.hoursCredits !== info.hoursCredits
    )
      throw fail('序号或班级');
    const weeks = get('开课周').replace(/，/g, ',').replace(/\s/g, '');
    const dayPeriods = get('星期节次')
      .replace(/（/g, '(')
      .replace(/）/g, ')')
      .replace(/\s/g, '');
    if (weeks || dayPeriods) {
      if (!/^第\d+(-\d+)?(,\d+(-\d+)?)*周$/.test(weeks)) throw fail('开课周');
      for (const part of weeks.slice(1, -1).split(',')) {
        const [start, end = start] = part.split('-').map(Number);
        if (start < 1 || end < start || end > 53) throw fail('开课周');
      }
      const match = /^周[一二三四五六日]\((\d+)(?:-(\d+))?\)$/.exec(dayPeriods);
      if (
        !match ||
        +match[1] < 1 ||
        +(match[2] ?? match[1]) < +match[1] ||
        +(match[2] ?? match[1]) > 13
      )
        throw fail('星期节次');
      course.sessions.push({ weeks, dayPeriods, room: get('教室') });
    }
    groups.set(serial, course);
  }
  if (!groups.size) throw new Error('课表中没有教学班。');
  // Codes alone are not unique. Keep different sections separate even after reordering rows.
  const counts = new Map<string, number>();
  for (const { code } of groups.values())
    counts.set(code, (counts.get(code) ?? 0) + 1);
  const seen = new Set<string>();
  return Array.from(groups, ([serial, course]) => {
    const base =
      counts.get(course.code) === 1
        ? course.code
        : `${course.code}#${course.name}`;
    const id = seen.has(base) ? `${base}#${serial}` : base;
    seen.add(id);
    return { ...course, id };
  });
}

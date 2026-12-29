type RawSession = {
  weeks?: string;
  dayPeriods?: string;
  day?: string;
  periods?: string;
  room?: string;
};

export type SharedRule = { discipline: string; type: string; level: string };
export type Course = {
  sharedRules?: SharedRule[];

  id: string;
  academy?: string;
  leadProfessor?: string;
  englishName?: string;
  code: string;
  name: string;
  type: string;
  property?: string;
  discipline?: string;
  sharedDiscipline?: string;
  sharedDisciplines?: string;
  eligibleDiscipline?: string;
  degreeDiscipline?: string;
  sharedProperty?: string;
  sharedProperties?: string;
  sharedTypes?: string;
  sharedCourseProperty?: string;
  共享课程属性?: string;
  共享课程类型?: string;
  sharedLevel?: string;
  sharedLevels?: string;
  sharedCourseLevel?: string;
  共享课程层次?: string;
  共享课程培养层次?: string;
  所属一级学科?: string;
  共享学科?: string;
  '共享学科所属一级学科/专业学位'?: string;
  '共享学科所属一级学科／专业学位'?: string;
  level?: string;
  credit: number;
  teacher: string;
  teachers?: string;
  exam: string;
  examMode?: string;
  place: string;
  campus?: string;
  sessions: RawSession[];
  rationale?: string;
  degreeRole?: string;
  xhsStatus?: string;
  officialSource?: string;
  capacity?: number;
};

function creditFromValue(value: unknown) {
  const raw =
    typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  const parsed = Number(raw.split('/')[1] ?? raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeSessions(sessions: RawSession[] = []) {
  return sessions.map((session) => {
    if (session.day && session.periods) return session;
    const match = String(session.dayPeriods ?? '').match(
      /(周[一二三四五六日])\(([^)]+)\)/,
    );
    return { ...session, day: match?.[1] ?? '', periods: match?.[2] ?? '' };
  });
}

export function normalizeCourse(
  course: Partial<Course> & {
    hoursCredits?: string;
    examMode?: string;
    property?: string;
    teachers?: string;
    sessions?: RawSession[];
  },
) {
  const sessions = normalizeSessions(course.sessions ?? []);
  return {
    ...course,
    id: course.id || course.code,
    code: String(course.code ?? ''),
    name: String(course.name ?? ''),
    type: String(course.type ?? course.property ?? '其他'),
    credit: Number(course.credit ?? creditFromValue(course.hoursCredits)),
    teacher: [
      ...new Set(
        [course.teachers ?? course.teacher, course.leadProfessor].filter(
          Boolean,
        ),
      ),
    ].join('、'),
    exam: String(course.exam ?? course.examMode ?? '待确认'),
    place: String(
      course.place ??
        sessions
          .map((item) => item.room)
          .filter(Boolean)
          .join('；'),
    ),
    sessions,
  } as Course;
}

function parseWeeks(value: string) {
  const match = String(value ?? '').match(/第([^周]+)周/);
  const weeks = new Set<number>();
  if (!match) return weeks;
  for (const token of match[1].split(',')) {
    if (token.includes('-')) {
      const [start, end] = token.split('-').map(Number);
      for (let week = Math.max(1, start); week <= Math.min(53, end); week += 1)
        weeks.add(week);
    } else if (/^\d+$/.test(token.trim())) weeks.add(Number(token.trim()));
  }
  return weeks;
}

function parsePeriods(value: string) {
  const periods = new Set<number>();
  for (const token of String(value ?? '').split(',')) {
    if (token.includes('-')) {
      const [start, end] = token.split('-').map(Number);
      for (
        let period = Math.max(1, start);
        period <= Math.min(13, end);
        period += 1
      )
        periods.add(period);
    } else if (/^\d+$/.test(token.trim())) periods.add(Number(token.trim()));
  }
  return periods;
}

export function hasWeek(course: Course, week: number) {
  return (course.sessions ?? []).some((session) =>
    parseWeeks(String(session.weeks)).has(week),
  );
}

export function slotAt(
  course: Course,
  day: string,
  period: number,
  week: number,
) {
  return (course.sessions ?? []).find(
    (session) =>
      session.day === day &&
      parseWeeks(String(session.weeks)).has(week) &&
      parsePeriods(String(session.periods)).has(period),
  );
}

export function matchesCatalogTimeFilter(
  course: Course,
  day: string,
  period: number | null,
  week: number | null,
) {
  if (!day && period === null && week === null) return true;
  return course.sessions.some((session) => {
    if (!session.day || !session.periods) return false;
    return (
      (!day || session.day === day) &&
      (week === null || parseWeeks(String(session.weeks)).has(week)) &&
      (period === null || parsePeriods(String(session.periods)).has(period))
    );
  });
}

export function dateRangeForWeek(term: Term, week: number) {
  const start = new Date(terms[term].monday + 'T12:00:00');
  start.setDate(start.getDate() + (week - 1) * 7);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const format = (date: Date) =>
    `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
  return `${format(start)}–${format(end)}`;
}

// The original storage key belongs exclusively to autumn, including old v1 backups.
export const terms = {
  spring2027: {
    label: '2027 春季',
    monday: '2027-02-22',
    weeks: 16,
    path: '/data/spring-2027.json',
    storage: 'ucas-graduate-course-planner-spring-2027',
  },
  fall2026: {
    label: '2026 秋季',
    monday: '2026-08-31',
    weeks: 20,
    path: '/data/courses.json',
    storage: 'ucas-graduate-course-planner-v3',
  },
};
export type Term = keyof typeof terms;

export function lastWeek(courses: Course[], minimum: number) {
  let last = minimum;
  for (const course of courses)
    for (const session of course.sessions) {
      for (const week of parseWeeks(session.weeks ?? ''))
        if (week <= 53 && week > last) last = week;
    }
  return last;
}

// Build the time index once per plan change, before filtering or paginating.
export function timeIndex(plan: Course[]) {
  const slots = new Map<string, Course[]>();
  function each(
    course: Course,
    visit: (key: string, week: number, day: string, period: number) => void,
  ) {
    for (const s of course.sessions) {
      if (!s.day) continue;
      const periods = parsePeriods(s.periods ?? '');
      for (const week of parseWeeks(s.weeks ?? ''))
        for (const period of periods) {
          visit(`${week}/${s.day}/${period}`, week, s.day, period);
        }
    }
  }
  for (const course of plan)
    each(course, (key) => slots.set(key, [...(slots.get(key) ?? []), course]));
  return (candidate: Course) => {
    const hits = new Map<
      string,
      { other: Course; week: number; day: string; period: number }
    >();
    if (slots.size)
      each(candidate, (key, week, day, period) => {
        for (const other of slots.get(key) ?? []) {
          if (other.id === candidate.id) continue;
          const prev = hits.get(other.id);
          if (
            !prev ||
            week < prev.week ||
            (week === prev.week &&
              (dayOrder(day) < dayOrder(prev.day) ||
                (day === prev.day && period < prev.period)))
          )
            hits.set(other.id, { other, week, day, period });
        }
      });
    return [...hits.values()].sort(
      (a, b) =>
        a.week - b.week ||
        dayOrder(a.day) - dayOrder(b.day) ||
        a.period - b.period,
    );
  };
}
function dayOrder(day: string) {
  return '一二三四五六日'.indexOf(day[1]);
}

export function reconcile(saved: Course[], catalog: Course[]) {
  const byID = new Map(catalog.map((c) => [c.id, c]));
  const byName = new Map(catalog.map((c) => [c.code + '#' + c.name, c]));
  const stale: string[] = [];
  const plan = saved.map((c) => {
    const next = byID.get(c.id) ?? byName.get(c.code + '#' + c.name);
    if (next && (next.name === c.name || c.id === next.id)) return next;
    stale.push(c.id);
    return c;
  });
  return { plan, stale };
}

export function weekAgenda(courses: Course[], week: number) {
  const entries = courses.flatMap((course) =>
    course.sessions
      .filter((s) => s.day && s.periods && parseWeeks(s.weeks ?? '').has(week))
      .map((session) => ({
        course,
        session,
        periods: [...parsePeriods(session.periods ?? '')],
      })),
  );
  return entries
    .sort(
      (a, b) =>
        dayOrder(a.session.day!) - dayOrder(b.session.day!) ||
        a.periods[0] - b.periods[0],
    )
    .map((entry) => ({
      ...entry,
      conflict: entries.some(
        (other) =>
          other.course.id !== entry.course.id &&
          other.session.day === entry.session.day &&
          entry.periods.some((p) => other.periods.includes(p)),
      ),
    }));
}

// UCAS 校发教字〔2026〕76号 第十、十一条. Keep all classes in the timetable.
export function countsForCredits(
  type: string,
  level: string,
  regularDoctor: boolean,
) {
  return (
    type !== '科学前沿讲座' &&
    !(regularDoctor && level.includes('硕士') && !level.includes('硕博'))
  );
}

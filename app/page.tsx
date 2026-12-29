'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  BookOpenCheck,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Filter,
  Info,
  Layers3,
  RotateCcw,
  Search,
  GraduationCap,
  ClipboardList,
  SlidersHorizontal,
  LibraryBig,
  FileSpreadsheet,
  Plus,
  ListPlus,
  ArrowRight,
  Upload,
  X,
} from 'lucide-react';

import {
  terms,
  type Course,
  type Term,
  dateRangeForWeek,
  matchesCatalogTimeFilter,
  timeIndex,
  slotAt,
  weekAgenda,
  hasWeek,
  lastWeek,
  reconcile,
} from '../lib/planner';
import { publicSubjects } from '../lib/public-degree';
import { parseCatalog } from '../lib/import-catalog';

import {
  type EnglishMode,
  type EnglishPlan,
  type StudentType,
  PRIMARY_DISCIPLINE_BY_CODE,
  courseLevelForDiscipline,
  courseTypeForDiscipline,
  disciplineValues,
  primaryDisciplineValues,
  forTerm,
  isCoreOrProfessionalCourse,
  matchesDiscipline,
  sharedMatch,
  planYear,
  emptyTerm,
  type TermPlan,
} from '../lib/academics';
import { AnnualPlan } from '../components/annual-plan';
import {
  PersonalCourses,
  type CourseEditor,
} from '../components/personal-courses';
import {
  courseTypes,
  days as DAYS,
  levels,
  readPersonal,
} from '../lib/personal-courses';
const profileKey = 'ucas-planner-year-2026-27';

const PERIODS = [
  ['1', '08:30–09:15'],
  ['2', '09:20–10:05'],
  ['3', '10:25–11:10'],
  ['4', '11:15–12:00'],
  ['5', '13:30–14:15'],
  ['6', '14:20–15:05'],
  ['7', '15:25–16:10'],
  ['8', '16:15–17:00'],
  ['9', '17:05–17:50'],
  ['10', '18:30–19:15'],
  ['11', '19:20–20:05'],
  ['12', '20:15–21:00'],
  ['13', '21:05–21:50'],
];
const COURSE_TYPES = ['全部', ...courseTypes];
const PAGE_SIZE = 80;
const STUDENT_TYPES: StudentType[] = [
  '硕士研究生',
  '工程硕士',
  '其他专业学位硕士',
  '工程硕博连读/直博生',
  '直博研究生',
  '硕博连读研究生',
  '普通招考博士研究生',
];
function savedStudentType(value: unknown): StudentType {
  if (typeof value === 'string' && value.startsWith('专业硕士（'))
    return '其他专业学位硕士';
  return STUDENT_TYPES.find((type) => type === value) ?? '未选择';
}

const CAMPUSES = ['全部校区', '雁栖湖', '玉泉路', '中关村'];
const CAMPUS_BY_CODE_LETTER: Record<string, string> = {
  H: '雁栖湖',
  Y: '玉泉路',
  Z: '中关村',
};
function courseCampus(course: Course) {
  const baseCode = String(course.code ?? '')
    .split('-')[0]
    .replace(/\s/g, '');
  const campusCode = baseCode.slice(17, 18).toUpperCase();
  return CAMPUS_BY_CODE_LETTER[campusCode] ?? course.campus ?? '';
}

function shortExam(exam: string) {
  if (exam.includes('闭卷')) return '闭卷笔试';
  if (exam.includes('课堂开卷')) return '课堂开卷';
  if (exam.includes('读书报告')) return '读书报告';
  if (exam.includes('文献综述')) return '文献综述';
  if (exam.includes('大开卷')) return '大开卷';
  if (exam.includes('其它')) return '其它需说明';
  return exam || '待确认';
}

function defaultRationale(course: Course) {
  if (course.type.includes('核心'))
    return '核心课程，可优先用于满足培养方案中的核心课结构。';
  if (course.type === '专业课')
    return '专业应用课程，适合扩展相关研究方向的课程基础和应用能力。';
  if (course.name.includes('Python'))
    return '科研工具课程，服务空间数据处理、分析、可视化和后续科研复现。';
  if (course.type.includes('公共'))
    return '公共课程，可根据个人培养方案和学期负荷安排。';
  return '建议结合导师意见和培养方案进一步确认。';
}

function toneForCourse(code: string) {
  const tones = [
    'tone-blue',
    'tone-sage',
    'tone-rose',
    'tone-gold',
    'tone-lilac',
    'tone-cyan',
  ];
  const score = Array.from(code).reduce(
    (sum, char) => sum + char.charCodeAt(0),
    0,
  );
  return tones[score % tones.length];
}

const activeKey = 'ucas-active-term';
const sections = [
  { id: 'catalog', title: '课程目录', icon: LibraryBig },
  { id: 'plan', title: '已选方案', icon: ClipboardList },
  { id: 'week', title: '周课表', icon: CalendarDays },
  { id: 'settings', title: '培养设置', icon: SlidersHorizontal },
] as const;
type Section = (typeof sections)[number]['id'];

function parsePlan(raw: string, term: Term, fallbackPersonal: Course[] = []) {
  const data = JSON.parse(raw);
  if (
    !data ||
    !Array.isArray(data.plan) ||
    (data.storageVersion !== undefined && ![1, 2].includes(data.storageVersion))
  )
    throw new Error('方案格式有误');
  if ((data.term ?? (data.storageVersion === 2 ? '' : 'fall2026')) !== term)
    throw new Error('备份学期不符，请先切换学期。旧版备份属于 2026 秋季。');
  const personal = readPersonal(data.personal ?? fallbackPersonal, term);
  const plan: Course[] = data.plan.map((c: Course) => {
    if (
      !c ||
      typeof c.code !== 'string' ||
      !c.code ||
      typeof c.name !== 'string' ||
      !c.name ||
      !Array.isArray(c.sessions) ||
      c.sessions.some(
        (s) =>
          !s ||
          (s.day != null && typeof s.day !== 'string') ||
          (s.periods != null && typeof s.periods !== 'string') ||
          typeof s.weeks !== 'string' ||
          (s.room != null && typeof s.room !== 'string'),
      ) ||
      (c.id != null && typeof c.id !== 'string') ||
      (c.academy != null && typeof c.academy !== 'string') ||
      (c.credit == null && !('hoursCredits' in c)) ||
      (c.level != null && typeof c.level !== 'string') ||
      (c.campus != null && typeof c.campus !== 'string')
    )
      throw new Error('课程数据不完整');
    const course = forTerm(term)(c);
    if (!Number.isFinite(course.credit) || course.credit < 0)
      throw new Error('学分有误');
    return course;
  });
  if (
    new Set(plan.map((c) => c.id)).size !== plan.length ||
    new Set(plan.map((c) => c.code)).size !== plan.length ||
    !Array.isArray(data.degreeCodes ?? [])
  )
    throw new Error('班级重复或学位课标记有误');
  const mode = (key: 'masters' | 'doctoral'): EnglishMode =>
    ['免修', 'MOOC', '线下课'].includes(data.englishPlan?.[key])
      ? data.englishPlan[key]
      : '未选择';
  return {
    plan,
    hasPersonal: Array.isArray(data.personal),
    personal,
    degreeCodes: new Set<string>(data.degreeCodes ?? []),
    englishPlan: { masters: mode('masters'), doctoral: mode('doctoral') },
    studentType: savedStudentType(data.studentType),
    selectedDiscipline:
      typeof data.selectedDiscipline === 'string'
        ? data.selectedDiscipline
        : '',
  };
}

async function builtIn(term: Term) {
  const embedded = (window as Window & { ucasData?: Record<Term, Course[]> })
    .ucasData;
  if (embedded) return embedded[term].map(forTerm(term));
  const response = await fetch(terms[term].path, { cache: 'no-cache' });
  if (!response.ok) throw new Error('无法读取内置课程库');
  const data: Course[] = await response.json();
  return data.map(forTerm(term));
}

export default function Home() {
  const [term, setTerm] = useState<Term>('spring2027');
  const [section, setSection] = useState<Section>('catalog');
  useEffect(() => {
    try {
      if (window.localStorage.getItem(activeKey) === 'fall2026')
        queueMicrotask(() => setTerm('fall2026'));
    } catch {
      /* Planner reports storage errors. */
    }
  }, []);
  function changeTerm(next: Term) {
    if (next === term) return;
    try {
      window.localStorage.setItem(activeKey, next);
    } catch {
      /* session only */
    }
    setTerm(next);
  }
  return (
    <Planner
      key={term}
      term={term}
      changeTerm={changeTerm}
      section={section}
      navigate={setSection}
    />
  );
}

function Planner({
  term,
  changeTerm,
  section,
  navigate,
}: {
  term: Term;
  changeTerm: (term: Term) => void;
  section: Section;
  navigate: (section: Section) => void;
}) {
  const config = terms[term];
  const otherTerm: Term = term === 'fall2026' ? 'spring2027' : 'fall2026';
  const [other, setOther] = useState<TermPlan>(emptyTerm);
  const [otherError, setOtherError] = useState('');
  const [target, setTarget] = useState<string | null>(null);
  const [average, setAverage] = useState(2);
  const catalogKey = config.storage + '-catalog';
  const [customSource, setCustomSource] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [storageError, setStorageError] = useState('');
  const [academy, setAcademy] = useState('');
  const [level, setLevel] = useState('');
  const [onlyMatched, setOnlyMatched] = useState(false);

  const [baseCatalog, setBaseCatalog] = useState<Course[]>([]);
  const [personal, setPersonal] = useState<Course[]>([]);
  const [editor, setEditor] = useState<CourseEditor | null>(null);
  const [onlyPersonal, setOnlyPersonal] = useState(false);
  const personalIDs = useMemo(
    () => new Set(personal.map((c) => c.id)),
    [personal],
  );
  const catalog = useMemo(
    () => [...personal, ...baseCatalog],
    [personal, baseCatalog],
  );
  const [plan, setPlan] = useState<Course[]>([]);
  const [degreeCodes, setDegreeCodes] = useState<Set<string>>(new Set());
  const [scheduleView, setScheduleView] = useState<'agenda' | 'grid' | null>(
    null,
  );
  const [requestedWeek, setWeek] = useState(1);
  const [search, setSearch] = useState('');
  const [teacherSearch, setTeacherSearch] = useState('');
  const [activeType, setActiveType] = useState('全部');
  const [onlyNonClosed, setOnlyNonClosed] = useState(false);
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [catalogDay, setCatalogDay] = useState('');
  const [catalogPeriod, setCatalogPeriod] = useState('');
  const [catalogWeek, setCatalogWeek] = useState('');
  const [campusFilter, setCampusFilter] = useState('全部校区');
  const [catalogPage, setCatalogPage] = useState(1);
  const [studentType, setStudentType] = useState<StudentType>('未选择');
  const [selectedDiscipline, setSelectedDiscipline] = useState('');
  const [englishPlan, setEnglishPlan] = useState<EnglishPlan>({
    doctoral: '未选择',
    masters: '未选择',
  });
  const [message, setMessage] = useState('');
  const [ready, setReady] = useState(false);
  const [planDirty, setPlanDirty] = useState(false);

  function applyPlan(
    data: Omit<ReturnType<typeof parsePlan>, 'hasPersonal'>,
    courses: Course[],
  ) {
    setPersonal(data.personal);
    const updated = reconcile(data.plan, [...data.personal, ...courses]);
    setPlan(updated.plan);
    setDegreeCodes(
      new Set(
        updated.plan
          .filter((_, i) => data.degreeCodes.has(data.plan[i].id))
          .map((c) => c.id),
      ),
    );
    setEnglishPlan(data.englishPlan);
    setStudentType(data.studentType);
    setSelectedDiscipline(data.selectedDiscipline);
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      let saved = null,
        custom = null;
      try {
        saved = localStorage.getItem(config.storage);
        custom = localStorage.getItem(catalogKey);
      } catch {
        setStorageError('浏览器存储不可用，请在切换学期或关闭页面前下载备份。');
      }
      let courses: Course[] = [];
      try {
        if (custom) {
          const { name, rows } = JSON.parse(custom);
          courses = rows.map(forTerm(term));
          if (!cancelled) setCustomSource(String(name));
        } else courses = await builtIn(term);
      } catch {
        if (cancelled) return;
        setLoadError('课程库读取失败，请导入 Excel 或重新加载内置库。');
      }
      if (cancelled) return;
      setBaseCatalog(courses);
      let peer: ReturnType<typeof parsePlan> | undefined;
      try {
        const raw = localStorage.getItem(terms[otherTerm].storage);
        if (raw) {
          peer = parsePlan(raw, otherTerm);
          setOther(peer);
        }
      } catch {
        setOtherError('另一学期方案无法读取，合计暂只包含当前学期。');
      }
      if (saved) {
        try {
          applyPlan(parsePlan(saved, term), courses);
        } catch {
          setStorageError(
            '本机方案无法读取，原记录已保留。本次修改请下载备份。',
          );
        }
      }
      try {
        const profile = JSON.parse(localStorage.getItem(profileKey) ?? 'null');
        if (profile) {
          if (typeof profile.studentType === 'string')
            setStudentType(savedStudentType(profile.studentType));
          if (typeof profile.selectedDiscipline === 'string')
            setSelectedDiscipline(profile.selectedDiscipline);
          if (
            (profile.targetCustom || Number(profile.target) !== 38) &&
            Number(profile.target) > 0 &&
            Number(profile.target) <= 999
          )
            setTarget(String(profile.target));
          if ([0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4].includes(profile.average))
            setAverage(profile.average);
        } else if (peer) {
          const fallback = peer;
          setStudentType((current) =>
            current === '未选择' ? fallback.studentType : current,
          );
          setSelectedDiscipline(
            (current) => current || fallback.selectedDiscipline,
          );
        }
      } catch {
        setOtherError('学年设置无法读取，请核对身份、学科与目标学分。');
      }
      setReady(true);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [term, config, catalogKey, otherTerm]);
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key !== terms[otherTerm].storage) return;
      try {
        setOther(
          event.newValue ? parsePlan(event.newValue, otherTerm) : emptyTerm,
        );
        setOtherError('');
      } catch {
        setOtherError('另一学期方案无法读取，请核对学年合计。');
      }
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [otherTerm]);

  const snapshot = useMemo(
    () => ({
      storageVersion: 2,
      personal,
      term,
      plan,
      degreeCodes: [...degreeCodes],
      englishPlan,
      studentType,
      selectedDiscipline,
    }),
    [
      term,
      degreeCodes,
      englishPlan,
      plan,
      personal,
      studentType,
      selectedDiscipline,
    ],
  );
  useEffect(() => {
    if (!ready || !planDirty || storageError) return;
    try {
      localStorage.setItem(config.storage, JSON.stringify(snapshot));
      localStorage.setItem(
        profileKey,
        JSON.stringify({
          studentType: snapshot.studentType,
          selectedDiscipline: snapshot.selectedDiscipline,
          target,
          targetCustom: target !== null,
          average,
        }),
      );
    } catch {
      queueMicrotask(() =>
        setStorageError('无法自动保存，请在切换学期或关闭页面前下载备份。'),
      );
    }
  }, [config, ready, planDirty, snapshot, storageError, target, average]);
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(''), 3600);
    return () => window.clearTimeout(timer);
  }, [message]);
  const weekCount = useMemo(
    () => lastWeek([...catalog, ...plan], config.weeks),
    [catalog, plan, config],
  );
  const teachingWeeks = Array.from({ length: weekCount }, (_, i) => i + 1);
  const week = Math.min(requestedWeek, weekCount);
  const academies = useMemo(
    () =>
      [...new Set(catalog.map((c) => c.academy).filter(Boolean))].sort((a, b) =>
        a!.localeCompare(b!, 'zh-CN'),
      ),
    [catalog],
  );
  const stale = useMemo(
    () => new Set(reconcile(plan, catalog).stale),
    [catalog, plan],
  );
  const selectedCodes = useMemo(() => new Set(plan.map((c) => c.id)), [plan]);
  const isRegularDoctor = studentType === '普通招考博士研究生';
  const showTermTarget = studentType !== '未选择';
  const year = useMemo(() => {
    const current = { plan, degreeCodes, englishPlan };
    const plans =
      term === 'fall2026'
        ? { fall2026: current, spring2027: other }
        : { fall2026: other, spring2027: current };
    return planYear(plans, studentType, selectedDiscipline);
  }, [
    plan,
    degreeCodes,
    englishPlan,
    term,
    other,
    studentType,
    selectedDiscipline,
  ]);
  const { eligible: eligiblePlan, termCredits } = year[term];
  const {
    degreeCredits,
    degreeTarget,
    professionalCredits,
    professionalTarget,
    electiveCredits: publicElectiveCredits,
    coreCount,
    professionalCount,
    rules,
    structureDone: degreeStructureDone,
    structureText: degreeStructureCurrent,
  } = year;
  const closedCourses = plan.filter((c) => c.exam.includes('闭卷'));
  const findConflicts = useMemo(() => timeIndex(plan), [plan]);
  const conflicts = useMemo(
    () =>
      plan.flatMap((course) =>
        findConflicts(course)
          .filter((hit) => course.id < hit.other.id)
          .map((hit) => ({ course, ...hit })),
      ),
    [findConflicts, plan],
  );
  const campusMix =
    plan.some((c) => courseCampus(c) === '雁栖湖') &&
    plan.some((c) => ['玉泉路', '中关村'].includes(courseCampus(c)));
  const disciplineOptions = useMemo(
    () =>
      Array.from(
        new Set(
          [
            ...Object.values(PRIMARY_DISCIPLINE_BY_CODE),
            ...catalog.flatMap(primaryDisciplineValues),
            selectedDiscipline,
          ].filter(Boolean),
        ),
      ).sort((a, b) => a.localeCompare(b, 'zh-CN')),
    [catalog, selectedDiscipline],
  );

  const degreeCreditDone =
    studentType !== '未选择' &&
    year.publicGap === 0 &&
    professionalCredits >= professionalTarget;
  const degreeCreditCurrent =
    studentType === '未选择'
      ? '待设置身份'
      : `${degreeCredits.toFixed(1)} / ${degreeTarget} 分`;
  const { filteredCatalog, approximate } = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const teacherNeedle = teacherSearch.trim().toLowerCase();
    const selectedCatalogWeek = catalogWeek ? Number(catalogWeek) : null;
    const selectedCatalogPeriod = catalogPeriod ? Number(catalogPeriod) : null;
    const candidates = catalog.filter((course) => {
      if (
        (onlyPersonal && !personalIDs.has(course.id)) ||
        (academy && course.academy !== academy) ||
        (level &&
          courseLevelForDiscipline(course, selectedDiscipline) !== level) ||
        (onlyMatched &&
          selectedDiscipline &&
          !matchesDiscipline(course, selectedDiscipline))
      )
        return false;
      const matchesTeacher =
        !teacherNeedle || course.teacher.toLowerCase().includes(teacherNeedle);
      const matchesType =
        activeType === '全部' ||
        (activeType === '公共学位课'
          ? course.type === '公共学位课' || publicSubjects(course).length > 0
          : courseTypeForDiscipline(course, selectedDiscipline) === activeType);
      const matchesExam = !onlyNonClosed || !course.exam.includes('闭卷');
      const matchesCampus =
        campusFilter === '全部校区' || courseCampus(course) === campusFilter;
      const matchesTime = matchesCatalogTimeFilter(
        course,
        catalogDay,
        selectedCatalogPeriod,
        selectedCatalogWeek,
      );
      const matchesAvailability =
        !onlyAvailable ||
        (!selectedCodes.has(course.id) && findConflicts(course).length === 0);
      return (
        matchesTeacher &&
        matchesType &&
        matchesExam &&
        matchesCampus &&
        matchesTime &&
        matchesAvailability
      );
    });
    const exact = candidates.filter(
      (course) =>
        !needle ||
        `${course.name} ${course.code} ${course.academy ?? ''} ${course.englishName ?? ''} ${disciplineValues(course).join(' ')} ${course.teacher}`
          .toLowerCase()
          .includes(needle),
    );
    if (exact.length || !/^[\u4e00-\u9fff]{5,}$/.test(needle))
      return { filteredCatalog: exact, approximate: false };
    // Short Chinese titles are often recalled with word order changes. Never use fuzzy matches for credit recognition.
    const pairs = new Set(
      Array.from(needle.slice(1), (_, i) => needle.slice(i, i + 2)),
    );
    const chars = new Set(needle);
    const nearby = candidates.filter(
      (c) =>
        [...chars].filter((v) => c.name.includes(v)).length >=
          chars.size * 0.75 &&
        [...pairs].filter((v) => c.name.includes(v)).length >=
          Math.max(2, pairs.size * 0.4),
    );
    return { filteredCatalog: nearby, approximate: nearby.length > 0 };
  }, [
    activeType,
    campusFilter,
    catalogDay,
    catalogPeriod,
    catalogWeek,
    catalog,
    onlyNonClosed,
    onlyPersonal,
    personalIDs,
    onlyAvailable,
    findConflicts,
    selectedCodes,
    academy,
    level,
    onlyMatched,
    search,
    selectedDiscipline,
    teacherSearch,
  ]);
  const catalogPageCount = Math.max(
    1,
    Math.ceil(filteredCatalog.length / PAGE_SIZE),
  );
  const effectiveCatalogPage = Math.min(catalogPage, catalogPageCount);
  const visibleCatalog = filteredCatalog.slice(
    (effectiveCatalogPage - 1) * PAGE_SIZE,
    effectiveCatalogPage * PAGE_SIZE,
  );

  function addCourse(course: Course) {
    if (selectedCodes.has(course.id)) return;
    const previous = plan.find((c) => c.code === course.code);
    if (
      previous &&
      !confirm(`已选同编码的「${previous.name}」，要换成「${course.name}」吗？`)
    )
      return;
    if (previous) removeCourse(previous.id);
    if (!plan.length && !hasWeek(course, week))
      setWeek(teachingWeeks.find((w) => hasWeek(course, w)) ?? 1);
    const nextCourse = {
      ...course,
      rationale: course.rationale ?? defaultRationale(course),
      degreeRole: isCoreOrProfessionalCourse(course, selectedDiscipline)
        ? '建议学位课'
        : '待确认',
    };
    setPlan((current) => [...current, nextCourse]);
    if (nextCourse.degreeRole === '建议学位课')
      setDegreeCodes((current) => new Set([...current, nextCourse.id]));
    setPlanDirty(true);
    setMessage(`已加入：${course.name}`);
  }

  function savePersonal(items: Course[], enroll: boolean) {
    const edited = editor && typeof editor === 'object' ? editor : null;
    const old = edited && plan.find((c) => c.id === edited.id);
    const updated = edited
      ? personal.map((c) => (c.id === edited.id ? items[0] : c))
      : [...items, ...personal];
    setPersonal(updated);
    if (old) {
      setPlan(
        plan.flatMap((c) => (c.id === old.id ? (enroll ? items : []) : [c])),
      );
    } else if (enroll) {
      setPlan([...plan, ...items]);
    }
    const marks = new Set(degreeCodes);
    for (const c of items) {
      if (!enroll || !isCoreOrProfessionalCourse(c, selectedDiscipline))
        marks.delete(c.id);
      else if (!old || !isCoreOrProfessionalCourse(old, selectedDiscipline))
        marks.add(c.id);
    }
    setDegreeCodes(marks);
    if (enroll && !plan.length) {
      const latest = lastWeek(items, weekCount);
      const first = Array.from({ length: latest }, (_, i) => i + 1).find((w) =>
        items.some((c) => hasWeek(c, w)),
      );
      if (first) setWeek(first);
    }
    setPlanDirty(true);
    setEditor(null);
    if (!edited || section === 'catalog') {
      clearFilters();
      if (onlyPersonal) setOnlyPersonal(true);
      document.getElementById('results')?.scrollTo(0, 0);
    }
    setMessage(
      edited
        ? '课程已更新'
        : `已追加 ${items.length} 门自定义课程${enroll ? '并加入已选方案' : '，可在目录中选课'}。`,
    );
  }

  function deletePersonal(course: Course) {
    if (
      !window.confirm(
        `删除自定义课程「${course.name}」？${selectedCodes.has(course.id) ? '这门课也会从本学期已选方案移除。' : ''}`,
      )
    )
      return;
    setPersonal(personal.filter((c) => c.id !== course.id));
    removeCourse(course.id);
    if (personal.length === 1) clearFilters();
    setMessage('已删除自定义课程。');
  }

  function removeCourse(code: string) {
    setPlan((current) => current.filter((course) => course.id !== code));
    setDegreeCodes((current) => {
      const next = new Set(current);
      next.delete(code);
      return next;
    });
    setPlanDirty(true);
  }

  function toggleDegree(code: string) {
    setDegreeCodes((current) => {
      const next = new Set(current);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
    setPlanDirty(true);
  }

  function updateEnglishMode(kind: 'doctoral' | 'masters', mode: EnglishMode) {
    setEnglishPlan((current) => ({ ...current, [kind]: mode }));
    setPlanDirty(true);
    setMessage(
      `${kind === 'doctoral' ? '博士英语' : '硕士英语'}已设置为：${mode}`,
    );
  }

  function clearFilters() {
    setSearch('');
    setOnlyPersonal(false);
    setTeacherSearch('');
    setAcademy('');
    setLevel('');
    setOnlyMatched(false);
    setActiveType('全部');
    setCampusFilter('全部校区');
    setCatalogDay('');
    setCatalogWeek('');
    setCatalogPeriod('');
    setOnlyAvailable(false);
    setOnlyNonClosed(false);
    setCatalogPage(1);
  }
  function jump(to: Section) {
    setMessage('');
    navigate(to);
    window.scrollTo({ top: 0 });
  }
  function resetPlan() {
    if (
      !window.confirm(
        `清空 ${config.label} 的 ${plan.length} 门已选课程？培养设置和其他学期会保留。`,
      )
    )
      return;
    setPlan([]);
    setDegreeCodes(new Set());
    setPlanDirty(true);
    setMessage('已清空本学期选课。');
  }
  function downloadBackup() {
    const blob = new Blob(
      [
        JSON.stringify(
          { ...snapshot, exportedAt: new Date().toISOString() },
          null,
          2,
        ),
      ],
      { type: 'application/json' },
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `国科大-${config.label}-选课方案.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function restoreBackup(file?: File) {
    if (!file) return;
    setBusy(true);
    try {
      const data = parsePlan(await file.text(), term, personal);
      const { hasPersonal } = data;
      if (
        !window.confirm(
          `用备份中的 ${data.plan.length} 门课程替换 ${config.label} 方案？${hasPersonal ? '本学期自定义课程也会替换为备份中的 ' + data.personal.length + ' 门。' : '将保留本学期自定义课程。'}身份、学科和专业课结构设置会应用于两个学期。`,
        )
      )
        return;
      if (data.studentType !== studentType) setTarget(null);
      applyPlan(data, baseCatalog);
      setPlanDirty(true);
      clearFilters();
      setMessage('已恢复本学期方案。');
    } catch (error) {
      setMessage(
        error instanceof Error && !(error instanceof SyntaxError)
          ? error.message
          : '无法识别备份，原方案已保留。',
      );
    } finally {
      setBusy(false);
    }
  }
  async function updateCatalog(file?: File) {
    setBusy(true);
    try {
      let courses: Course[],
        payload = '';
      if (file) {
        if (!/\.xlsx$/i.test(file.name))
          throw new Error('请使用 .xlsx 格式的国科大课表。');
        const fileTerm = file.name.match(/(20\d\d)年?\s*(春|秋)/);
        if (
          fileTerm &&
          !config.label.replace(' ', '').startsWith(fileTerm[1] + fileTerm[2])
        )
          throw new Error('文件名与当前学期不符，请先切换学期。');
        const { readSheet } = await import('read-excel-file/browser');
        const rows = parseCatalog(await readSheet(file, { worker: false }));
        courses = rows.map(forTerm(term));
        payload = JSON.stringify({ name: file.name, rows });
      } else courses = await builtIn(term);
      const missing = reconcile(plan, [...personal, ...courses]).stale.length;
      if (
        !window.confirm(
          `将 ${config.label} 课程库更新为${file ? '导入的' : '内置的'} ${courses.length} 个教学班？\n自定义课程会保留。匹配班级的排课将同步更新。${missing ? `有 ${missing} 门未匹配，将保留原记录并标注。` : ''}`,
        )
      )
        return;
      if (file) localStorage.setItem(catalogKey, payload);
      else localStorage.removeItem(catalogKey);
      setBaseCatalog(courses);
      setCustomSource(file?.name ?? '');
      setLoadError('');
      applyPlan({ ...snapshot, degreeCodes }, courses);
      if (plan.length) setPlanDirty(true);
      clearFilters();
      setWeek(1);
      setMessage(`课程库已更新，共 ${courses.length} 个教学班。`);
    } catch (error) {
      setMessage(
        error instanceof DOMException
          ? '无法保存课程库，请检查浏览器存储空间。'
          : error instanceof Error
            ? `更新失败，${error.message}`
            : '课程库更新失败，请检查课表。',
      );
    } finally {
      setBusy(false);
    }
  }

  const currentWeekCourses = plan.filter((course) => hasWeek(course, week));
  const englishOptions: Array<{
    key: 'doctoral' | 'masters';
    label: string;
    code: string;
    options: EnglishMode[];
  }> = [
    ...(isRegularDoctor || rules.combined
      ? [
          {
            key: 'doctoral' as const,
            label: '博士英语',
            code: '英语B',
            options: ['免修', '线下课', '未选择'] as EnglishMode[],
          },
        ]
      : []),
    ...(!isRegularDoctor && studentType !== '未选择'
      ? [
          {
            key: 'masters' as const,
            label: '硕士英语',
            code: '英语A',
            options: ['MOOC', '免修', '线下课', '未选择'] as EnglishMode[],
          },
        ]
      : []),
  ];

  function turnPage(page: number) {
    setCatalogPage(page);
    document.getElementById('results')?.scrollTo(0, 0);
    document.getElementById('results')?.scrollIntoView({ block: 'start' });
  }
  const backupActions = (
    <div className="data-actions">
      <button className="quiet-button" onClick={downloadBackup}>
        <Download size={15} />
        下载备份
      </button>
      <label className="quiet-button file-label">
        <Upload size={15} />
        恢复备份
        <input
          type="file"
          aria-label="恢复备份"
          accept=".json,application/json"
          onChange={(e) => {
            void restoreBackup(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </label>
    </div>
  );
  return (
    <main className="site-shell">
      <header className="masthead">
        <div className="wrap brand-row">
          <div className="brand">
            <span>
              <GraduationCap size={25} />
            </span>
            <div>
              <p>中国科学院大学</p>
              <h1>研究生选课规划</h1>
            </div>
          </div>
          <div className="terms" aria-label="切换学期">
            {(['fall2026', 'spring2027'] as const).map((key) => (
              <button
                key={key}
                aria-pressed={term === key}
                disabled={busy}
                onClick={() => {
                  if (
                    storageError &&
                    planDirty &&
                    !confirm('修改尚未自动保存，切换将丢失修改。确定继续？')
                  )
                    return;
                  changeTerm(key);
                }}
              >
                {terms[key].label}
              </button>
            ))}
          </div>
        </div>
      </header>
      <div className="nav-bar">
        <div className="wrap nav-row">
          <nav aria-label="规划工具">
            {sections.map(({ id, title, icon: Icon }) => (
              <button
                key={id}
                aria-current={section === id ? 'page' : undefined}
                onClick={() => jump(id)}
              >
                <Icon size={17} />
                {title}
                {id === 'plan' && <em>{plan.length}</em>}
              </button>
            ))}
          </nav>
          <button
            className="live-summary"
            onClick={() => {
              if (conflicts.length) setWeek(conflicts[0].week);
              jump(conflicts.length ? 'week' : 'plan');
            }}
          >
            <span>
              本学期 <strong>{termCredits.toFixed(1)}</strong> 分
            </span>
            <span className="year-link">
              秋春合计 <strong>{year.total.toFixed(1)}</strong> 分
            </span>
            <span className="closed-count">{closedCourses.length} 门闭卷</span>
            <b className={conflicts.length ? 'warning' : ''}>
              {conflicts.length ? `${conflicts.length} 组冲突` : '无时间冲突'}
            </b>
            <ArrowRight size={14} />
          </button>
        </div>
      </div>
      {otherError && (
        <p className="wrap alert" role="alert">
          {otherError}
        </p>
      )}
      {storageError && (
        <p className="wrap alert" role="alert">
          {storageError}
        </p>
      )}
      {loadError && (
        <p className="wrap alert" role="alert">
          {loadError}
        </p>
      )}
      {(campusMix || stale.size > 0) && (
        <div className="wrap alert">
          {campusMix && '已选课程横跨雁栖湖和城区，请核对跨校区选课限制。 '}
          {stale.size > 0 &&
            `${stale.size} 门已选课在当前库中未匹配，暂用原排课，请核对。`}
        </div>
      )}
      {!ready ? (
        <div className="wrap empty-state">正在读取{config.label}课表…</div>
      ) : (
        <div inert={busy}>
          {editor && (
            <PersonalCourses
              mode={editor}
              term={term}
              existing={[...catalog, ...plan]}
              disciplines={disciplineOptions}
              selected={
                typeof editor === 'object' && selectedCodes.has(editor.id)
              }
              onSave={savePersonal}
              close={() => setEditor(null)}
            />
          )}
          {section === 'settings' && (
            <>
              <section className="settings-panel wrap panel">
                <div className="section-head">
                  <div>
                    <p className="eyebrow">个性化规则检查</p>
                    <h2>身份与一级学科</h2>
                  </div>
                  <span className="status">秋春共用 · 本机保存</span>
                </div>
                <div className="settings-grid">
                  <label className="select-field">
                    <span>研究生身份</span>
                    <select
                      value={studentType}
                      onChange={(event) => {
                        setStudentType(event.target.value as StudentType);
                        setTarget(null);
                        setPlanDirty(true);
                      }}
                    >
                      <option value="未选择">请选择身份</option>
                      {STUDENT_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type === '硕士研究生'
                            ? '硕士研究生（学术型）'
                            : type}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="select-field">
                    <span>一级学科 / 专业领域</span>
                    <select
                      value={selectedDiscipline}
                      onChange={(event) => {
                        setSelectedDiscipline(event.target.value);
                        setOnlyMatched(false);
                        setCatalogPage(1);
                        setPlanDirty(true);
                      }}
                    >
                      <option value="">请选择学科或领域</option>
                      {disciplineOptions.map((discipline) => (
                        <option key={discipline} value={discipline}>
                          {discipline}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {studentType !== '未选择' && (
                  <div className="scheme-guide">
                    <b>
                      默认规划目标 {rules.total} 分　·　公共学位课{' '}
                      {year.publicTarget} 分　·　 专业学位课 ≥{' '}
                      {rules.professional} 分　·　
                      {rules.elective
                        ? '公共选修 ≥ 2 分'
                        : '公共选修无最低要求'}
                    </b>
                    <p>
                      {rules.note}。 研讨课、实验课、实践课只计专业选修。
                      {rules.regular &&
                        '9 分由公共 5 分和专业最低 4 分相加，课程总要求请按培养方案调整。'}
                      {rules.engineering &&
                        '另需工程伦理（慕课）1 分，属公共必修非学位课。'}
                      {studentType === '工程硕士' && '专业选修至少 2 分。'}
                      {studentType === '其他专业学位硕士' &&
                        '工程伦理等额外必修课请按培养方案核对。'}
                    </p>
                  </div>
                )}
                <p className="settings-note">
                  统一按《课程学习及选课须知2026》第 10、23
                  页核对，课程总目标可在已选方案中调整。身份和学科两学期共用。共享课程按所选学科的属性和培养层次核算。这里只统计课程学习学分，开题、中期考核等必修环节另计，具体要求以培养单位为准。
                </p>
              </section>

              <section className="english-panel wrap panel">
                <div className="section-head">
                  <div>
                    <p className="eyebrow">公共必修 · 英语</p>
                    <h2>英语课程选择</h2>
                  </div>
                  <span className="status">
                    {config.label} · 已计 {year[term].english} 分
                  </span>
                </div>
                <p className="english-intro">
                  {studentType === '未选择'
                    ? '请先在上方选择研究生身份，系统会显示对应的英语课程路径。'
                    : '硕士英语免修或 MOOC（慕课）均计 3 分，博士英语免修计 2 分。每个层次每学年只计一次，两学期都选时优先计入秋季。对应线下课不重复计分。英语 B 须同学期选齐读写和听说两类。硕博连读取得博士资格后认定博士英语。'}
                </p>
                <div className="english-options">
                  {englishOptions.map((item) => (
                    <div className="english-option" key={item.key}>
                      <div className="english-option-head">
                        <div>
                          <b>{item.label}</b>
                          <span>{item.code}</span>
                        </div>
                        <strong>{englishPlan[item.key]}</strong>
                      </div>
                      <div className="english-buttons">
                        {item.options.map((mode) => (
                          <button
                            key={mode}
                            className={
                              englishPlan[item.key] === mode ? 'active' : ''
                            }
                            onClick={() => updateEnglishMode(item.key, mode)}
                          >
                            {mode === 'MOOC'
                              ? 'MOOC（慕课）+3 分'
                              : mode === '免修'
                                ? item.key === 'doctoral'
                                  ? '免修 +2 分'
                                  : '免修 +3 分'
                                : mode === '未选择'
                                  ? '撤销选择'
                                  : mode}
                          </button>
                        ))}
                      </div>
                      {year[item.key] && (
                        <p className="shared-label">
                          {terms[year[item.key]!].label}已按
                          {item.key === 'doctoral' ? '免修' : year.mastersMode}
                          计入 {item.key === 'doctoral' ? 2 : 3} 分
                        </p>
                      )}
                      {englishPlan[item.key] === '线下课' && (
                        <a
                          className="english-link"
                          href="#catalog"
                          onClick={() => {
                            clearFilters();
                            setSearch(item.code);
                            jump('catalog');
                            setCatalogPage(1);
                          }}
                        >{`在课程目录中查看${item.code}班级 →`}</a>
                      )}
                    </div>
                  ))}
                  {studentType === '未选择' && (
                    <div className="english-empty">
                      选择身份后显示适用的英语课程选项。
                    </div>
                  )}
                </div>
              </section>

              <section className="rules-panel wrap panel">
                <div className="section-head">
                  <div>
                    <p className="eyebrow">培养方案参考</p>
                    <h2>课程属性与选课注意事项</h2>
                  </div>
                  <span className="status">以培养单位最新通知为准</span>
                </div>
                <div className="rules-grid">
                  <details open>
                    <summary>课程属性与课程编码</summary>
                    <p>
                      课程编号第 14 位代表课程属性：1 学科核心课、2
                      专业核心课、3 专业课、4 研讨课、5 实验课、6 实践课、7
                      科学前沿讲座、B 公共必修课、X 公共选修课。
                    </p>
                    <p>
                      课程编号第 18 位代表开课校区：H 雁栖湖、Y 玉泉路、Z
                      中关村；第 13 位代表培养层次：M 硕士、D 博士、P
                      硕博通用/博士通用课程。
                    </p>
                    <p className="rule-warning">
                      请核对跨校区选课限制。研讨课、实验课、实践课仅计入专业选修。
                    </p>
                  </details>
                  <details>
                    <summary>公共学位课</summary>
                    <p>
                      硕士按 7 分核对，包括新时代中国特色社会主义理论与实践 2
                      分、自然辩证法概论 1 分、学术道德与学术写作规范 1
                      分和硕士学位英语 3 分。通论、分论各 0.5
                      分，同一部分不重复计分。
                    </p>
                    <p>
                      直博和硕博连读另需中国马克思主义与当代 2 分、博士学位英语
                      2 分，共 11 分。普博核对这两项及学术道德与学术写作规范 1
                      分，共 5 分。英语免修、慕课及对应线下课不重复计分。
                    </p>
                    <p className="rule-warning">
                      公共必修课中的分班课名额有限，请按身份和培养方案选择正确课程，不要仅凭课程名称判断是否计入学位要求。
                    </p>
                  </details>
                  <details>
                    <summary>讲座学分与学期下限</summary>
                    <p>
                      人文系列讲座和科学前沿讲座按学年分别累计，满 20 学时各计 1
                      分。两类讲座均不计入秋、春各 10 分的参考下限。
                    </p>
                    <p>
                      课表中的科学前沿讲座待认定。认定后可手动添加 1
                      分课程，属性选「科学前沿讲座（已认定）」或「人文系列讲座」，分别计入专业选修或公选。
                    </p>
                  </details>
                  <details>
                    <summary>公共选修课</summary>
                    <p>
                      硕士、直博及硕博连读通常按秋春合计 2
                      学分核对公共选修课。普博未设公选最低要求。公共选修计入课程总学分，不计入公共学位课。
                    </p>
                    <p>
                      课程编号第 14 位为 X
                      的课程属于公共选修课，实行限选、先到先得；体育类公共选修课每学期限选
                      1 门。
                    </p>
                    <p className="rule-warning">
                      公共选修课能否计入培养方案、课程属性是否发生变化，请以选课系统显示和培养单位审核结果为准。
                    </p>
                  </details>
                </div>
              </section>

              <section className="wrap panel rules-panel">
                <h2>本学期方案备份</h2>
                <p className="guide">
                  备份包含本学期已选课、所有自定义课程、学位课标记和个人设置。旧版本备份请在
                  2026 秋季恢复。
                </p>
                {backupActions}
              </section>
            </>
          )}
          {section === 'plan' && (
            <>
              <div className="wrap plan-title">
                <div>
                  <h2>{config.label} · 选课方案</h2>
                  <p className="guide">
                    秋春合并核对公共学位课、专业学位课和公共选修课。下方已选课程和时间冲突按当前学期显示。
                  </p>
                </div>
                {backupActions}
              </div>
              {(studentType === '未选择' || !selectedDiscipline) && (
                <div className="wrap hint-bar">
                  设置研究生身份和一级学科后，可核对学位课结构。
                  <button onClick={() => jump('settings')}>去设置 →</button>
                </div>
              )}
              <AnnualPlan
                year={year}
                target={target ?? String(year.defaultTarget)}
                average={average}
                setTarget={(v) => {
                  setTarget(v);
                  setPlanDirty(true);
                }}
                setAverage={(v) => {
                  setAverage(v);
                  setPlanDirty(true);
                }}
                discipline={selectedDiscipline}
                showTermTarget={showTermTarget}
                openSettings={() => jump('settings')}
                findCourse={(q) => {
                  clearFilters();
                  setSearch(q);
                  setActiveType('公共学位课');
                  jump('catalog');
                }}
              />
              <section className="metrics wrap">
                <Metric
                  label="本学期参考学分"
                  value={termCredits.toFixed(1)}
                  target={showTermTarget ? '/ 10 分' : '分'}
                  tone="mint"
                  good={showTermTarget ? termCredits >= 10 : null}
                />
                <Metric
                  label="秋春专业学位课"
                  value={professionalCredits.toFixed(1)}
                  target={
                    professionalTarget ? `/ ${professionalTarget} 分` : '待设置'
                  }
                  tone="blue"
                  good={
                    professionalTarget
                      ? professionalCredits >= professionalTarget
                      : null
                  }
                />
                {rules.regular ? (
                  <>
                    <Metric
                      label="本学科硕博通用 / 博士课"
                      value={String(year.doctoralCount)}
                      target="/ 1 门"
                      tone="rose"
                      good={year.doctoralGap === 0}
                    />
                    <Metric
                      label="秋春公共学位课"
                      value={year.publicCredits.toFixed(1)}
                      target="/ 5 分"
                      tone="gold"
                      good={year.publicGap === 0}
                    />
                  </>
                ) : (
                  <>
                    {' '}
                    <Metric
                      label="本学科核心课"
                      value={String(coreCount)}
                      target={rules.core ? `/ ${rules.core} 门` : '待设置'}
                      tone="rose"
                      good={rules.core ? coreCount >= rules.core : null}
                    />
                    <Metric
                      label="本学科专业课"
                      value={String(professionalCount)}
                      target={rules.group ? `/ ${rules.group} 门` : '待设置'}
                      tone="gold"
                      good={rules.group ? year.groupGap === 0 : null}
                    />
                  </>
                )}
                <Metric
                  label={
                    rules.elective
                      ? '秋春公共选修'
                      : '秋春公共选修（无最低要求）'
                  }
                  value={publicElectiveCredits.toFixed(1)}
                  target={rules.elective ? '/ 2 分' : '分'}
                  tone="lilac"
                  good={rules.elective ? publicElectiveCredits >= 2 : null}
                />
              </section>

              <section className="workspace wrap">
                <div className="plan-panel panel">
                  <div className="section-head">
                    <div>
                      <p className="eyebrow">我的课程</p>
                      <h2>已选课程</h2>
                    </div>
                    <span
                      className={conflicts.length ? 'status danger' : 'status'}
                    >
                      {conflicts.length
                        ? `${conflicts.length} 组时间冲突`
                        : '无时间冲突'}
                    </span>
                  </div>
                  <div className="plan-toolbar">
                    <span>
                      {plan.length} 门已选 · {closedCourses.length} 门闭卷
                    </span>
                    <button
                      className="text-button"
                      disabled={!plan.length}
                      onClick={resetPlan}
                    >
                      <RotateCcw size={14} />
                      清空本学期
                    </button>
                  </div>
                  {conflicts.length > 0 && (
                    <button
                      className="alert"
                      onClick={() => {
                        setWeek(conflicts[0].week);
                        jump('week');
                      }}
                    >
                      查看冲突详情和课表 →
                    </button>
                  )}
                  {year[term].english > 0 && (
                    <div className="hint-bar">
                      {year.doctoral === term && '博士英语免修 +2 分　'}
                      {year.masters === term &&
                        `硕士英语${year.mastersMode === '免修' ? '免修' : ' MOOC'} +3 分　`}
                      <button onClick={() => jump('settings')}>
                        调整英语设置 →
                      </button>
                    </div>
                  )}
                  <div className="selected-list">
                    {plan.length ? (
                      plan.map((course) => (
                        <article
                          className={`selected-card ${toneForCourse(course.code)}`}
                          key={course.id}
                        >
                          <div className="card-color" />
                          <div className="selected-main">
                            <div className="selected-title">
                              <h3>{course.name}</h3>
                              {personalIDs.has(course.id) && (
                                <button
                                  className="text-button"
                                  onClick={() => setEditor(course)}
                                >
                                  编辑自定义课
                                </button>
                              )}
                              <span className="credit-badge">
                                {course.credit} 学分
                              </span>
                            </div>
                            {!eligiblePlan.includes(course) && (
                              <span className="warning">
                                {year[term].excluded.get(course.id)}
                              </span>
                            )}
                            {stale.has(course.id) && (
                              <b className="warning">
                                本学期课程库未匹配，请核实
                              </b>
                            )}
                            <p className="course-meta">
                              {course.code} ·{' '}
                              {courseCampus(course) || '校区待定'} ·{' '}
                              {course.teacher || '教师待定'} ·{' '}
                              {courseTypeForDiscipline(
                                course,
                                selectedDiscipline,
                              )}{' '}
                              · {shortExam(course.exam)}
                            </p>
                            {(rules.two || rules.regular) &&
                              eligiblePlan.includes(course) &&
                              isCoreOrProfessionalCourse(
                                course,
                                selectedDiscipline,
                              ) && (
                                <span
                                  className={`discipline-match ${selectedDiscipline && matchesDiscipline(course, selectedDiscipline) ? 'match' : 'supplement'}`}
                                >
                                  {selectedDiscipline
                                    ? matchesDiscipline(
                                        course,
                                        selectedDiscipline,
                                      )
                                      ? `${sharedMatch(course, selectedDiscipline) ? '共享一级学科' : '一级学科匹配'} · ${selectedDiscipline} · ${degreeCodes.has(course.id) && (!rules.regular || /硕博通用|博士/.test(courseLevelForDiscipline(course, selectedDiscipline))) ? '已计入学位课结构' : '未计入结构'}`
                                      : '非本学科，勾选后暂计学位学分，须审核，不计结构'
                                    : '尚未选择一级学科，暂无法核验'}
                                </span>
                              )}
                            <p className="course-schedule">
                              {course.sessions.length
                                ? course.sessions
                                    .map(
                                      (session) =>
                                        `${session.day} ${session.periods} 节（${session.weeks}）${session.room ?? ''}`,
                                    )
                                    .join('；')
                                : '线上课程 · 无固定课堂时段'}
                            </p>
                          </div>
                          <div className="card-actions">
                            {year[term].publicByID.has(course.id) ? (
                              <span className="degree-toggle active auto-degree">
                                <BookOpenCheck size={14} />
                                公共学位课 ·{' '}
                                {year[term].publicByID.get(course.id)} 分
                              </span>
                            ) : year[term].autoRole.has(course.id) ? (
                              <span className="degree-toggle active auto-degree">
                                {year[term].autoRole.get(course.id)}
                              </span>
                            ) : !eligiblePlan.includes(course) ? (
                              <span className="degree-toggle">未计分</span>
                            ) : (
                              <button
                                className={
                                  eligiblePlan.includes(course) &&
                                  degreeCodes.has(course.id)
                                    ? 'degree-toggle active'
                                    : 'degree-toggle'
                                }
                                onClick={() => toggleDegree(course.id)}
                                disabled={
                                  !eligiblePlan.includes(course) ||
                                  !isCoreOrProfessionalCourse(
                                    course,
                                    selectedDiscipline,
                                  )
                                }
                                title="勾选为专业学位课，取消勾选计作专业选修"
                              >
                                <BookOpenCheck size={14} />
                                {isCoreOrProfessionalCourse(
                                  course,
                                  selectedDiscipline,
                                )
                                  ? degreeCodes.has(course.id)
                                    ? '专业学位课'
                                    : '专业选修'
                                  : '非学位课'}
                              </button>
                            )}
                            <button
                              className="icon-button"
                              onClick={() => removeCourse(course.id)}
                              title="移出方案"
                              aria-label={`移出${course.name}`}
                            >
                              <X size={16} />
                            </button>
                          </div>
                        </article>
                      ))
                    ) : (
                      <div className="empty-plan">
                        <b>还没有加入课堂课程</b>
                        <span>
                          <button
                            className="text-button"
                            onClick={() => jump('catalog')}
                          >
                            前往课程目录选课 →
                          </button>
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="important-note">
                    <b>
                      <Info size={16} />
                      学位课请最终确认
                    </b>
                    <span>
                      公共学位课自动识别。 核心课和专业课可手动勾选。
                      最终认定请以培养单位审核为准。
                    </span>
                  </div>
                </div>

                <aside className="checks-panel panel">
                  <div className="section-head">
                    <div>
                      <p className="eyebrow">培养要求检查</p>
                      <h2>当前进度</h2>
                    </div>
                    <Layers3 size={20} className="muted-icon" />
                  </div>
                  <Requirement
                    label="本学期参考学分"
                    current={`${termCredits.toFixed(1)}${showTermTarget ? ' / 10' : ''} 分`}
                    done={showTermTarget && termCredits >= 10}
                    note={
                      isRegularDoctor
                        ? '普博不计硕士层次课程，两类讲座均不计学期下限'
                        : '含英语认定，学期下限不含人文系列和科学前沿讲座'
                    }
                  />
                  <Requirement
                    label="秋春学位课"
                    current={degreeCreditCurrent}
                    done={degreeCreditDone}
                    note={`公共 ${year.publicCredits} 分，专业 ${professionalCredits} 分，两类需分别满足`}
                  />
                  <Requirement
                    label={
                      rules.two
                        ? '2＋2 学位课结构'
                        : rules.regular
                          ? '普博学位课结构'
                          : '课程结构'
                    }
                    current={degreeStructureCurrent}
                    done={degreeStructureDone}
                    note={rules.note}
                  />
                  {rules.elective > 0 && (
                    <Requirement
                      label="秋春公共选修"
                      current={`${publicElectiveCredits.toFixed(1)} / 2 分`}
                      done={publicElectiveCredits >= 2}
                      note={`秋季 ${year.fall2026.elective} 分，春季 ${year.spring2027.elective} 分，不计入学位课`}
                    />
                  )}
                  <div className="next-term">
                    <b>学分目标参考</b>
                    {showTermTarget ? (
                      <>
                        <span>集中教学秋、春学期一般各修满 10 学分。</span>
                        <span>
                          总分目标按上方设置核算，夏季学分请另行核对。
                        </span>
                      </>
                    ) : (
                      <span>请先选择研究生身份。</span>
                    )}
                  </div>
                </aside>
              </section>
            </>
          )}
          {section === 'week' && (
            <section
              className="timetable wrap"
              data-view={scheduleView ?? 'auto'}
            >
              <div className="timetable-head">
                <div>
                  <p className="eyebrow">
                    {config.label} · 本周 {currentWeekCourses.length} 门
                  </p>
                  <h2>
                    第 {week} 周 <small>{dateRangeForWeek(term, week)}</small>
                  </h2>
                </div>
                <div className="week-actions">
                  <button
                    className="round-button"
                    aria-label="上一周"
                    onClick={() => setWeek(Math.max(1, week - 1))}
                    disabled={week === 1}
                  >
                    <ChevronLeft size={17} />
                  </button>
                  <div className="week-jump">
                    {teachingWeeks.map((item) => (
                      <button
                        key={item}
                        className={item === week ? 'active' : ''}
                        onClick={() => setWeek(item)}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                  <button
                    className="round-button"
                    aria-label="下一周"
                    onClick={() => setWeek(Math.min(weekCount, week + 1))}
                    disabled={week === weekCount}
                  >
                    <ChevronRight size={17} />
                  </button>
                </div>
              </div>

              {term === 'spring2027' && (
                <p className="guide">
                  {week <= 16
                    ? '春季学期从 2 月 22 日至 6 月 13 日。第 17–18 周为夏季学期，之后按课表周次顺延。'
                    : week <= 18
                      ? '本周属于夏季学期，显示春季课表中延续至本周的排课。'
                      : '本周超出学校公布的春夏校历，日期按周次推算，请向开课院系核实。'}
                </p>
              )}
              {term === 'fall2026' && week > 20 && (
                <p className="guide">
                  以下为课表中的延长排课，日期按周次推算，请向开课院系核实。
                </p>
              )}
              {!!conflicts.length && (
                <div className="conflict-summary">
                  <b>{conflicts.length} 组冲突 · 点击查看首次冲突</b>
                  {conflicts.map(({ course, other, week: w, day, period }) => (
                    <button
                      key={JSON.stringify([course.id, other.id])}
                      className="conflict-chip"
                      onClick={() => setWeek(w)}
                    >
                      {course.name} × {other.name} · 第{w}周 {day} 第{period}节
                    </button>
                  ))}
                </div>
              )}
              {!currentWeekCourses.length && (
                <div className="hint-bar">
                  本周没有已排课程。
                  <button
                    onClick={() => {
                      clearFilters();
                      setCatalogWeek(String(week));
                      jump('catalog');
                    }}
                  >
                    查看本周开课 →
                  </button>
                </div>
              )}
              <div className="view-switch">
                <button
                  className="view-grid"
                  onClick={() => setScheduleView('grid')}
                >
                  周视图
                </button>
                <button
                  className="view-agenda"
                  onClick={() => setScheduleView('agenda')}
                >
                  日程列表
                </button>
              </div>
              <div className="agenda">
                {weekAgenda(currentWeekCourses, week).map(
                  ({ course, session, periods, conflict }, i) => (
                    <article key={i} className={conflict ? 'overlap' : ''}>
                      <div>
                        <b>{session.day}</b>
                        <span>{session.periods} 节</span>
                      </div>
                      <div>
                        <b>
                          {course.name}
                          {conflict && <em>冲突</em>}
                        </b>
                        <span>
                          {PERIODS[periods[0] - 1]?.[1].split('–')[0]}–
                          {
                            PERIODS[periods[periods.length - 1] - 1]?.[1].split(
                              '–',
                            )[1]
                          }{' '}
                          · {session.room || '地点待定'}
                        </span>
                        <span>
                          {course.teacher} · {courseCampus(course)}
                        </span>
                      </div>
                    </article>
                  ),
                )}
              </div>
              <div className="calendar-wrap">
                <div className="calendar-grid">
                  <div className="calendar-cell calendar-head time-head">
                    节次 / 时间
                  </div>
                  {DAYS.map((day) => (
                    <div className="calendar-cell calendar-head" key={day}>
                      {day}
                    </div>
                  ))}
                  {PERIODS.map(([period, time]) => (
                    <div className="calendar-row" key={period}>
                      <div className="calendar-cell time-cell">
                        <b>{period}</b>
                        <span>{time}</span>
                      </div>
                      {DAYS.map((day) => {
                        const courses = currentWeekCourses.filter((course) =>
                          slotAt(course, day, Number(period), week),
                        );
                        const cellConflict = courses.length > 1;
                        return (
                          <div
                            className={`calendar-cell lesson-cell ${cellConflict ? 'has-conflict' : ''}`}
                            key={`${day}-${period}`}
                          >
                            {cellConflict && (
                              <span className="cell-conflict-label">冲突</span>
                            )}
                            <div
                              className={`lesson-stack ${cellConflict ? 'conflict-stack' : ''}`}
                            >
                              {courses.map((course) => {
                                const courseConflict = cellConflict;
                                return (
                                  <div
                                    className={`lesson ${toneForCourse(course.code)} ${courseConflict ? 'lesson-conflict' : ''}`}
                                    key={`${course.id}-${day}-${period}`}
                                  >
                                    <b>{course.name}</b>
                                    <span>
                                      {slotAt(course, day, Number(period), week)
                                        ?.room || '地点待定'}{' '}
                                      · {course.credit}分
                                    </span>
                                    {courseConflict && <em>与其他课程冲突</em>}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
              <div className="calendar-caption">
                <CalendarDays size={15} />
                红色表示本周有时间冲突。无固定时段的课程请在已选方案中查看。
              </div>
            </section>
          )}
          {section === 'catalog' && (
            <section className="catalog wrap" id="catalog">
              <div className="catalog-top">
                <div>
                  <h2>{config.label}课程目录</h2>
                  <p className="catalog-summary">
                    {customSource || '内置课表'} · 共{' '}
                    {catalog.length.toLocaleString('zh-CN')} 个教学班 · 第 1–
                    {weekCount} 周
                    {personal.length > 0 &&
                      ` · 含 ${personal.length} 门自定义课`}
                  </p>
                </div>
                <div className="data-actions">
                  <button
                    className="quiet-button personal-primary"
                    onClick={() => setEditor('manual')}
                  >
                    <Plus size={16} />
                    添加课程
                  </button>
                  <button
                    className="quiet-button"
                    onClick={() => setEditor('batch')}
                  >
                    <ListPlus size={16} />
                    批量追加
                  </button>
                  <label
                    className="quiet-button file-label"
                    title="用国科大 Excel 课表更新本学期基础课程库，保留自定义课程"
                  >
                    <FileSpreadsheet size={16} />
                    更新整学期课表
                    <input
                      aria-label="导入 Excel"
                      type="file"
                      accept=".xlsx"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void updateCatalog(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {(customSource || loadError) && (
                    <button
                      className="quiet-button"
                      onClick={() => void updateCatalog()}
                    >
                      恢复内置库
                    </button>
                  )}
                  <button className="quiet-button" onClick={clearFilters}>
                    <RotateCcw size={14} />
                    重置筛选
                  </button>
                </div>
              </div>
              <div className="filter-sections">
                <div className="filter-row">
                  <span className="filter-label">搜索课程</span>
                  <label className="search-box">
                    <Search size={16} />
                    <input
                      value={search}
                      onChange={(event) => {
                        setSearch(event.target.value);
                        setCatalogPage(1);
                      }}
                      placeholder="搜课程、代码、院系、学科或教师"
                    />
                  </label>
                  <label className="search-box teacher-search-box">
                    <Search size={16} />
                    <input
                      value={teacherSearch}
                      onChange={(event) => {
                        setTeacherSearch(event.target.value);
                        setCatalogPage(1);
                      }}
                      placeholder="按教师查找"
                      aria-label="按教师查找课程"
                    />
                  </label>
                  <label className="switch-label">
                    <input
                      type="checkbox"
                      checked={onlyNonClosed}
                      onChange={(event) => {
                        setOnlyNonClosed(event.target.checked);
                        setCatalogPage(1);
                      }}
                    />
                    <span className="switch" />
                    只看非闭卷
                  </label>
                </div>
                <div className="filter-row schedule-filter-row">
                  <span className="filter-label">教学时段</span>
                  <label className="catalog-filter-field">
                    <span>星期</span>
                    <select
                      value={catalogDay}
                      onChange={(event) => {
                        setCatalogDay(event.target.value);
                        setCatalogPage(1);
                      }}
                    >
                      <option value="">不限星期</option>
                      {DAYS.map((day) => (
                        <option key={day} value={day}>
                          {day}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="catalog-filter-field">
                    <span>教学周</span>
                    <select
                      value={catalogWeek}
                      onChange={(event) => {
                        setCatalogWeek(event.target.value);
                        setCatalogPage(1);
                      }}
                    >
                      <option value="">不限教学周</option>
                      {teachingWeeks.map((item) => (
                        <option key={item} value={item}>
                          第 {item} 周
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="catalog-filter-field">
                    <span>节次</span>
                    <select
                      value={catalogPeriod}
                      onChange={(event) => {
                        setCatalogPeriod(event.target.value);
                        setCatalogPage(1);
                      }}
                    >
                      <option value="">不限节次</option>
                      {PERIODS.map(([period, time]) => (
                        <option key={period} value={period}>
                          第 {period} 节（{time}）
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="switch-label availability-switch">
                    <input
                      type="checkbox"
                      checked={onlyAvailable}
                      onChange={(event) => {
                        setOnlyAvailable(event.target.checked);
                        setCatalogPage(1);
                      }}
                    />
                    <span className="switch" />
                    只看未选且无冲突
                  </label>
                </div>
                <div className="filter-row">
                  <span className="filter-label">开课范围</span>
                  <select
                    aria-label="开课院系"
                    value={academy}
                    onChange={(e) => {
                      setAcademy(e.target.value);
                      setCatalogPage(1);
                    }}
                  >
                    <option value="">全部院系</option>
                    {academies.map((a) => (
                      <option key={a}>{a}</option>
                    ))}
                  </select>
                  <select
                    aria-label="培养层次"
                    value={level}
                    onChange={(e) => {
                      setLevel(e.target.value);
                      setCatalogPage(1);
                    }}
                  >
                    <option value="">全部培养层次</option>
                    {levels.map((l) => (
                      <option key={l}>{l}</option>
                    ))}
                  </select>
                  {selectedDiscipline ? (
                    <label className="switch-label">
                      <input
                        type="checkbox"
                        checked={onlyMatched}
                        onChange={(e) => {
                          setOnlyMatched(e.target.checked);
                          setCatalogPage(1);
                        }}
                      />
                      <span className="switch" />
                      只看{selectedDiscipline}
                    </label>
                  ) : (
                    <button
                      className="text-button"
                      onClick={() => jump('settings')}
                    >
                      设置一级学科 →
                    </button>
                  )}
                </div>
                <div className="filter-row type-row">
                  <span className="filter-label">
                    <Filter size={15} />
                    课程类型
                  </span>
                  <div className="type-buttons">
                    {personal.length > 0 && (
                      <button
                        aria-pressed={onlyPersonal}
                        className={
                          onlyPersonal
                            ? 'active personal-filter'
                            : 'personal-filter'
                        }
                        onClick={() => {
                          clearFilters();
                          setOnlyPersonal(!onlyPersonal);
                        }}
                      >
                        自定义 ({personal.length})
                      </button>
                    )}
                    {COURSE_TYPES.map((type) => (
                      <button
                        key={type}
                        className={
                          activeType === type &&
                          !(onlyPersonal && type === '全部')
                            ? 'active'
                            : ''
                        }
                        onClick={() => {
                          if (type === '全部') setOnlyPersonal(false);
                          setActiveType(type);
                          setCatalogPage(1);
                        }}
                      >
                        {type}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="filter-row campus-row">
                  <span className="filter-label">开设校区</span>
                  <div className="campus-buttons">
                    {CAMPUSES.map((campus) => (
                      <button
                        key={campus}
                        className={campusFilter === campus ? 'active' : ''}
                        onClick={() => {
                          setCampusFilter(campus);
                          setCatalogPage(1);
                        }}
                      >
                        {campus}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              {approximate && (
                <p className="guide">
                  当前筛选下没有精确匹配，以下为相近课名，请按课程编码核对。
                </p>
              )}
              <div className="result-line">
                <span aria-live="polite">
                  找到 <b>{filteredCatalog.length}</b> 个教学班
                </span>
                <span>
                  第 {effectiveCatalogPage} / {catalogPageCount} 页
                </span>
              </div>
              <div className="course-table-wrap" id="results">
                <table className="course-table">
                  <thead>
                    <tr>
                      <th>操作</th>
                      <th>课程</th>
                      <th>属性 / 学科</th>
                      <th>学分</th>
                      <th>教学周与节次</th>
                      <th>考核</th>
                      <th>教师</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleCatalog.map((course) => {
                      const isSelected = selectedCodes.has(course.id);
                      const hit = findConflicts(course)[0];
                      const sameCode =
                        !isSelected && plan.some((c) => c.code === course.code);
                      const isClosed = course.exam.includes('闭卷');
                      return (
                        <tr
                          key={course.id}
                          className={
                            isSelected
                              ? 'selected-row'
                              : isClosed
                                ? 'closed-row'
                                : ''
                          }
                        >
                          <td>
                            <button
                              className={
                                isSelected
                                  ? 'added-button selected-toggle'
                                  : 'add-button'
                              }
                              onClick={() =>
                                isSelected
                                  ? removeCourse(course.id)
                                  : addCourse(course)
                              }
                            >
                              {isSelected ? (
                                <>
                                  <Check size={14} />
                                  取消选课
                                </>
                              ) : sameCode ? (
                                '换班'
                              ) : (
                                '+ 加入'
                              )}
                            </button>
                          </td>
                          <td>
                            <b>{course.name}</b>
                            <small>
                              {course.code}{' '}
                              {courseCampus(course) &&
                                '· ' + courseCampus(course)}
                            </small>
                            <small>{course.academy}</small>
                            {personalIDs.has(course.id) && (
                              <div className="personal-actions">
                                <span>自定义</span>
                                <button
                                  className="text-button"
                                  onClick={() => setEditor(course)}
                                >
                                  编辑
                                </button>
                                <button
                                  className="text-button"
                                  onClick={() => deletePersonal(course)}
                                >
                                  删除
                                </button>
                              </div>
                            )}
                            {hit && (
                              <button
                                className="collision"
                                onClick={() => {
                                  setWeek(hit.week);
                                  jump('week');
                                }}
                              >
                                与「{hit.other.name}」冲突 · 第{hit.week}周{' '}
                                {hit.day} 第{hit.period}节
                              </button>
                            )}
                          </td>
                          <td>
                            <span className="type-pill">
                              {courseTypeForDiscipline(
                                course,
                                selectedDiscipline,
                              )}
                            </span>
                            <small>
                              {courseLevelForDiscipline(
                                course,
                                selectedDiscipline,
                              )}{' '}
                              ·{' '}
                              {disciplineValues(course).join(' / ') || '公共课'}
                            </small>
                            {publicSubjects(course).length > 0 && (
                              <small className="shared-label">公共学位课</small>
                            )}
                            {sharedMatch(course, selectedDiscipline) && (
                              <small className="shared-label">
                                共享一级学科 · {selectedDiscipline}
                              </small>
                            )}
                          </td>
                          <td className="credit-cell">
                            {course.credit.toFixed(1)}
                          </td>
                          <td>
                            {course.sessions.length
                              ? course.sessions.map((session) => (
                                  <div key={JSON.stringify(session)}>
                                    {session.day} {session.periods} 节 ·{' '}
                                    {session.weeks}
                                    <small>{session.room}</small>
                                  </div>
                                ))
                              : '线上 / 无固定时段'}
                          </td>
                          <td>
                            <span
                              className={
                                isClosed ? 'exam-pill closed' : 'exam-pill'
                              }
                            >
                              {shortExam(course.exam)}
                            </span>
                          </td>
                          <td>{course.teacher || '待定'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {filteredCatalog.length === 0 && (
                  <div className="empty-state">
                    没有符合条件的课程。
                    <button className="text-button" onClick={clearFilters}>
                      清空筛选条件
                    </button>
                  </div>
                )}
              </div>
              <div className="pagination" aria-label="课程目录分页">
                <button
                  onClick={() => turnPage(effectiveCatalogPage - 1)}
                  disabled={effectiveCatalogPage === 1}
                >
                  <ChevronLeft size={14} />
                  上一页
                </button>
                {Array.from(
                  { length: catalogPageCount },
                  (_, index) => index + 1,
                ).map((item) => (
                  <button
                    key={item}
                    className={item === effectiveCatalogPage ? 'active' : ''}
                    onClick={() => turnPage(item)}
                  >
                    {item}
                  </button>
                ))}
                <button
                  onClick={() => turnPage(effectiveCatalogPage + 1)}
                  disabled={effectiveCatalogPage === catalogPageCount}
                >
                  下一页
                  <ChevronRight size={14} />
                </button>
              </div>
            </section>
          )}
        </div>
      )}
      <footer className="wrap">
        <Info size={14} />
        仅用于模拟选课，方案保存在当前浏览器。正式选课请到学校系统提交。
      </footer>
      {busy && <output className="toast">正在读取课表或备份…</output>}
      {message && (
        <output className="toast">
          {message}
          <button aria-label="关闭提示" onClick={() => setMessage('')}>
            <X size={15} />
          </button>
        </output>
      )}
    </main>
  );
}

function Metric({
  label,
  value,
  target,
  tone,
  good,
}: {
  label: string;
  value: string;
  target: string;
  tone: string;
  good: boolean | null;
}) {
  return (
    <div className={`metric ${tone}`}>
      <p>{label}</p>
      <strong>
        {value} <small>{target}</small>
      </strong>
      <span className={good ? 'metric-check good' : 'metric-check'}>
        {good === null ? '仅统计' : good ? '已满足' : '待补齐'}
      </span>
    </div>
  );
}

function Requirement({
  label,
  current,
  done,
  note,
}: {
  label: string;
  current: string;
  done: boolean;
  note: string;
}) {
  return (
    <div className="requirement">
      <b>
        <span className={done ? 'check-circle done' : 'check-circle'}>
          {done ? <Check size={12} /> : '·'}
        </span>
        {label}
      </b>
      <span>
        {current}。{note}。
      </span>
    </div>
  );
}

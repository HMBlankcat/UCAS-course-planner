import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { Download, FileSpreadsheet, Plus, X } from 'lucide-react';
import { terms, type Course, type Term } from '../lib/planner';
import {
  checkDuplicates,
  courseTypes,
  days,
  levels,
  parsePersonalRows,
  personalCourse,
  tableRows,
  template,
} from '../lib/personal-courses';

export type CourseEditor = 'manual' | 'batch' | Course;
export function PersonalCourses({
  mode,
  term,
  existing,
  disciplines,
  selected,
  onSave,
  close,
}: {
  mode: CourseEditor;
  term: Term;
  existing: Course[];
  disciplines: string[];
  selected: boolean;
  onSave: (items: Course[], enroll: boolean) => void;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const current = typeof mode === 'object' ? mode : undefined;
  const batch = mode === 'batch';
  const [enroll, setEnroll] = useState(current ? selected : !batch);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<ReturnType<typeof checkDuplicates>>();
  const [paste, setPaste] = useState('');
  const [source, setSource] = useState('');
  const [slots, setSlots] = useState(
    () => current?.sessions.map((s, i) => ({ ...s, key: i })) ?? [],
  );
  const seq = useRef(slots.length);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  function showError(e: unknown) {
    setError(e instanceof Error ? e.message : '未能读取课程，请检查格式。');
  }
  function previewRows(rows: unknown[][], label: string) {
    const result = checkDuplicates(parsePersonalRows(rows, term), existing);
    setPreview(result);
    setSource(label);
    setError('');
  }
  async function read(file: File) {
    setBusy(true);
    setPreview(undefined);
    setError('');
    setPaste('');
    try {
      const t = file.name.match(/(20\d\d)年?\s*(春|秋)/);
      if (t && !terms[term].label.replace(' ', '').startsWith(t[1] + t[2]))
        throw new Error('文件名与当前学期不符，请切换学期后再追加。');
      if (/\.xlsx$/i.test(file.name)) {
        const { readSheet } = await import('read-excel-file/browser');
        previewRows(await readSheet(file, { worker: false }), file.name);
      } else if (/\.(csv|tsv)$/i.test(file.name))
        previewRows(tableRows(await file.text()), file.name);
      else throw new Error('请选择 .xlsx、.csv 或 .tsv 文件。');
    } catch (e) {
      showError(e);
    } finally {
      setBusy(false);
    }
  }
  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    try {
      if (batch) {
        if (!preview) {
          previewRows(tableRows(paste), '粘贴内容');
          return;
        }
        if (preview.fresh.length) onSave(preview.fresh, enroll);
        return;
      }
      const data = new FormData(event.currentTarget);
      const field = (name: string) =>
        (data.get(name) as string | null)?.trim() ?? '';
      const course = personalCourse(
        {
          name: field('name'),
          credit: field('credit'),
          code: field('code'),
          type: field('type'),
          level: field('level'),
          discipline: field('discipline'),
          teacher: field('teacher'),
          exam: field('exam'),
          campus: field('campus'),
          academy: field('academy'),
          sessions: slots.map(({ key }) => ({
            weeks: field('weeks' + key),
            day: field('day' + key),
            periods: field('periods' + key),
            room: field('room' + key),
          })),
        },
        term,
        current?.id,
      );
      if (
        checkDuplicates(
          [course],
          existing.filter((c) => c.id !== current?.id),
        ).duplicates.length
      )
        throw new Error(
          '本学期已有相同编码或同名课程。请从目录选课，其他班级请填写不同的课程编码。',
        );
      onSave([course], enroll);
    } catch (e) {
      showError(e);
    }
  }
  const label = current ? '编辑课程' : batch ? '批量追加课程' : '手动添加课程';
  return (
    <dialog
      className="personal-dialog"
      ref={ref}
      aria-labelledby="personal-title"
      onCancel={close}
    >
      <form onSubmit={submit}>
        <div className="personal-title">
          <div>
            <p>{terms[term].label} · 自定义课程</p>
            <h2 id="personal-title">{label}</h2>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={close}
            aria-label="关闭"
          >
            <X size={18} />
          </button>
        </div>
        <div className="personal-content">
          {batch ? (
            <>
              <p>
                只追加到当前学期，保留原课表和已选方案。表头至少包含「课程名称」和「学分」，多时段课程请重复填写基本信息，每行一个时段。
              </p>
              <div className="personal-files">
                <label className="quiet-button file-label">
                  <FileSpreadsheet size={16} />
                  选择表格
                  <input
                    type="file"
                    aria-label="选择自定义课程表格"
                    accept=".xlsx,.csv,.tsv"
                    disabled={busy}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void read(f);
                      e.target.value = '';
                    }}
                  />
                </label>
                <a
                  download="自定义课程模板.csv"
                  className="text-button"
                  href={
                    'data:text/csv;charset=utf-8,' +
                    encodeURIComponent('\uFEFF' + template)
                  }
                >
                  <Download size={15} />
                  下载 CSV 模板
                </a>
              </div>
              <p>
                支持 Excel 第一张工作表、UTF-8 CSV 和
                TSV。请先替换模板中的示例行。
              </p>
              {busy ? (
                <output>正在读取表格…</output>
              ) : preview ? (
                <div className="personal-preview">
                  <b>
                    {source} · 可追加 {preview.fresh.length} 门
                  </b>
                  {preview.duplicates.length > 0 && (
                    <p>
                      跳过已存在的编码或无编码同名课程{' '}
                      {preview.duplicates.length} 门（
                      {preview.duplicates
                        .slice(0, 4)
                        .map((c) => c.name)
                        .join('、')}
                      {preview.duplicates.length > 4 ? '…' : ''}）
                    </p>
                  )}
                  {preview.fresh.map((c) => (
                    <div key={c.id}>
                      <span>
                        {c.name}
                        <small>
                          {c.type} ·{' '}
                          {c.sessions.length
                            ? c.sessions.length + ' 个时段'
                            : '无固定时段'}
                        </small>
                      </span>
                      <b>{c.credit} 分</b>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => {
                      setPreview(undefined);
                      setError('');
                    }}
                  >
                    返回修改
                  </button>
                </div>
              ) : (
                <label>
                  或直接粘贴含表头的 Excel 区域
                  <textarea
                    rows={5}
                    value={paste}
                    onChange={(e) => {
                      setPaste(e.target.value);
                      setError('');
                    }}
                    placeholder={
                      '课程名称\t学分\t课程属性\n专题研讨\t2\t研讨课'
                    }
                  />
                </label>
              )}
            </>
          ) : (
            <>
              <div className="personal-grid">
                <label className="double">
                  课程名称 *
                  <input
                    name="name"
                    required
                    defaultValue={current?.name}
                    placeholder="请输入课程名称"
                  />
                </label>
                <label>
                  学分 *
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.1"
                    name="credit"
                    defaultValue={current?.credit}
                    placeholder="如 2.5"
                  />
                </label>
                <label>
                  课程属性
                  <select name="type" defaultValue={current?.type || '其他'}>
                    {courseTypes.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <label>
                  一级学科
                  <input
                    name="discipline"
                    list="personal-disciplines"
                    defaultValue={current?.所属一级学科}
                    placeholder="用于核对 2+2"
                  />
                </label>
                <datalist id="personal-disciplines">
                  {disciplines.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </datalist>
                <label>
                  培养层次
                  <select name="level" defaultValue={current?.level}>
                    <option value="">未指定</option>
                    {levels.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label>
                  课程编码
                  <input
                    name="code"
                    defaultValue={current?.code}
                    placeholder="留空自动生成"
                  />
                </label>
                <label>
                  教师
                  <input
                    name="teacher"
                    defaultValue={current?.teacher}
                    placeholder="选填"
                  />
                </label>
                <label>
                  校区
                  <input
                    name="campus"
                    list="personal-campuses"
                    defaultValue={current?.campus}
                    placeholder="选填"
                  />
                </label>
                <datalist id="personal-campuses">
                  {['雁栖湖', '中关村', '玉泉路', '线上'].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </datalist>
                <label>
                  考核方式
                  <input
                    name="exam"
                    defaultValue={current?.exam}
                    placeholder="如 读书报告"
                  />
                </label>
                <label className="double">
                  开课院系
                  <input
                    name="academy"
                    defaultValue={current?.academy}
                    placeholder="选填"
                  />
                </label>
              </div>
              <div className="personal-times">
                <strong>上课时间</strong>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    const key = seq.current++;
                    setSlots([...slots, { key }]);
                    requestAnimationFrame(() => {
                      const field =
                        ref.current?.querySelector<HTMLInputElement>(
                          'input[name="weeks' + key + '"]',
                        );
                      field
                        ?.closest('.personal-slot')
                        ?.scrollIntoView({ block: 'nearest' });
                      field?.focus({ preventScroll: true });
                    });
                  }}
                >
                  <Plus size={15} />
                  添加时段
                </button>
              </div>
              {!slots.length ? (
                <p>
                  没有固定时段也可保存。添加时段后会显示在周课表，并参与冲突检测。
                </p>
              ) : (
                <p>
                  教学周可填 1-8,10,12，节次可填 3-4。多次上课可继续添加时段。
                </p>
              )}
              {slots.map(({ key, ...s }, i) => (
                <div key={key} className="personal-slot">
                  <label>
                    教学周
                    <input
                      name={'weeks' + key}
                      required
                      defaultValue={s.weeks?.replace(/^第|周$/g, '')}
                      placeholder="如 1-8"
                    />
                  </label>
                  <label>
                    星期
                    <select name={'day' + key} defaultValue={s.day}>
                      {days.map((d) => (
                        <option key={d}>{d}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    节次
                    <input
                      name={'periods' + key}
                      required
                      defaultValue={s.periods}
                      placeholder="如 1-2"
                    />
                  </label>
                  <label>
                    教室
                    <input
                      name={'room' + key}
                      defaultValue={s.room}
                      placeholder="选填"
                    />
                  </label>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={'删除时段 ' + (i + 1)}
                    onClick={() => setSlots(slots.filter((s) => s.key !== key))}
                  >
                    <X size={15} />
                  </button>
                </div>
              ))}
            </>
          )}
        </div>
        {error && (
          <p role="alert" className="personal-error">
            {error}
          </p>
        )}
        <div className="personal-footer">
          {(!batch || !!preview?.fresh.length) && (
            <label>
              <input
                type="checkbox"
                checked={enroll}
                onChange={(e) => setEnroll(e.target.checked)}
              />
              {current ? '加入已选方案' : '同时加入已选方案'}
            </label>
          )}
          <button type="button" className="quiet-button" onClick={close}>
            取消
          </button>
          <button
            disabled={
              busy ||
              (batch && (preview ? !preview.fresh.length : !paste.trim()))
            }
            className="quiet-button personal-primary"
            type="submit"
          >
            {batch
              ? preview
                ? '确认追加'
                : '预览课程'
              : current
                ? '保存修改'
                : '保存课程'}
          </button>
        </div>
      </form>
    </dialog>
  );
}

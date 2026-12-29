import { estimateLoad, type planYear } from '../lib/academics';
import { terms } from '../lib/planner';

export function AnnualPlan({
  year,
  target,
  average,
  setTarget,
  setAverage,
  discipline,
  showTermTarget,
  openSettings,
  findCourse,
}: {
  year: ReturnType<typeof planYear>;
  target: string;
  average: number;
  setTarget: (v: string | null) => void;
  setAverage: (v: number) => void;
  discipline: string;
  showTermTarget: boolean;
  openSettings: () => void;
  findCourse: (search: string) => void;
}) {
  const valid = Number(target) > 0 && Number(target) <= 999;
  const {
    gap,
    professionalGap,
    byProfessional,
    byElective,
    bySpecialty,
    count,
  } = estimateLoad(year, valid ? Number(target) : year.defaultTarget, average);
  const { fall2026: fall, spring2027: spring } = year;
  const { rules } = year;
  const extra =
    count -
    year.publicMissing -
    byProfessional -
    byElective -
    bySpecialty -
    year.ethicsGap;
  const hasProfile = year.degreeTarget > 0 && !!discipline;
  const credits = (n: number) => n.toFixed(1);
  const missingTerms = [
    ['秋季', fall],
    ['春季', spring],
  ] as const;
  return (
    <section className="year-panel wrap panel" aria-label="秋春学分规划">
      <div className="year-main">
        <div>
          <h2>秋春学分合计</h2>
          {year.publicTarget > 0 && (
            <small>
              2026 选课须知 ·{' '}
              {rules.regular
                ? '默认目标为两类学位课最低分之和'
                : '课程目标可调整'}
            </small>
          )}
          <p className="score">
            <strong>{credits(year.total)}</strong> /{' '}
            {valid ? Number(target) : '—'} 学分
          </p>
          <div className="progress-track" aria-hidden="true">
            <span
              style={{
                width: valid
                  ? Math.min(100, (fall.total / Number(target)) * 100) + '%'
                  : '0',
              }}
            />
            <span
              style={{
                width: valid
                  ? Math.min(100, (spring.total / Number(target)) * 100) + '%'
                  : '0',
              }}
            />
          </div>
          <div className="term-totals">
            {missingTerms.map(([name, data]) => (
              <span key={name}>
                {name} <b>{credits(data.total)}</b> 分
                {data.english > 0 && `（含英语 ${data.english} 分）`}
              </span>
            ))}
          </div>
        </div>
        <div className="forecast">
          <div className="adjustments">
            <label>
              课程目标
              <input
                type="number"
                min="0.5"
                max="999"
                step="0.5"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                onBlur={() => {
                  if (!valid) setTarget(null);
                }}
              />
            </label>
            {Number(target) !== year.defaultTarget && year.degreeTarget > 0 && (
              <button className="text-button" onClick={() => setTarget(null)}>
                恢复 {year.defaultTarget} 分
              </button>
            )}
            <label>
              预计每门
              <select
                value={average}
                onChange={(e) => setAverage(Number(e.target.value))}
              >
                {[0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4].map((n) => (
                  <option key={n} value={n}>
                    {n} 学分
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div aria-live="polite" className="projection">
            {valid ? (
              <>
                {gap > 0 ? (
                  <>
                    还差 <b>{credits(gap)}</b> 分
                  </>
                ) : (
                  '已达到总分目标'
                )}{' '}
                ·{' '}
                {count > 0 ? (
                  <>
                    预计还需 <b>{count}</b> 门
                  </>
                ) : year.publicTarget === 0 ? (
                  '请设置身份以核对分类要求'
                ) : showTermTarget ? (
                  '分类要求已满足，学期下限另核对'
                ) : (
                  '分类要求已满足'
                )}
              </>
            ) : (
              '请输入有效的目标学分'
            )}
          </div>
          <p>
            {year.publicTarget > 0 ? (
              <>
                公共学位课约 {year.publicMissing} 门， 专业学位课约{' '}
                {byProfessional} 门
                {rules.elective > 0 && `，公选约 ${byElective} 门`}
                {rules.specialty > 0 && `，专业选修约 ${bySpecialty} 门`}
                {year.ethicsGap > 0 && '，工程伦理 1 门'}
                {extra > 0 && `，另需约 ${extra} 门补足总分`}
                。先扣除待补必修课的固定学分，其余按每门 {average} 分估算。
              </>
            ) : (
              <>按每门 {average} 分估算。设置身份后可核对各类学分缺口。</>
            )}
          </p>
        </div>
      </div>
      {year.publicTarget > 0 && (
        <div className="degree-summary">
          <div>
            <span>秋春学位课合计</span>
            <strong>
              {credits(year.degreeCredits)}{' '}
              <small>/ {year.degreeTarget} 分</small>
            </strong>
          </div>
          <div>
            <span>公共学位课</span>
            <strong>
              {credits(year.publicCredits)}{' '}
              <small>/ {year.publicTarget} 分</small>
            </strong>
            <em>
              {year.publicGap > 0
                ? `还差 ${credits(year.publicGap)} 分`
                : '已满足'}
            </em>
          </div>
          <div>
            <span>专业学位课</span>
            <strong>
              {credits(year.professionalCredits)}{' '}
              <small>/ {year.professionalTarget} 分</small>
            </strong>
            <em>
              {professionalGap > 0
                ? `还差 ${credits(professionalGap)} 分`
                : '学分已满足'}
            </em>
          </div>
        </div>
      )}
      <div className="year-detail">
        {hasProfile ? (
          <span>
            {discipline && `${discipline} · `}
            {year.structureText} ·{' '}
            {year.structureDone
              ? rules.two
                ? '2+2 已满足'
                : '结构已满足'
              : [
                  year.doctoralGap && '还需 1 门本学科硕博通用或博士课',
                  year.coreGap && `还需 ${year.coreGap} 门核心课`,
                  year.groupGap && `还需 ${year.groupGap} 门专业课`,
                ]
                  .filter(Boolean)
                  .join('，')}
          </span>
        ) : (
          <button onClick={openSettings}>
            设置身份和一级学科，核对学位课结构 →
          </button>
        )}
        {rules.engineering && (
          <span>
            工程伦理（慕课） {year.ethicsCredits}/1 分 · 公共必修非学位课
            {year.ethicsGap > 0 &&
              '，可在「添加课程」录入 1 分的工程伦理（慕课）'}
            {rules.specialty > 0 &&
              ` · 专业选修 ${year.specialtyCredits}/${rules.specialty} 分`}
            {year.specialtyGap > 0 &&
              `（专业选修还差 ${year.specialtyGap} 分）`}
          </span>
        )}
        {showTermTarget && (
          <span>
            集中教学学期参考下限（不含两类讲座） ·{' '}
            {missingTerms
              .map(
                ([name, data]) =>
                  `${name}${data.termCredits < 10 ? '距 10 分差 ' + credits(10 - data.termCredits) + ' 分' : '已达 10 分'}`,
              )
              .join(' / ')}
          </span>
        )}
        {(year.doctoral || year.masters) && (
          <span>
            英语认定已包含在合计内 ·{' '}
            {[
              year.doctoral && `博士免修 2 分（${terms[year.doctoral].label}）`,
              year.masters &&
                `硕士${year.mastersMode === '免修' ? '免修' : ' MOOC'} 3 分（${terms[year.masters].label}）`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        )}
        <small>
          公共和专业学位课分别核对，不能互相抵扣。通论、分论及英语 B 两类班各按
          1 门估算，免修、慕课或合班课会改变结果。未含夏季和其他已修学分。
        </small>
      </div>
      {year.publicRows.length > 0 && (
        <details className="public-details" open>
          <summary>
            公共学位课清单{' '}
            <span>
              {year.publicGap > 0
                ? `还差 ${credits(year.publicGap)} 分`
                : '全部满足'}
            </span>
          </summary>
          <div className="public-list">
            {year.publicRows.map((row) => {
              const done = row.earned >= row.target;
              const english = row.key === 'masters' || row.key === 'doctoral';
              return (
                <div
                  className={done ? 'public-item complete' : 'public-item'}
                  key={row.key}
                >
                  <span className="public-check" aria-hidden="true">
                    {done ? '✓' : '·'}
                  </span>
                  <div>
                    <b>{row.name}</b>
                    <small>
                      {row.sources
                        .map(
                          (source) =>
                            `${terms[source.term].label} · ${source.mode} ${source.credit} 分`,
                        )
                        .join(' / ') ||
                        row.pending ||
                        '尚未计入'}
                    </small>
                  </div>
                  <span>
                    {row.earned} / {row.target} 分
                  </span>
                  {done ? (
                    <span className="public-done">已满足</span>
                  ) : row.pending && !english ? (
                    <span>待配齐</span>
                  ) : (
                    <button
                      type="button"
                      className="text-button"
                      aria-label={`${row.name} · ${english ? '英语设置' : '查课'}`}
                      onClick={() =>
                        english ? openSettings() : findCourse(row.search)
                      }
                    >
                      {english ? '英语设置' : '查课 →'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <p>
            通论和分论各 0.5 分，同学年配齐或选完整课程后计 1 分。英语 B
            需同学期配齐读写和听说。 学分已包含在秋春合计中。
          </p>
        </details>
      )}
    </section>
  );
}

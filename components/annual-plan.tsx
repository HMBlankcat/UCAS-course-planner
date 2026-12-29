import { estimateLoad, type planYear } from '../lib/academics';
import { terms } from '../lib/planner';

export function AnnualPlan({
  year,
  target,
  average,
  setTarget,
  setAverage,
  discipline,
  regular,
  showTermTarget,
  openSettings,
}: {
  year: ReturnType<typeof planYear>;
  target: string;
  average: number;
  setTarget: (v: string) => void;
  setAverage: (v: number) => void;
  discipline: string;
  regular: boolean;
  showTermTarget: boolean;
  openSettings: () => void;
}) {
  const valid = Number(target) > 0 && Number(target) <= 999;
  const { gap, degreeGap, byTotal, count } = estimateLoad(
    year,
    valid ? Number(target) : 38,
    average,
  );
  const { fall2026: fall, spring2027: spring } = year;
  const missingCore = Math.max(0, 2 - year.coreCount);
  const missingProfessional = Math.max(0, 2 - year.professionalCount);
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
              目标学分
              <input
                type="number"
                min="0.5"
                max="999"
                step="0.5"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                onBlur={() => {
                  if (!valid) setTarget('38');
                }}
              />
            </label>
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
                  '总学分已达标'
                )}{' '}
                ·{' '}
                {count > 0 ? (
                  <>
                    预计还需 <b>{count}</b> 门
                  </>
                ) : (
                  '已达到当前核算目标'
                )}
              </>
            ) : (
              '请输入有效的目标学分'
            )}
          </div>
          <p>
            总分缺口按每门 {average} 分向上取整{valid ? `为 ${byTotal} 门` : ''}
            ，再与学位课学分、结构缺口取最大值。同一门课可同时补足多项要求。
          </p>
        </div>
      </div>
      <div className="year-detail">
        {hasProfile ? (
          <span>
            {discipline} ·{' '}
            {degreeGap
              ? `学位课还差 ${credits(degreeGap)} 分`
              : '学位课学分已达标'}{' '}
            ·{' '}
            {regular
              ? year.structureGap
                ? '还需 1 门本学科硕博通用或博士层次的核心课或专业课'
                : '普博结构已满足'
              : year.structureGap
                ? `还需 ${missingCore} 门核心课、${missingProfessional} 门专业课`
                : '2+2 已满足'}
          </span>
        ) : (
          <button onClick={openSettings}>
            设置身份和一级学科，核对学位课结构 →
          </button>
        )}
        {showTermTarget && (
          <span>
            分学期另核对 ·{' '}
            {missingTerms
              .map(
                ([name, data]) =>
                  `${name}${data.total < 10 ? '距 10 分差 ' + credits(10 - data.total) + ' 分' : '已达 10 分'}${data.elective < 2 ? '，公选还差 ' + credits(2 - data.elective) + ' 分' : '，公选已达 2 分'}`,
              )
              .join(' / ')}
          </span>
        )}
        {(year.doctoral || year.masters) && (
          <span>
            英语认定已包含在合计内 ·{' '}
            {[
              year.doctoral && `博士免修 2 分（${terms[year.doctoral].label}）`,
              year.masters && `硕士 MOOC 3 分（${terms[year.masters].label}）`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        )}
        <small>
          按已选课程估算，未含夏季和其他已修学分。门数假设新课可满足相应学位课要求，公共必修、分学期要求及冲突需另核对。
        </small>
      </div>
    </section>
  );
}

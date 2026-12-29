import { writeFile } from 'node:fs/promises';
import read from 'read-excel-file/node';

const [file] = process.argv.slice(2);
if (!file) throw new Error('请提供核心课和专业课列表的 .xlsx 路径');
const sheets = await read(file);
const result = {};
const split = (value) =>
  String(value ?? '')
    .split(/[;；\r\n]+/)
    .map((s) => s.trim().replaceAll('—', '-'))
    .filter(Boolean);
for (const [term, semester] of [
  ['fall2026', '秋季'],
  ['spring2027', '春季'],
]) {
  const sheet = sheets.find((tab) => tab.sheet.includes(semester));
  if (
    !sheet ||
    sheet.data[0][13] !== '共享学科所属一级学科/专业学位' ||
    sheet.data[0][15] !== '培养层次'
  )
    throw new Error(`请检查${semester}表头`);
  const rules = {};
  for (const row of sheet.data.slice(1)) {
    if (!row[2]) continue;
    const code = String(row[2]).trim();
    if (row[5] !== semester || rules[code])
      throw new Error(`学期或课程编码不一致 ${code}`);
    // Columns N, O, P are positionally related, including repeated types and levels.
    const [disciplines, types, levels] = row.slice(13, 16).map(split);
    if (
      disciplines.length !== types.length ||
      disciplines.length !== levels.length
    )
      throw new Error(`共享信息未对齐 ${code}`);
    const shared = disciplines.map((discipline, i) => ({
      discipline,
      type: types[i],
      level: levels[i],
    }));
    const primary = split(row[9])[0] || '';
    rules[code] = { primary, ...(shared.length ? { shared } : {}) };
  }
  result[term] = rules;
  const entries = Object.values(rules);
  console.log(
    semester,
    entries.length,
    '门，含共享课程',
    entries.filter((r) => r.shared).length,
    '门',
  );
}
await writeFile(
  'lib/degree-rules.json',
  JSON.stringify(result, null, 2) + '\n',
);

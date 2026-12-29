import { readSheet } from 'read-excel-file/node';
import { writeFile } from 'node:fs/promises';
import { parseCatalog } from '../lib/import-catalog.ts';

const [source, target] = process.argv.slice(2);
if (!source || !target?.endsWith('.json'))
  throw new Error('用法：npm run import -- 课表.xlsx 输出文件.json');
const courses = parseCatalog(await readSheet(source));
await writeFile(target, JSON.stringify(courses, null, 2) + '\n');
console.log(
  `${courses.length} 个教学班，${courses.reduce((n, c) => n + c.sessions.length, 0)} 条上课安排`,
);

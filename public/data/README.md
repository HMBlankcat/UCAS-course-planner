# 课程数据

`courses.json` 对应 2026 秋季，`spring-2027.json` 对应 2027 春季。可在页面导入第一个工作表含序号、课程编码、课程名称、课程属性、课时/学分、开课周、星期节次和教室等列的 Excel 文件。保留同编码不同班的独立 `id`，旧库缺省时以 `code` 为标识。`property`、`hoursCredits`、`teachers`、`leadProfessor`、`examMode` 和 `sessions[].dayPeriods` 会转换成下面的界面字段。

网站首次打开不会加载任何默认选课方案；用户加入的课程只保存到浏览器本机。

课程对象至少包含：

```json
{
  "code": "课程代码",
  "name": "课程名称",
  "type": "课程类型",
  "credit": 2,
  "teacher": "教师",
  "exam": "考核方式",
  "place": "地点",
  "campus": "雁栖湖",
  "sessions": []
}
```

## 学科匹配顺序

1. 从 [学科对照表](../../lib/degree-rules.json) 选取当前学期的数据，先用完整课程编码查找，再去掉 `-` 后的班号重试。对照表由 `npm run rules` 从 2026–2027 学年研究生核心课和专业课列表（0828 版）生成。秋季 1,025 条，春季 876 条。
2. 主学科优先取对照表中的 `primary`。缺失时依次尝试课程的 `所属一级学科`、编码第 7–10 位（如 `1404` 对应遥感科学与技术）和 `discipline`。
3. 对其他学科，按 `shared` 中的学科、课程属性和培养层次匹配。原表 N、O、P 三列按位置一一对应，相同的属性或层次也要保留。缺少共享规则时可从课程的 `sharedDiscipline`、`sharedDisciplines`、`eligibleDiscipline`、`degreeDiscipline` 或中文共享学科字段读取，并按顺序匹配 `sharedProperty` 和 `sharedLevel`。多值可用换行、顿号、逗号、分号、竖线、斜杠或 `<br>` 分隔。

导入排课 Excel 只更新选中学期的课程库，学科对照表需单独更新。校区筛选优先读取去掉班次后课程代码的第 18 位，`H` 为雁栖湖、`Y` 为玉泉路、`Z` 为中关村，无对应字母时回退到 `campus` 字段。

公开发布或更新数据前，请核对课程信息的准确性和再分发权限。

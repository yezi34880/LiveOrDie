# 生死 · 时间流逝 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 一个双击即可打开的静态页面：输入出生日期后，用占据页面 60% 以上的巨大数字实时显示已经过去的天 / 时 / 分 / 秒 / 毫秒；切到「往后」显示到死亡时间（默认 90 岁）还剩的天 / 时 / 分 / 秒。

**Architecture:** 纯静态、零依赖。`life.js` 是不碰界面的纯函数日期 / 时间模块（浏览器里挂到 `window.Life`，Node 下走 `module.exports`，供单元测试）；`script.js` 负责读取保存的日期、驱动界面和 `requestAnimationFrame` 循环；`index.html` + `style.css` 负责结构与外观。测试只用 Node 内置的 `node:test`。

**Tech Stack:** HTML5、CSS3、原生 JavaScript（经典 `<script>` 标签，无打包）、Node.js 内置测试运行器（仅开发时用，Node v24.12.0）。

**Spec:** `docs/superpowers/specs/2026-11-28-life-timer-design.md`

## Global Constraints

- 运行方式：双击 `index.html` 即可打开（`file://` 协议），离线可用，不依赖服务器、框架、第三方包和网络字体。
- 文案固定为：「至今」「往后」「设置」「你已经来到这个世界」「距离 <日期>（<年龄> 岁）还剩」「≈ 」；单位：天 时 分 秒 毫秒。浏览器标签标题：「生死 · 时间流逝」。
- 校验提示固定为：`请选择出生日期` / `出生日期不能晚于今天` / `请选择死亡时间` / `死亡时间需要晚于出生日期`。
- 配色：背景 `#0b0b0f`；「至今」数字 `#ffffff`；「往后」数字 `#ff2d3f`；标签文字 `#8a8a93`；标题 `#a0a0a8`（往后 `#c9707a`）；分隔符 `#4a4a52`（往后 `#5c1a22`）；标签胶囊底 `#17171c`；进度条轨道 `#26262c`；弹窗底 `#141418`。
- 数字字体：`Bahnschrift, "DIN Alternate", "Roboto Condensed", "Segoe UI", sans-serif`，字重 700，`font-variant-numeric: tabular-nums`。
- 版式：标签切换在顶部 3.5%；标题在 13%；数字区从 19% 起、高 60%、水平居中；天数字号 `min(32%, 24%)`（高、宽取小）；第二行 `min(17%, 10.5%)`（「往后」为 `min(19%, 12%)`）；「≈」行在 85%；进度条在 93%、左边 22%、宽 56%。
- 时间全部用浏览器本地时间；每帧用真实当前时间（`new Date()`）计算，不做累加。
- 日期只到「日」，按当天本地 00:00 起算；「天」= 24 小时周期（按毫秒算），不做夏令时校正。
- 「至今」每帧刷新、递增、含毫秒、进度条 = 已过比例；「往后」每秒刷新、递减、不含毫秒、减到 0 停住、进度条 = 剩余比例。
- 日期保存在 `localStorage`，键名 `shengsi:v1`，不上传；首次打开自动弹出设置。
- 不做：登录、多人、云同步、统计图表、多语言、音效和动画特效。
- `E:\Life\Code\生死\code` 不是 git 仓库，本计划没有提交步骤。
- 代码注释和文档用中文。

## Review Focus

1. 本地存储里的数据损坏（不是 JSON、缺字段、不存在的日期如 `2026-02-30`）→ 当作没有保存过：打开时弹设置，页面不报错。→ Task 3 `loadState 对损坏数据返回 null`
2. 出生日期在今天之后，或死亡时间已经过去（改过系统时间、手工改过存储）→ 计数停在全 0，进度条为 0，不出现负数。→ Task 2 `elapsedParts 出生前为全 0`、`remainingParts 已过死亡时间为全 0`、`progress 比例并夹在 0~1`
3. 2 月 29 日出生，加 90 年不是闰年 → 默认死亡时间落到 2100-03-01，而不是无效日期。→ Task 1 `addYears 2 月 29 日生日落到 3 月 1 日`
4. 浏览器禁用了本地存储（隐私模式）→ 页面照常运行，保存不崩溃，下次打开重新弹设置。→ Task 3 `loadState 存储不可用时返回 null`、`saveState 写入并返回 true；失败返回 false`
5. 页面开着跨过午夜、电脑休眠、系统时间被改 → 数字始终跟随真实时钟，不漂移。→ Task 2 `时钟回拨或跳变时数值跟随真实时间`
6. 出生日期就是今天 → 允许保存，「至今」从 0 开始正常跳动。→ Task 3 `validate 通过`

---

### Task 1: 日期基础函数（life.js 第一部分）

**Files:**
- Create: `life.js`
- Test: `tests/life.test.js`

**Interfaces:**
- Produces（全部返回新对象，不修改入参）：
  - `parseDate(str: string): Date` —— `'YYYY-MM-DD'` → 本地当天 00:00:00.000；非法输入返回 `new Date(NaN)`
  - `addYears(date: Date, n: number): Date`
  - `formatYmd(date: Date): string` —— `'2083-05-20'`
  - `formatCn(date: Date): string` —— `'2083 年 5 月 20 日'`
  - `ageAt(birth: Date, date: Date): number` —— 周岁
  - `calendarSpan(from: Date, to: Date): {years: number, months: number, days: number}`

- [ ] **Step 1: 写失败的测试 `tests/life.test.js`**

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../life.js');

// 用本地时间构造日期，测试在任何时区结果都一样
const d = (y, mo, da, h = 0, mi = 0, s = 0, ms = 0) => new Date(y, mo - 1, da, h, mi, s, ms);

test('parseDate 解析为本地零点', () => {
  assert.equal(L.parseDate('1993-05-20').getTime(), d(1993, 5, 20).getTime());
});

test('parseDate 非法输入返回 Invalid Date', () => {
  for (const s of ['', '1993-5-20', '1993/05/20', '2026-02-30', 'abc', null, undefined]) {
    assert.ok(isNaN(L.parseDate(s)), String(s));
  }
});

test('addYears 加年', () => {
  assert.equal(L.formatYmd(L.addYears(d(1993, 5, 20), 90)), '2083-05-20');
  assert.equal(L.formatYmd(L.addYears(d(1993, 5, 20), 60)), '2053-05-20');
});

test('addYears 2 月 29 日生日落到 3 月 1 日', () => {
  assert.equal(L.formatYmd(L.addYears(d(2000, 2, 29), 10)), '2010-03-01');
});

test('addYears 不修改入参', () => {
  const b = d(1993, 5, 20);
  L.addYears(b, 1);
  assert.equal(L.formatYmd(b), '1993-05-20');
});

test('formatYmd 和 formatCn', () => {
  assert.equal(L.formatYmd(d(2083, 5, 20)), '2083-05-20');
  assert.equal(L.formatYmd(d(2000, 2, 3)), '2000-02-03');
  assert.equal(L.formatCn(d(2083, 5, 20)), '2083 年 5 月 20 日');
});

test('ageAt 周岁', () => {
  assert.equal(L.ageAt(d(1993, 5, 20), d(2083, 5, 20)), 90);
  assert.equal(L.ageAt(d(1993, 5, 20), d(2083, 5, 19)), 89);
  assert.equal(L.ageAt(d(1993, 5, 20), d(1993, 5, 20)), 0);
});

test('calendarSpan 日历年月日差', () => {
  assert.deepEqual(L.calendarSpan(d(1993, 5, 20), d(2026, 11, 28)), { years: 33, months: 6, days: 8 });
  assert.deepEqual(L.calendarSpan(d(1993, 5, 20), d(2083, 5, 20)), { years: 90, months: 0, days: 0 });
  assert.deepEqual(L.calendarSpan(d(2026, 11, 28), d(2083, 5, 20)), { years: 56, months: 5, days: 22 });
  assert.deepEqual(L.calendarSpan(d(2000, 1, 31), d(2000, 3, 1)), { years: 0, months: 1, days: 1 });
  assert.deepEqual(L.calendarSpan(d(2026, 1, 1), d(2025, 1, 1)), { years: 0, months: 0, days: 0 });
});
```

- [ ] **Step 2: 运行测试，确认失败**

Run: `node --test`
Expected: FAIL，`Cannot find module '.../life.js'`

- [ ] **Step 3: 在 `life.js` 实现这六个函数**

模块外壳（之后的任务只在标注处追加函数和导出项）：

```js
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Life = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  /* 纯函数写在这里 */
  return { parseDate, addYears, formatYmd, formatCn, ageAt, calendarSpan };
});
```

`parseDate`：用正则 `^(\d{4})-(\d{2})-(\d{2})$` 校验；取 `new Date(0)` 作基准，`setFullYear(y, m - 1, d)` 后 `setHours(0, 0, 0, 0)`；若 `getFullYear / getMonth / getDate` 与输入不一致（如 `2026-02-30`）返回 `new Date(NaN)`。

`addYears`：复制日期后 `setFullYear(getFullYear() + n)`。

`calendarSpan`：先算整月，多退一个月，再算零头天数。

```js
function calendarSpan(from, to) {
  if (to < from) return { years: 0, months: 0, days: 0 };
  let months = (to.getFullYear() - from.getFullYear()) * 12 + to.getMonth() - from.getMonth();
  let anchor = addMonthsClamped(from, months);
  if (anchor > to) { months -= 1; anchor = addMonthsClamped(from, months); }
  return { years: Math.floor(months / 12), months: months % 12, days: Math.round((to - anchor) / 86400000) };
}
// addMonthsClamped(date, n)：月份加 n，日取「原日」与「该月最后一天」中较小者
```

- [ ] **Step 4: 运行测试，确认通过**

Run: `node --test`
Expected: PASS，8 个测试全过

---

### Task 2: 计数与格式化（life.js 第二部分）

**Files:**
- Modify: `life.js`
- Test: `tests/life.test.js`（追加）

**Interfaces:**
- Consumes: Task 1 的全部函数
- Produces:
  - `elapsedParts(now: Date, birth: Date): {days: number, hours: number, minutes: number, seconds: number, ms: number}`
  - `remainingParts(now: Date, death: Date): {days: number, hours: number, minutes: number, seconds: number}`
  - `progress(now: Date, birth: Date, death: Date): number` —— 0 ~ 1
  - `formatCount(n: number): string` —— `'12,245'`
  - `pad(n: number, width: number): string` —— `'07'`

- [ ] **Step 1: 追加失败的测试**

```js
const B = d(1993, 5, 20);
// 以出生日为基准，按精确毫秒偏移构造时间点，不受时区和夏令时影响
const at = (days, h = 0, mi = 0, s = 0, ms = 0) =>
  new Date(B.getTime() + ((((days * 24 + h) * 60 + mi) * 60 + s) * 1000 + ms));

test('elapsedParts 拆成天时分秒毫秒', () => {
  assert.deepEqual(L.elapsedParts(at(12245, 7, 42, 19, 483), B),
    { days: 12245, hours: 7, minutes: 42, seconds: 19, ms: 483 });
  assert.deepEqual(L.elapsedParts(at(1), B), { days: 1, hours: 0, minutes: 0, seconds: 0, ms: 0 });
});

test('elapsedParts 出生前为全 0', () => {
  assert.deepEqual(L.elapsedParts(new Date(B.getTime() - 1), B), { days: 0, hours: 0, minutes: 0, seconds: 0, ms: 0 });
});

test('remainingParts 只到秒', () => {
  assert.deepEqual(L.remainingParts(at(0), at(20626, 16, 17, 40)),
    { days: 20626, hours: 16, minutes: 17, seconds: 40 });
  assert.deepEqual(L.remainingParts(at(0, 0, 0, 0, 483), at(0, 0, 0, 0, 900)),
    { days: 0, hours: 0, minutes: 0, seconds: 0 });
});

test('remainingParts 已过死亡时间为全 0', () => {
  assert.deepEqual(L.remainingParts(at(5, 1), at(5)), { days: 0, hours: 0, minutes: 0, seconds: 0 });
});

test('progress 比例并夹在 0~1', () => {
  const death = at(100);
  assert.equal(L.progress(at(25), B, death), 0.25);
  assert.equal(L.progress(at(-10), B, death), 0);
  assert.equal(L.progress(at(150), B, death), 1);
  assert.equal(L.progress(at(10), B, B), 0);
});

test('formatCount 千分位', () => {
  assert.equal(L.formatCount(12245), '12,245');
  assert.equal(L.formatCount(0), '0');
  assert.equal(L.formatCount(1234567), '1,234,567');
});

test('pad 补零', () => {
  assert.equal(L.pad(7, 2), '07');
  assert.equal(L.pad(483, 3), '483');
  assert.equal(L.pad(0, 2), '00');
});

test('时钟回拨或跳变时数值跟随真实时间', () => {
  assert.equal(L.elapsedParts(at(10), B).days, 10);
  assert.equal(L.elapsedParts(at(3), B).days, 3);
});
```

- [ ] **Step 2: 运行测试，确认新测试失败**

Run: `node --test`
Expected: FAIL，`L.elapsedParts is not a function`

- [ ] **Step 3: 在 `life.js` 实现并导出这五个函数**

`elapsedParts` / `remainingParts` 共用一个内部函数：毫秒差先 `Math.max(0, ms)`，`days = Math.floor(ms / 86400000)`，余数依次取时、分、秒、毫秒；`remainingParts` 不带 `ms` 字段。`progress`：`death <= birth` 时返回 0，否则夹在 0 ~ 1。`formatCount` 用正则 `/\B(?=(\d{3})+(?!\d))/g` 插逗号。

- [ ] **Step 4: 运行测试，确认通过**

Run: `node --test`
Expected: PASS，16 个测试全过

---

### Task 3: 默认值、校验与本地存储（life.js 完结）

**Files:**
- Modify: `life.js`
- Test: `tests/life.test.js`（追加）

**Interfaces:**
- Consumes: Task 1 的 `parseDate`、`addYears`
- Produces:
  - 常量 `DEFAULT_AGE = 90`、`AGE_CHOICES = [60, 70, 80, 90, 100]`、`STORAGE_KEY = 'shengsi:v1'`
  - `defaultDeath(birth: Date): Date`
  - `validate(birthStr: string, deathStr: string, today: Date): {ok: true} | {ok: false, message: string}`
  - `loadState(storage): {birth: string, death: string} | null`
  - `saveState(storage, state: {birth: string, death: string}): boolean`

- [ ] **Step 1: 追加失败的测试**

```js
// 顶替 localStorage 的假对象
const fakeStorage = (initial) => ({
  data: { ...initial },
  getItem(k) { return k in this.data ? this.data[k] : null; },
  setItem(k, v) { this.data[k] = String(v); },
});
const S = { birth: '1993-05-20', death: '2083-05-20' };

test('默认死亡时间 = 出生 + 90 年', () => {
  assert.equal(L.DEFAULT_AGE, 90);
  assert.equal(L.formatYmd(L.defaultDeath(d(1993, 5, 20))), '2083-05-20');
});

test('validate 通过', () => {
  assert.deepEqual(L.validate('1993-05-20', '2083-05-20', d(2026, 11, 28)), { ok: true });
  // 出生日期就是今天也允许
  assert.deepEqual(L.validate('2026-11-28', '2116-11-28', d(2026, 11, 28)), { ok: true });
});

test('validate 四种错误提示', () => {
  const today = d(2026, 11, 28);
  assert.equal(L.validate('', '2083-05-20', today).message, '请选择出生日期');
  assert.equal(L.validate('2026-11-29', '2083-05-20', today).message, '出生日期不能晚于今天');
  assert.equal(L.validate('1993-05-20', '', today).message, '请选择死亡时间');
  assert.equal(L.validate('1993-05-20', '1993-05-20', today).message, '死亡时间需要晚于出生日期');
  assert.equal(L.validate('1993-05-20', '1993-05-19', today).message, '死亡时间需要晚于出生日期');
});

test('loadState 读回已保存的日期', () => {
  assert.deepEqual(L.loadState(fakeStorage({ 'shengsi:v1': JSON.stringify(S) })), S);
});

test('loadState 对损坏数据返回 null', () => {
  for (const raw of ['not json', '{}', '{"birth":"1993-05-20"}', '{"birth":"2026-02-30","death":"2083-05-20"}', 'null', '"x"']) {
    assert.equal(L.loadState(fakeStorage({ 'shengsi:v1': raw })), null, raw);
  }
  assert.equal(L.loadState(fakeStorage({})), null);
});

test('loadState 存储不可用时返回 null', () => {
  assert.equal(L.loadState(null), null);
  assert.equal(L.loadState({ getItem() { throw new Error('blocked'); } }), null);
});

test('saveState 写入并返回 true，失败返回 false', () => {
  const s = fakeStorage({});
  assert.equal(L.saveState(s, S), true);
  assert.deepEqual(JSON.parse(s.data['shengsi:v1']), S);
  assert.equal(L.saveState({ setItem() { throw new Error('blocked'); } }, S), false);
  assert.equal(L.saveState(null, S), false);
});
```

- [ ] **Step 2: 运行测试，确认新测试失败**

Run: `node --test`
Expected: FAIL，`L.defaultDeath is not a function`

- [ ] **Step 3: 在 `life.js` 实现并导出**

`validate` 按顺序判断：出生为空或无效 → `请选择出生日期`；出生晚于 `today` → `出生日期不能晚于今天`；死亡为空或无效 → `请选择死亡时间`；死亡不晚于出生 → `死亡时间需要晚于出生日期`。`loadState`：`storage` 为空、`getItem` 抛错、JSON 解析失败、`birth` 或 `death` 缺失或不是有效日期，一律返回 `null`。`saveState`：`setItem` 抛错或 `storage` 为空返回 `false`。

- [ ] **Step 4: 运行测试，确认通过**

Run: `node --test`
Expected: PASS，23 个测试全过

---

### Task 4: 页面结构与样式（index.html + style.css）

**Files:**
- Create: `index.html`
- Create: `style.css`

**Interfaces:**
- Consumes: 无（本任务不加 `<script>`，页面是静态的）
- Produces（Task 5 按这些 id 取元素）:
  - `#stage`（全屏舞台，`.rem` 类表示当前在「往后」）、`#tabNow`、`#tabRem`、`#btnSettings`
  - `#pgNow`、`#pgRem`（两个页面，用 `hidden` 属性隐藏）
  - 「至今」数字：`#nDays` `#nHours` `#nMin` `#nSec` `#nMs`，`#nEq`（≈ 行），`#nFill`（进度条填充）
  - 「往后」数字：`#rDays` `#rHours` `#rMin` `#rSec`，`#rDate`（标题里的日期）、`#rAge`（标题里的岁数）、`#rEq`，`#rFill`
  - 设置弹窗：`#mask`、`#inBirth`、`#inDeath`、`#quick`（内含 `button[data-age="60|70|80|90|100"]`）、`#ageHint`、`#err`、`#btnCancel`、`#btnSave`

- [ ] **Step 1: 写 `index.html`**

以视觉基准 `preview-full.html` 的标记为底，做这些改动：去掉左上角预览工具条和「全屏预览已关闭」的备用内容；标签切换和「设置」按钮从页面里提到舞台层，全页只留一组；标签和「设置」用 `<button type="button">`，标签加 `aria-selected`；标题用 `<h1 class="title">`；日期输入用 `<label for>` 关联文字；数字位初始文字用占位横线（天 `-----`，时分秒 `--`，毫秒 `---`）；`<head>` 含 `<meta charset="utf-8">`、`<meta name="viewport" content="width=device-width, initial-scale=1">`、`<title>生死 · 时间流逝</title>`。弹窗文字照抄视觉基准。

- [ ] **Step 2: 写 `style.css`**

以视觉基准的 `<style>` 为底，做这些改动：

- `.fs` 改名 `.stage`，去掉 `z-index: 9999`，其余保留（`position: fixed; inset: 0; overflow: hidden; background: #0b0b0f; container-type: size`）。
- 加 `html, body { margin: 0; height: 100%; overflow: hidden; background: #0b0b0f; }`，以及 `button { border: 0; background: none; font: inherit; color: inherit; cursor: pointer; }`。
- 每个 `cqh` / `cqw` 声明前面先写同值的 `vh` / `vw` 作降级（不支持容器查询单位的浏览器用后者）。
- 标签胶囊和「设置」现在在舞台层：`.tab.on` 白底黑字，`.stage.rem .tab.on` 红底 `#ff2d3f`。
- 字体 B 写死：数字（`b`、`s`）用 `Bahnschrift, "DIN Alternate", "Roboto Condensed", "Segoe UI", sans-serif`、`font-weight: 700`、`letter-spacing: 0`；正文用 `"Segoe UI", "Microsoft YaHei UI", "PingFang SC", system-ui, sans-serif`。删掉 `[data-font]` 相关规则和 `.pt` 规则。
- `.bar i` 初始 `width: 0`。

- [ ] **Step 3: 在浏览器里打开 `index.html` 并检查**

Run: 用浏览器打开 `E:\Life\Code\生死\code\index.html`
Expected:
- 控制台没有任何报错（此时还没有脚本）。
- 「至今」页：纯黑背景，白色占位横线，天数字号远大于第二行，数字区居中且高度约占整页 60%；顶部有「至今 / 往后」胶囊（「至今」为白底）和右上角「设置」。
- 在控制台执行 `document.getElementById('pgNow').hidden = true; document.getElementById('pgRem').hidden = false; document.getElementById('stage').classList.add('rem')` 后：「往后」页数字和「往后」标签变红，第二行只有 时 : 分 : 秒，标题「距离 ---- 年 -- 月 -- 日（-- 岁）还剩」。
- 把窗口缩到约 390px 宽：数字不换行、不出滚动条。
- 在控制台量 0–9 十个数字的渲染宽度：全部相等说明等宽数字生效；若不相等，把数字改成每位固定宽度（`display: inline-block; width: 1ch; text-align: center` 之类）。

---

### Task 5: 交互逻辑（script.js）

**Files:**
- Create: `script.js`
- Modify: `index.html`（在 `</body>` 前加 `<script src="life.js"></script>` 和 `<script src="script.js"></script>`）

**Interfaces:**
- Consumes: `window.Life` 的全部导出（Task 1–3），Task 4 的元素 id
- Produces: 无（页面行为的终点）

- [ ] **Step 1: 先列出要验证的行为（本任务的「测试」）**

在浏览器里逐条操作，每条都要达到预期：

| # | 操作 | 预期 |
|---|---|---|
| a | 清空本地存储后打开页面 | 设置弹窗自动打开；背后是占位横线；控制台无报错 |
| b | 出生日期选 `1993-05-20` | 死亡时间自动填 `2083-05-20`，「90 岁」高亮，提示「对应 90 岁 · 2083 年 5 月 20 日」 |
| c | 点「60 岁」 | 死亡时间变 `2053-05-20`，「60 岁」高亮，提示变「对应 60 岁 · 2053 年 5 月 20 日」 |
| d | 直接点「保存」（出生为空） | 显示「请选择出生日期」，弹窗不关 |
| e | 出生日期选明天 | 显示「出生日期不能晚于今天」 |
| f | 死亡时间改成和出生同一天 | 显示「死亡时间需要晚于出生日期」 |
| g | 填 `1993-05-20` / `2083-05-20` 后点「保存」 | 弹窗关闭；「至今」显示 `12,2xx` 天，毫秒每帧都在变 |
| h | 点「往后」 | 红色页面，标题「距离 2083 年 5 月 20 日（90 岁）还剩」，数字每秒减 1，没有毫秒 |
| i | 按 Esc 或点「取消」 | 弹窗关闭，已保存的日期不变 |
| j | 刷新页面 | 不再弹设置，两个日期和上一次一样 |
| k | 全程 | 控制台没有报错 |

- [ ] **Step 2: 写 `script.js`**

结构：一个立即执行函数，内部状态 `state`（`{ birth, death }` 或 `null`）、`birth` / `death`（`Date` 或 `null`）、`deathAuto`（死亡时间是否自动生成）、`lastRemKey`（「往后」页上次显示的秒）。

- `safeStorage()`：`try { return window.localStorage } catch (e) { return null }`。
- `init()`：`state = Life.loadState(safeStorage())`；`fillInputs(state || { birth: '', death: '' })`；`apply()`；没有 `state` 时打开弹窗；启动 `tick` 循环。
- `fillInputs(s)`：把两个日期写进输入框，`deathAuto = !s.death`，调用 `syncQuick()`。
- `apply()`：解析两个日期；都有效时把 `formatCn(death)` 和 `ageAt(birth, death)` 写进「往后」标题，否则写 `---- 年 -- 月 -- 日` 和 `--`；清空 `lastRemKey`；调用 `render()`。
- `render()`：每帧用 `new Date()` 计算。「至今」每帧都写；「往后」的四个数字只在秒变化时写；两行的「≈」和两条进度条每帧写。没有有效日期时写占位横线、清空「≈」、进度条 0%。
- `tick()`：`render()` 后 `requestAnimationFrame(tick)`。
- `setTab(rem)`：切换两个标签的 `on` 类和 `aria-selected`，切换两个页面的 `hidden`，切换 `#stage` 的 `rem` 类。
- `openModal()`：用已保存的日期（没有则清空）回填输入框，清掉错误提示，显示弹窗，聚焦出生日期。`closeModal()`：隐藏弹窗。
- `syncQuick()`：某个快捷按钮高亮，当且仅当出生日期有效、死亡时间非空且等于出生日期加该岁数；同时更新 `#ageHint`（两个日期都有效且死亡晚于出生时显示「对应 N 岁 · 日期」，否则留空）。
- 「保存」：`validate(出生, 死亡, new Date())`；不通过把 `message` 写进 `#err` 并留在弹窗；通过则保存到本地、`apply()`、关闭弹窗。错误提示在任何输入变化时清空。
- 快捷按钮：出生日期无效时不动作；否则死亡时间 = 出生日期 + 该岁数，`deathAuto = true`。
- 出生日期变化：`deathAuto` 为真时，死亡时间跟着变成出生日期 + `DEFAULT_AGE`（出生日期无效则清空）。
- 死亡时间被手动修改：`deathAuto = false`。
- 事件：两个标签、`#btnSettings`、`#btnCancel`、`#btnSave`、快捷按钮、两个输入框的 `input`、点在遮罩上（`event.target === mask`）、`Escape` 键。

- [ ] **Step 3: 在 `index.html` 里加载脚本**

在 `</body>` 前加入：

```html
<script src="life.js"></script>
<script src="script.js"></script>
```

- [ ] **Step 4: 按 Step 1 的表格逐条验证**

Run: 用浏览器打开 `E:\Life\Code\生死\code\index.html`
Expected: a–k 全部达到预期。

- [ ] **Step 5: 最终检查**

Run: `node --check life.js`、`node --check script.js`、`node --test`
Expected: 两条 `--check` 无输出；测试 PASS，23 个全过。

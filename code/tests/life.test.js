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

test('calendarSpan 零头天数只算整天：当月纪念日中午仍是 0 天', () => {
  // 2000-01-01 → 2000-02-01 12:00：正好 1 个月，零头 0 天
  assert.deepEqual(L.calendarSpan(d(2000, 1, 1), new Date(2000, 1, 1, 12)), { years: 0, months: 1, days: 0 });
  // 2000-01-01 → 2000-02-02 18:30：1 个月零 1 天（不满的第二天不算）
  assert.deepEqual(L.calendarSpan(d(2000, 1, 1), new Date(2000, 1, 2, 18, 30)), { years: 0, months: 1, days: 1 });
});

test('startOfDay 把时刻归到当天零点：倒计时的「≈」行按日历日期算，下午看也不少一天', () => {
  assert.deepEqual(L.startOfDay(new Date(2026, 10, 29, 14, 30, 5, 9)), d(2026, 11, 29));
  // 从「今天」（2026-11-29）到 2083-05-20，日历上是 56 年 5 个月 21 天
  assert.deepEqual(L.calendarSpan(L.startOfDay(new Date(2026, 10, 29, 14, 30)), d(2083, 5, 20)), { years: 56, months: 5, days: 21 });
  // 不改动传入的时间
  var x = new Date(2026, 10, 29, 14, 30);
  L.startOfDay(x);
  assert.equal(x.getHours(), 14);
});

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

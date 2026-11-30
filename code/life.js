// 纯函数的日期 / 时间模块：不碰界面，浏览器里挂到 window.Life，Node 下走 module.exports（供单元测试）
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Life = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // 数字左边补零到 width 位
  function pad(n, width) {
    var s = String(n);
    while (s.length < width) s = '0' + s;
    return s;
  }

  // 千分位：12245 → '12,245'
  function formatCount(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  // 'YYYY-MM-DD' → 本地当天 00:00:00.000；非法输入返回 Invalid Date
  function parseDate(str) {
    if (typeof str !== 'string') return new Date(NaN);
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
    if (!m) return new Date(NaN);
    var y = Number(m[1]);
    var mo = Number(m[2]);
    var da = Number(m[3]);
    var d = new Date(0);
    d.setHours(0, 0, 0, 0);
    d.setFullYear(y, mo - 1, da);
    // 2026-02-30 这类不存在的日期会被自动进位，这里识别出来
    if (d.getFullYear() !== y || d.getMonth() !== mo - 1 || d.getDate() !== da) return new Date(NaN);
    return d;
  }

  // 返回新日期，不修改入参
  function addYears(date, n) {
    var r = new Date(date.getTime());
    r.setFullYear(r.getFullYear() + n);
    return r;
  }

  function formatYmd(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1, 2) + '-' + pad(date.getDate(), 2);
  }

  function formatCn(date) {
    return date.getFullYear() + ' 年 ' + (date.getMonth() + 1) + ' 月 ' + date.getDate() + ' 日';
  }

  // 周岁
  function ageAt(birth, date) {
    var age = date.getFullYear() - birth.getFullYear();
    if (date.getMonth() < birth.getMonth() ||
        (date.getMonth() === birth.getMonth() && date.getDate() < birth.getDate())) {
      age -= 1;
    }
    return age;
  }

  // 月份加 n，日取「原日」与「该月最后一天」中较小者
  function addMonthsClamped(date, n) {
    var r = new Date(date.getTime());
    var day = r.getDate();
    r.setDate(1);
    r.setMonth(r.getMonth() + n);
    var last = new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate();
    r.setDate(Math.min(day, last));
    return r;
  }

  // 日历年月日差：先算整月，多退一个月，再算零头天数（只算整天，和主数字口径一致）
  function calendarSpan(from, to) {
    if (to < from) return { years: 0, months: 0, days: 0 };
    var months = (to.getFullYear() - from.getFullYear()) * 12 + to.getMonth() - from.getMonth();
    var anchor = addMonthsClamped(from, months);
    if (anchor > to) {
      months -= 1;
      anchor = addMonthsClamped(from, months);
    }
    return {
      years: Math.floor(months / 12),
      months: months % 12,
      days: Math.floor((to - anchor) / 86400000)
    };
  }

  // 当天本地零点（返回新对象，不改动传入的时间）
  function startOfDay(date) {
    var r = new Date(date.getTime());
    r.setHours(0, 0, 0, 0);
    return r;
  }

  // 把毫秒差拆成 天 / 时 / 分 / 秒（/ 毫秒）；负数一律按 0 处理
  function splitParts(ms, withMs) {
    ms = Math.max(0, ms);
    var parts = {
      days: Math.floor(ms / 86400000),
      hours: Math.floor(ms / 3600000) % 24,
      minutes: Math.floor(ms / 60000) % 60,
      seconds: Math.floor(ms / 1000) % 60
    };
    if (withMs) parts.ms = ms % 1000;
    return parts;
  }

  // 出生以来已经过去的时间，含毫秒
  function elapsedParts(now, birth) {
    return splitParts(now - birth, true);
  }

  // 距离死亡时间还剩的时间，只到秒
  function remainingParts(now, death) {
    return splitParts(death - now, false);
  }

  // 已过比例，夹在 0 ~ 1
  function progress(now, birth, death) {
    if (death <= birth) return 0;
    return Math.min(1, Math.max(0, (now - birth) / (death - birth)));
  }

  // 默认活到多少岁；快捷按钮的岁数；本地存储的键名
  var DEFAULT_AGE = 90;
  var AGE_CHOICES = [60, 70, 80, 90, 100];
  var STORAGE_KEY = 'shengsi:v1';

  function defaultDeath(birth) {
    return addYears(birth, DEFAULT_AGE);
  }

  // 按顺序判断：出生 → 今天 → 死亡
  function validate(birthStr, deathStr, today) {
    var birth = parseDate(birthStr);
    if (isNaN(birth)) return { ok: false, message: '请选择出生日期' };
    if (birth > today) return { ok: false, message: '出生日期不能晚于今天' };
    var death = parseDate(deathStr);
    if (isNaN(death)) return { ok: false, message: '请选择死亡时间' };
    if (death <= birth) return { ok: false, message: '死亡时间需要晚于出生日期' };
    return { ok: true };
  }

  // 读出已保存的日期；存储不可用、内容损坏或日期无效，一律返回 null（当作没保存过）
  function loadState(storage) {
    if (!storage) return null;
    var raw;
    try {
      raw = storage.getItem(STORAGE_KEY);
    } catch (e) {
      return null;
    }
    if (!raw) return null;
    var obj;
    try {
      obj = JSON.parse(raw);
    } catch (e) {
      return null;
    }
    if (!obj || typeof obj !== 'object') return null;
    if (typeof obj.birth !== 'string' || typeof obj.death !== 'string') return null;
    if (isNaN(parseDate(obj.birth)) || isNaN(parseDate(obj.death))) return null;
    return { birth: obj.birth, death: obj.death };
  }

  // 保存日期；成功返回 true，存储不可用或写入失败返回 false
  function saveState(storage, state) {
    if (!storage) return false;
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify({ birth: state.birth, death: state.death }));
      return true;
    } catch (e) {
      return false;
    }
  }

  return {
    parseDate: parseDate,
    addYears: addYears,
    formatYmd: formatYmd,
    formatCn: formatCn,
    ageAt: ageAt,
    calendarSpan: calendarSpan,
    startOfDay: startOfDay,
    pad: pad,
    formatCount: formatCount,
    elapsedParts: elapsedParts,
    remainingParts: remainingParts,
    progress: progress,
    DEFAULT_AGE: DEFAULT_AGE,
    AGE_CHOICES: AGE_CHOICES,
    STORAGE_KEY: STORAGE_KEY,
    defaultDeath: defaultDeath,
    validate: validate,
    loadState: loadState,
    saveState: saveState
  };
});

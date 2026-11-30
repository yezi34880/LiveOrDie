// 页面行为：读出已保存的日期，驱动「至今 / 往后」两页的数字，以及设置弹窗
// 纯计算都在 life.js 里；这个文件只负责读写界面
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var stage = $('stage');
  var tabNow = $('tabNow');
  var tabRem = $('tabRem');
  var pgNow = $('pgNow');
  var pgRem = $('pgRem');
  var mask = $('mask');
  var inBirth = $('inBirth');
  var inDeath = $('inDeath');
  var quick = $('quick');
  var ageHint = $('ageHint');
  var err = $('err');

  // 「至今」页的元素
  var n = {
    days: $('nDays'), hours: $('nHours'), min: $('nMin'), sec: $('nSec'), ms: $('nMs'),
    eq: $('nEq'), fill: $('nFill')
  };
  // 「往后」页的元素
  var r = {
    date: $('rDate'), age: $('rAge'), days: $('rDays'), hours: $('rHours'), min: $('rMin'),
    sec: $('rSec'), eq: $('rEq'), fill: $('rFill')
  };

  // 内部状态
  var state = null;      // 已保存的 { birth, death }；没保存过是 null
  var birth = null;      // 出生日期（当天 00:00）
  var death = null;      // 死亡时间（当天 00:00）
  var followAge = null;  // 不为 null：弹窗里的死亡时间 = 出生日期 + 这个岁数，跟着出生日期变
  var lastRemKey = '';   // 「往后」页上次显示的那个秒（天:时:分:秒）

  function isValid(d) {
    return !!d && !isNaN(d.getTime());
  }

  // 本地存储不可用（隐私模式、禁用站点数据等）时返回 null：页面照常运行，只是记不住
  function safeStorage() {
    try {
      return window.localStorage;
    } catch (e) {
      return null;
    }
  }

  // 内容没变就不写，免得每帧白白重排
  function setText(el, text) {
    if (el.textContent !== text) el.textContent = text;
  }

  // 「≈ 33 年 6 个月 9 天」
  function spanText(from, to) {
    var s = Life.calendarSpan(from, to);
    return '≈ ' + s.years + ' 年 ' + s.months + ' 个月 ' + s.days + ' 天';
  }

  // 死亡时间恰好等于「出生日期 + 某个快捷岁数」时返回那个岁数，否则 null
  function matchedAge(birthDate, deathStr) {
    if (!isValid(birthDate) || !deathStr) return null;
    var buttons = quick.querySelectorAll('button[data-age]');
    for (var i = 0; i < buttons.length; i++) {
      var age = Number(buttons[i].getAttribute('data-age'));
      if (Life.formatYmd(Life.addYears(birthDate, age)) === deathStr) return age;
    }
    return null;
  }

  // 两个日期都有效，且死亡时间晚于出生日期
  function pairOk() {
    return isValid(birth) && isValid(death) && death > birth;
  }

  // 用已保存的日期（没有则清空）回填输入框
  function fillInputs(s) {
    inBirth.value = s.birth;
    inDeath.value = s.death;
    // 已保存的死亡时间如果正好是「出生日期 + N 岁」就继续跟着走；没填过则默认活到 DEFAULT_AGE 岁
    followAge = s.death ? matchedAge(Life.parseDate(s.birth), s.death) : Life.DEFAULT_AGE;
    syncQuick();
  }

  // 把已保存的日期应用到页面上
  function apply() {
    birth = state ? Life.parseDate(state.birth) : null;
    death = state ? Life.parseDate(state.death) : null;
    var ok = pairOk();
    setText(r.date, ok ? Life.formatCn(death) : '---- 年 -- 月 -- 日');
    setText(r.age, ok ? String(Life.ageAt(birth, death)) : '--');
    lastRemKey = '';
    render();
  }

  // 每帧用真实时钟重算：切后台、睡眠、改系统时间之后都不会累积误差
  function render() {
    var now = new Date();

    // 「至今」：每帧都写，毫秒一直在跳
    if (isValid(birth)) {
      var e = Life.elapsedParts(now, birth);
      setText(n.days, Life.formatCount(e.days));
      setText(n.hours, Life.pad(e.hours, 2));
      setText(n.min, Life.pad(e.minutes, 2));
      setText(n.sec, Life.pad(e.seconds, 2));
      setText(n.ms, Life.pad(e.ms, 3));
      setText(n.eq, spanText(birth, now));
    } else {
      setText(n.days, '-----');
      setText(n.hours, '--');
      setText(n.min, '--');
      setText(n.sec, '--');
      setText(n.ms, '---');
      setText(n.eq, '');
    }

    // 「往后」：数字只在秒变化时写；过完的一生停在全 0
    var ok = pairOk();
    if (ok) {
      var m = Life.remainingParts(now, death);
      var key = m.days + ':' + m.hours + ':' + m.minutes + ':' + m.seconds;
      if (key !== lastRemKey) {
        lastRemKey = key;
        setText(r.days, Life.formatCount(m.days));
        setText(r.hours, Life.pad(m.hours, 2));
        setText(r.min, Life.pad(m.minutes, 2));
        setText(r.sec, Life.pad(m.seconds, 2));
      }
      setText(r.eq, spanText(Life.startOfDay(now), death)); // 从「今天」的日历日期算起，不受当前时刻影响
    } else {
      setText(r.days, '-----');
      setText(r.hours, '--');
      setText(r.min, '--');
      setText(r.sec, '--');
      setText(r.eq, '');
    }

    // 进度条：「至今」是已经走过的比例，「往后」是还剩下的比例；没有有效日期时两条都空
    var p = ok ? Life.progress(now, birth, death) : 0;
    n.fill.style.width = (p * 100).toFixed(3) + '%';
    r.fill.style.width = ok ? ((1 - p) * 100).toFixed(3) + '%' : '0%';
  }

  function tick() {
    render();
    window.requestAnimationFrame(tick);
  }

  function setTab(rem) {
    tabNow.classList.toggle('on', !rem);
    tabRem.classList.toggle('on', rem);
    tabNow.setAttribute('aria-selected', String(!rem));
    tabRem.setAttribute('aria-selected', String(rem));
    pgNow.hidden = rem;
    pgRem.hidden = !rem;
    stage.classList.toggle('rem', rem);
  }

  function openModal() {
    fillInputs(state || { birth: '', death: '' });
    err.textContent = '';
    mask.hidden = false;
    inBirth.focus();
  }

  function closeModal() {
    mask.hidden = true;
  }

  // 快捷按钮高亮 + 「对应 N 岁 · 日期」提示
  function syncQuick() {
    var b = Life.parseDate(inBirth.value);
    var bOk = isValid(b);
    var deathStr = inDeath.value;
    var hit = matchedAge(b, deathStr);
    var buttons = quick.querySelectorAll('button[data-age]');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].classList.toggle('on', Number(buttons[i].getAttribute('data-age')) === hit);
    }
    var d = Life.parseDate(deathStr);
    ageHint.textContent = bOk && isValid(d) && d > b
      ? '对应 ' + Life.ageAt(b, d) + ' 岁 · ' + Life.formatCn(d)
      : '';
  }

  function save() {
    var result = Life.validate(inBirth.value, inDeath.value, new Date());
    if (!result.ok) {
      err.textContent = result.message;
      return;
    }
    state = { birth: inBirth.value, death: inDeath.value };
    Life.saveState(safeStorage(), state);
    apply();
    closeModal();
  }

  function init() {
    state = Life.loadState(safeStorage());
    apply();
    // 第一次来（或本地存储被清空）自动打开设置
    if (!state) openModal();
    tick();
  }

  tabNow.addEventListener('click', function () { setTab(false); });
  tabRem.addEventListener('click', function () { setTab(true); });
  $('btnSettings').addEventListener('click', openModal);
  $('btnCancel').addEventListener('click', closeModal);
  $('btnSave').addEventListener('click', save);

  // 快捷按钮：出生日期无效时不动作；否则死亡时间 = 出生日期 + 该岁数
  quick.addEventListener('click', function (event) {
    var btn = event.target.closest('button[data-age]');
    var b = Life.parseDate(inBirth.value);
    if (!btn || !isValid(b)) return;
    followAge = Number(btn.getAttribute('data-age'));
    inDeath.value = Life.formatYmd(Life.addYears(b, followAge));
    err.textContent = '';
    syncQuick();
  });

  // 出生日期变化：死亡时间按「跟着走」的岁数一起变
  inBirth.addEventListener('input', function () {
    if (followAge !== null) {
      var b = Life.parseDate(inBirth.value);
      inDeath.value = isValid(b) ? Life.formatYmd(Life.addYears(b, followAge)) : '';
    }
    err.textContent = '';
    syncQuick();
  });

  // 死亡时间被手动修改：只有恰好等于「出生日期 + 某个快捷岁数」才继续跟着出生日期走
  inDeath.addEventListener('input', function () {
    followAge = matchedAge(Life.parseDate(inBirth.value), inDeath.value);
    err.textContent = '';
    syncQuick();
  });

  // 点在遮罩上 / 按 Esc：关闭弹窗，不保存
  mask.addEventListener('click', function (event) {
    if (event.target === mask) closeModal();
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !mask.hidden) closeModal();
  });

  init();
})();

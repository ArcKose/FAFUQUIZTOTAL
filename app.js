/* ============================================================
   FAFU做题区之王 — 交互逻辑
   科目：生物化学 / 习概 / 毛概（后两者题库待录入）
   进度、错题、收藏、考试记录按科目独立保存
   ============================================================ */
(function () {
  'use strict';

  /* ----------------------------- 工具 ----------------------------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function fmtDate(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function fmtClock(sec) {
    sec = Math.max(0, Math.round(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return pad(m) + ':' + pad(s);
  }
  function normalize(s) {
    return String(s == null ? '' : s)
      .replace(/\s+/g, '')
      .replace(/[，。；、,.;:：""''（）()《》【】\[\]!！?？·\-—_]/g, '')
      .toLowerCase();
  }
  function readJSON(key, def) {
    try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : def; }
    catch (e) { return def; }
  }
  function writeJSON(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); return true; }
    catch (e) { toast('本地存储空间不足，部分记录可能未保存'); return false; }
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* ----------------------------- 图标 ----------------------------- */
  var ICONS = {
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4 12H2M22 12h-2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19"/>',
    stats: '<path d="M4 20V10M10 20V4M16 20v-6M22 20H2"/>',
    wrong: '<path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z"/>',
    exam: '<path d="M7 4h10v16H7z"/><path d="M9 8h6M9 12h6M9 16h4"/>',
    chat: '<path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9.6 9.6 0 0 1-4.1-.9L3 21l1.9-4.4a8.5 8.5 0 1 1 16.1-5.1Z"/><path d="M8 10h8M8 14h5"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1"/>',
    doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h5M9 12h6M9 16h6"/>'
  };
  function paintIcons() {
    $$('.ico[data-ico]').forEach(function (el) {
      var n = el.getAttribute('data-ico');
      if (ICONS[n]) el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[n] + '</svg>';
    });
  }

  /* ----------------------------- 数据 ----------------------------- */
  var SUBJECTS = (window.QUIZ && window.QUIZ.subjects) || [];
  var THEME_KEY = 'fafu.theme';
  var SUBJ_KEY = 'fafu.subject';
  var CREDIT_KEY = 'fafu.credit';
  var STORE_PREFIX = 'fafu.v2.';
  var EXAM_PREFIX = 'fafu.exam.';

  SUBJECTS.forEach(function (s) {
    s._order = [];
    s._mods = {};
    s._secOf = {};
    (s.modules || []).forEach(function (m) {
      s._mods[m.id] = m;
      m._ids = [];
      (m.sections || []).forEach(function (sec) {
        sec._ids = [];
        (sec.groups || []).forEach(function (g) {
          (g.items || []).forEach(function (id) {
            if (!s.questions[id]) return;
            s._order.push(id);
            m._ids.push(id);
            sec._ids.push(id);
            s._secOf[id] = sec.id;
          });
        });
      });
    });
  });

  var state = {
    sid: null,
    qid: null,
    module: '',
    section: '',
    filter: 'all',
    search: '',
    view: 'practice',
    openMod: '',
    exam: null,
    report: null,
    ready: false,
    multiSel: {}
  };
  var store = null;
  var settings = readJSON(THEME_KEY, { mode: 'auto' });
  var toastTimer = null;
  var pendingConfirm = null;
  var ticker = null;
  var noteClosed = false;

  /* 评论：优先接 CloudBase，失败时自动降级为本机模式 */
  var COMMENT_LOCAL_KEY = 'fafu.comments.local.v1';
  var COMMENT_OWNER_KEY = 'fafu.comments.owner';
  var CLOUD_ENV = ''; /* 填写你自己的 CloudBase 环境 ID（可选）；留空则评论使用本机模式 */
  var CLOUD_COLLECTION = 'fafu_comments';
  var CLOUD_API_BASE = 'https://' + CLOUD_ENV + '.api.tcloudbasegateway.com';
  var CLOUD_DB_PATH = '/v1/database/instances/(default)/databases/(default)/collections/' + CLOUD_COLLECTION;
  var CLOUD_CONSOLE_URL = 'https://tcb.cloud.tencent.com/dev?envId=' + CLOUD_ENV + '#/db/doc';
  var commentState = { mode: 'loading', items: [], loaded: false, busy: false, error: '' };
  var cloudConn = null, cloudConnecting = null;

  function subj() {
    for (var i = 0; i < SUBJECTS.length; i++) if (SUBJECTS[i].id === state.sid) return SUBJECTS[i];
    return SUBJECTS[0] || null;
  }
  function qOf(id) { var s = subj(); return s && s.questions ? s.questions[id] : null; }
  function moduleOf(mid) { var s = subj(); return s && s._mods ? s._mods[mid] : null; }
  function moduleTitle(mid) { var m = moduleOf(mid); return m ? m.title : ''; }
  function currentExam() { return state.exam; }

  function loadStore(sid) {
    var st = readJSON(STORE_PREFIX + sid, null);
    if (!st || !st.rec) st = { rec: {}, history: [], last: null };
    if (!st.history) st.history = [];
    return st;
  }
  function saveStore() { if (store) writeJSON(STORE_PREFIX + state.sid, store); }
  function recOf(qid) { return (store && store.rec[qid]) || null; }
  function ensureRec(qid) {
    if (!store.rec[qid]) store.rec[qid] = { s: '', a: '', fav: 0, seen: 0 };
    return store.rec[qid];
  }
  function markLast(qid) { if (store) { store.last = qid; saveStore(); } }

  function doneCount(s) {
    var st = s.id === state.sid ? store : loadStore(s.id);
    var n = 0;
    Object.keys(st.rec || {}).forEach(function (id) { if (st.rec[id] && st.rec[id].seen) n++; });
    return n;
  }
  function okCount(s) {
    var st = s.id === state.sid ? store : loadStore(s.id);
    var n = 0;
    Object.keys(st.rec || {}).forEach(function (id) { if (st.rec[id] && st.rec[id].s === 'ok') n++; });
    return n;
  }

  /* 旧版 Python 刷题进度迁移 */
  function migrate() {
    try {
      var target = SUBJECTS.filter(function (s) { return s.id === 'biochem'; })[0];
      if (!target) return;
      if (localStorage.getItem(STORE_PREFIX + 'biochem')) return;
      var old = readJSON('pyquiz.v1', null);
      if (!old) return;
      var rec = {};
      Object.keys(old).forEach(function (qid) {
        if (!target.questions[qid]) return;
        var r = old[qid] || {};
        rec[qid] = { s: r.s || '', a: r.a || '', fav: r.fav ? 1 : 0, seen: r.seen ? 1 : 0 };
      });
      if (Object.keys(rec).length) {
        writeJSON(STORE_PREFIX + 'biochem', { rec: rec, history: [], last: null });
        setTimeout(function () { toast('已导入旧版刷题进度'); }, 600);
      }
    } catch (e) { /* 忽略 */ }
  }

  /* ----------------------------- 主题 ----------------------------- */
  function systemDark() {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  function isDark() {
    if (settings.mode === 'dark') return true;
    if (settings.mode === 'light') return false;
    return systemDark();
  }
  function applyTheme() {
    var dark = isDark();
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    var ico = $('#themeIco');
    if (ico) { ico.setAttribute('data-ico', dark ? 'sun' : 'moon'); paintIcons(); }
    try {
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', dark ? '#0b1016' : '#ffffff');
    } catch (e) {}
  }
  function setTheme(mode) {
    settings.mode = mode;
    writeJSON(THEME_KEY, settings);
    applyTheme();
    toast(mode === 'auto' ? '已跟随系统主题' : (mode === 'dark' ? '已切换深色模式' : '已切换浅色模式'));
  }
  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var onSys = function () { if (settings.mode === 'auto') applyTheme(); };
    if (mq.addEventListener) mq.addEventListener('change', onSys);
    else if (mq.addListener) mq.addListener(onSys);
  }

  /* ----------------------------- 题目筛选 ----------------------------- */
  function searchMatch(q, term) {
    if (!term) return true;
    if (String(q.question).toLowerCase().indexOf(term) >= 0) return true;
    if (String(q.name).toLowerCase().indexOf(term) >= 0) return true;
    if ((q.tags || []).join(' ').toLowerCase().indexOf(term) >= 0) return true;
    for (var i = 0; i < (q.options || []).length; i++) {
      if (String(q.options[i].t).toLowerCase().indexOf(term) >= 0) return true;
    }
    return false;
  }
  function passFilter(q, mode) {
    var rec = recOf(q.id);
    if (mode === 'todo') return !rec || !rec.seen;
    if (mode === 'wrong') return !!(rec && rec.s === 'no');
    if (mode === 'fav') return !!(rec && rec.fav);
    return true;
  }
  function questionList(ignoreFilter) {
    var s = subj();
    if (!s) return [];
    var term = (state.search || '').trim().toLowerCase();
    var out = [];
    s._order.forEach(function (id) {
      var q = s.questions[id];
      if (state.module && q.section !== state.module) return;
      if (state.section && s._secOf[id] !== state.section) return;
      if (!searchMatch(q, term)) return;
      if (!ignoreFilter && !passFilter(q, state.filter)) return;
      out.push(id);
    });
    return out;
  }
  function countFor(mode) {
    var saved = state.filter;
    state.filter = mode;
    var n = questionList(false).length;
    state.filter = saved;
    return n;
  }
  function firstOfModule(mid) {
    var s = subj();
    var m = s && s._mods[mid];
    return m && m._ids.length ? m._ids[0] : null;
  }

  /* ----------------------------- 渲染：科目 / 侧栏 ----------------------------- */
  function renderSubjects() {
    var box = $('#subjects');
    if (!box) return;
    box.innerHTML = SUBJECTS.map(function (s) {
      var active = s.id === state.sid ? ' active' : '';
      var done = doneCount(s);
      var sub = s.total ? (s.total + ' 题') : (s.note || '题库待录入');
      return '<button class="subject' + active + '" data-subject="' + esc(s.id) + '" data-act="switch-subject" data-sid="' + esc(s.id) + '">' +
        '<span class="dot">' + esc((s.short || s.title || '?').charAt(0)) + '</span>' +
        '<span class="nm"><b>' + esc(s.title) + '</b><small>' + esc(sub) + '</small></span>' +
        '<span class="cnt">' + (s.total ? done + '/' + s.total : '') + '</span>' +
        '</button>';
    }).join('');
  }

  function renderProgressCard() {
    var box = $('#progressCard');
    var s = subj();
    if (!box || !s) return;
    if (s.external) {
      box.innerHTML = '<div class="ext-prog"><span class="ep-ico">↗</span>' +
        '<div class="p-meta"><b>外部题库</b><span>判题在独立站点完成</span></div></div>';
      return;
    }
    var total = s._order.length;
    var done = 0;
    Object.keys(store.rec || {}).forEach(function (id) { if (store.rec[id] && store.rec[id].seen > 0) done++; });
    var pct = total ? Math.round(done / total * 100) : 0;
    var judged = okCount(s) + wrongIds().length;
    box.innerHTML = '<div class="ring" style="--p:' + pct + '"><b>' + pct + '%</b></div>' +
      '<div class="p-meta"><b>已完成 ' + done + ' / ' + total + '</b>' +
      '<span>正确率 <em>' + (judged ? Math.round(okCount(s) / judged * 100) : 0) + '%</em> · 错题 ' + wrongIds().length + '</span>' +
      (s.note ? '<span class="p-note">' + esc(s.note) + '</span>' : '') + '</div>';
  }

  function renderNav() {
    var box = $('#nav');
    var s = subj();
    if (!box || !s) return;
    if (s.external) {
      box.innerHTML = '<div class="hint-text" style="padding:10px 8px;line-height:1.8">编程类题目在外部站点作答与判题。<br>' +
        '<a class="ext-inline" href="' + esc(s.external) + '" target="_blank" rel="noopener noreferrer">打开编程刷题站 ↗</a></div>';
      return;
    }
    if (!s._order.length) {
      box.innerHTML = '<div class="hint-text" style="padding:10px">题库待录入，录入后自动出现在这里。</div>';
      return;
    }
    var allDone = 0;
    s._order.forEach(function (id) { var r = recOf(id); if (r && r.seen) allDone++; });
    var html = '<button class="nav-all' + (!state.module && !state.section ? ' active' : '') + '" data-act="nav-all">' +
      '<span>全部题目</span><span class="cnt">' + allDone + '/' + s._order.length + '</span></button>';

    s.modules.forEach(function (m) {
      var done = 0;
      m._ids.forEach(function (id) { var r = recOf(id); if (r && r.seen) done++; });
      var open = state.openMod === m.id || state.module === m.id;
      var activeMod = state.module === m.id;
      html += '<div class="mod' + (open ? ' open' : '') + (activeMod ? ' active' : '') + '">' +
        '<button class="mod-btn" data-act="nav-mod" data-m="' + esc(m.id) + '">' +
        '<span class="mod-title">' + esc(m.title) + '</span>' +
        '<span class="mod-count">' + done + '/' + m._ids.length + '</span>' +
        '<span class="caret">' + caretSvg() + '</span>' +
        '</button>' +
        '<div class="sections">' +
        m.sections.map(function (sec) {
          var sd = 0;
          (sec._ids || []).forEach(function (id) { var r = recOf(id); if (r && r.seen) sd++; });
          var act = state.section === sec.id ? ' active' : '';
          return '<button class="sec-btn' + act + '" data-act="nav-sec" data-m="' + esc(m.id) + '" data-s="' + esc(sec.id) + '">' +
            '<span>' + esc(sec.title) + '</span><span class="cnt">' + sd + '/' + (sec._ids || []).length + '</span></button>';
        }).join('') +
        '</div></div>';
    });
    box.innerHTML = html;
  }
  function caretSvg() {
    return '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m9 6 6 6-6 6"/></svg>';
  }

  function renderCrumb() {
    var s = subj(), el = $('#crumb');
    if (!el || !s) return;
    if (s.external) {
      el.innerHTML = '<span>' + esc(s.title) + '</span><span class="sep">/</span><span class="sub">外部题库</span>';
      return;
    }
    var html = '<span>' + esc(s.title) + '</span>';
    if (state.view === 'practice') {
      html += '<span class="sep">/</span><span class="sub">' +
        esc(state.section ? (moduleTitle(moduleOfSection(state.section)) + ' · ' + sectionTitle(state.section)) : (state.module ? moduleTitle(state.module) : '全部题目')) + '</span>';
    } else if (state.view === 'stats') {
      html += '<span class="sep">/</span><span class="sub">学习统计</span>';
    } else if (state.view === 'wrong') {
      html += '<span class="sep">/</span><span class="sub">错题本</span>';
    } else if (state.view === 'exam') {
      html += '<span class="sep">/</span><span class="sub">' + (state.report ? '考试报告' : (state.exam ? '模拟考试' : '模拟考试')) + '</span>';
    }
    el.innerHTML = html;
  }
  function moduleOfSection(secId) {
    var s = subj();
    var m = s.modules.filter(function (x) { return (x.sections || []).some(function (y) { return y.id === secId; }); })[0];
    return m ? m.id : '';
  }
  function sectionTitle(secId) {
    var s = subj(), out = '';
    s.modules.forEach(function (m) {
      (m.sections || []).forEach(function (sec) { if (sec.id === secId) out = sec.title; });
    });
    return out;
  }

  function syncTopbar() {
    var w = $('#btnWrong'), st = $('#btnStats');
    if (w) w.classList.toggle('active', state.view === 'wrong');
    if (st) st.classList.toggle('active', state.view === 'stats');
  }

  function renderAll() {
    renderSubjects();
    renderProgressCard();
    renderNav();
    syncSubjectNote();
    renderCrumb();
    renderView();
    syncTopbar();
    paintIcons();
    var search = $('#search');
    if (search && search.value !== state.search) search.value = state.search;
  }

  function syncSubjectNote() {
    var notes = {
      biochem: ['#biochemNote', '#noteMini'],
      physics: ['#physicsNote', '#physicsNoteMini']
    };
    var pair = notes[state.sid] || null;
    ['#biochemNote', '#noteMini', '#physicsNote', '#physicsNoteMini'].forEach(function (sel) {
      var el = $(sel); if (el) el.hidden = true;
    });
    if (!pair || state.view !== 'practice') return;
    var note = $(pair[0]), mini = $(pair[1]);
    if (note) note.hidden = noteClosed;
    if (mini) mini.hidden = !noteClosed;
  }

  function applyCredit() {
    var box = $('#credit'), mini = $('#creditMini');
    if (!box || !mini) return;
    var collapsed = readJSON(CREDIT_KEY, false) === true;
    box.hidden = collapsed;
    mini.hidden = !collapsed;
  }
  function setCredit(collapsed) {
    writeJSON(CREDIT_KEY, !!collapsed);
    applyCredit();
  }

  /* ----------------------------- 渲染：题目 ----------------------------- */
  function typeLabel(q) {
    if (q && q.type) return q.type;
    var kind = q && q.kind;
    return { choice: '单项选择', multi: '多项选择', judge: '判断题', fill: '填空题', essay: '简答 / 论述' }[kind] || '题目';
  }
  function isMulti(q) { return !!(q && q.kind === 'multi'); }
  function isChoiceLike(q) { return !!(q && (q.kind === 'choice' || q.kind === 'multi' || q.kind === 'judge')); }
  function normSet(v) {
    return String(v || '').toUpperCase().replace(/[^A-H]/g, '').split('')
      .filter(function (k, i, arr) { return k && arr.indexOf(k) === i; })
      .sort().join('');
  }
  function sameSet(a, b) { return normSet(a) === normSet(b); }
  function stemHTML(text) {
    return esc(text).replace(/_{2,}/g, '<span class="blank">____</span>');
  }
  function answerText(q, a) {
    if (a == null || a === '') return '未作答';
    if (isMulti(q)) {
      var letters = normSet(a);
      if (!letters) return '未作答';
      return letters.split('').map(function (k) {
        var o = (q.options || []).filter(function (x) { return x.k === k; })[0];
        return o ? (k + '. ' + o.t) : k;
      }).join('；');
    }
    if (q.kind === 'choice' || q.kind === 'judge') {
      var one = (q.options || []).filter(function (x) { return x.k === a; })[0];
      return one ? (a + '. ' + one.t) : String(a);
    }
    return String(a);
  }
  function optionsHTML(q, rec, answered, examAns, examMode) {
    var multi = isMulti(q);
    var picked = examAns != null ? examAns : (rec ? rec.a : '');
    if (multi && !answered && !examMode) picked = state.multiSel[q.id] || picked;
    var picks = normSet(picked);
    var correct = normSet(q.answer);
    var html = '<div class="options">';
    (q.options || []).forEach(function (o) {
      var cls = 'opt' + (multi ? ' multi' : '');
      var mark = '';
      if (answered) {
        cls += ' locked';
        if (correct.indexOf(o.k) >= 0) { cls += ' right'; mark = '✓'; }
        else if (picks.indexOf(o.k) >= 0) { cls += ' wrong'; mark = '✗'; }
        else cls += ' dim';
      } else if (picks.indexOf(o.k) >= 0) {
        cls += ' picked';
        if (multi) mark = '✓';
      }
      html += '<button class="' + cls + '" data-act="option" data-k="' + esc(o.k) + '" aria-pressed="' + (picks.indexOf(o.k) >= 0 ? 'true' : 'false') + '">' +
        '<span class="k">' + esc(o.k) + '</span>' +
        '<span class="t">' + esc(o.t) + '</span>' +
        '<span class="mark">' + mark + '</span></button>';
    });
    html += '</div>';
    if (multi && !answered && !examMode) {
      html += '<div class="btn-row multi-actions"><button class="btn primary" data-act="multi-submit"' +
        (picks ? '' : ' disabled') + '>提交答案</button>' +
        '<span class="hint-text">多选题：全部选对才得分</span></div>';
    }
    return html;
  }

  function fillHTML(q, rec, answered) {
    var val = rec && rec.a ? rec.a : '';
    var html = '<div class="answer-box">' +
      '<textarea id="fillInput" placeholder="在此填写答案（多个空可用分号分隔）" ' + (answered ? 'disabled' : '') + '>' + esc(val) + '</textarea>';
    if (!answered) {
      html += '<div class="btn-row"><button class="btn primary" data-act="fill-submit">提交答案</button>' +
        '<button class="btn ghost" data-act="fill-show">查看参考答案</button>' +
        '<span class="hint-text">答错会自动进入错题本</span></div>';
    }
    html += '<div id="fillExtra"></div></div>';
    return html;
  }

  function examFillHTML(q, val) {
    return '<div class="answer-box"><textarea id="examFill" placeholder="在此填写答案（多个空可用分号分隔）">' + esc(val || '') + '</textarea></div>';
  }

  function essayHTML(q, rec, answered) {
    var val = rec && rec.a ? rec.a : '';
    var revealed = !!(rec && rec.seen);
    var html = '<div class="answer-box">' +
      '<textarea id="essayInput" placeholder="写下你的思路或答案要点，再对照参考答案…">' + esc(val) + '</textarea>';
    if (!revealed) {
      html += '<div class="btn-row"><button class="btn primary" data-act="essay-show">查看参考答案</button>' +
        '<span class="hint-text">简答题不自动判分，可自评掌握情况</span></div>';
    }
    html += '</div>';
    if (revealed) {
      html += '<div class="ref-answer"><span class="lbl">参考答案</span>' + esc(q.answer) + '</div>';
      html += '<div class="self-eval"><span class="hint-text">自评：</span>' +
        '<button class="btn sm ' + (rec.s === 'ok' ? 'primary' : '') + '" data-act="self" data-v="ok">我掌握了</button>' +
        '<button class="btn sm ' + (rec.s === 'no' ? 'primary' : '') + '" data-act="self" data-v="no">还没掌握</button>' +
        '</div>';
    }
    return html;
  }

  function feedbackHTML(q, rec) {
    if (!rec || !rec.seen) return '';
    var ok = rec.s === 'ok';
    var cls = ok ? 'ok' : 'no';
    var head = ok ? '✓ 回答正确' : (rec.s === 'no' ? '✗ 回答错误' : '已查看参考答案');
    if (q.kind === 'essay' && !rec.s) head = '已查看参考答案，请自评';
    var html = '<div class="feedback ' + cls + '" id="feedback"><div class="fb-head">' + head + '</div><div class="fb-body">';
    if (isChoiceLike(q)) {
      html += '<div class="fb-line">正确答案：<b>' + esc(answerText(q, q.answer)) + '</b></div>';
      if (!ok && rec.a) html += '<div class="fb-line">你的答案：<b>' + esc(answerText(q, rec.a)) + '</b></div>';
      html += '<div class="fb-tip">已自动记录到' + (ok ? '学习进度' : '错题本') + '。</div>';
    } else if (q.kind === 'fill') {
      html += '<div class="fb-line">参考答案：<b>' + esc(q.answer) + '</b></div>';
      if (rec.a) html += '<div class="fb-line">你的答案：<b>' + esc(rec.a) + '</b></div>';
      html += '<div class="fb-tip">若判定有误，可以手动纠正：</div>';
      html += '<div class="self-eval"><button class="btn sm ' + (rec.s === 'ok' ? 'primary' : '') + '" data-act="self" data-v="ok">算我答对</button>' +
        '<button class="btn sm ' + (rec.s === 'no' ? 'primary' : '') + '" data-act="self" data-v="no">确实答错</button></div>';
    } else {
      html += '<div class="fb-tip">简答题按自评计入统计。</div>';
    }
    html += '</div></div>';
    return html;
  }

  function qcardHTML(q, examMode, examAns) {
    var rec = examMode ? null : recOf(q.id);
    var answered = !examMode && !!(rec && rec.seen);
    var html = '<article class="qcard" id="qcard">';
    html += '<div class="q-head">' +
      '<span class="type-chip ' + esc(q.kind) + '">' + typeLabel(q) + '</span>' +
      '<span class="q-no">' + esc(q.name) + '</span>' +
      '<span class="q-module">' + esc(moduleTitle(q.section)) + '</span>' +
      '<span class="spacer"></span>';
    if (!examMode) {
      if (rec && rec.seen) {
        html += '<button class="btn sm ghost redo-btn" data-act="redo" title="重做本题">重做</button>';
      }
      html += '<button class="fav-btn' + (rec && rec.fav ? ' on' : '') + '" data-act="fav" title="收藏本题">' + (rec && rec.fav ? '★' : '☆') + '</button>';
    }
    html += '</div>';
    html += '<h2 class="stem">' + stemHTML(q.question) + '</h2>';
    if (isChoiceLike(q)) {
      html += optionsHTML(q, rec, answered, examMode ? examAns : null, examMode);
    } else if (q.kind === 'fill') {
      html += examMode ? examFillHTML(q, examAns) : fillHTML(q, rec, answered);
    } else {
      html += essayHTML(q, rec, answered);
    }
    if (!examMode && answered && q.kind !== 'essay') html += feedbackHTML(q, rec);
    html += '</article>';
    return html;
  }

  /* ----------------------------- 渲染：练习视图 ----------------------------- */
  function filtersHTML() {
    var items = [['all', '全部'], ['todo', '未做'], ['wrong', '错题'], ['fav', '收藏']];
    return '<div class="filters">' + items.map(function (it) {
      var n = countFor(it[0]);
      return '<button class="chip-filter' + (state.filter === it[0] ? ' active' : '') + '" data-act="filter" data-f="' + it[0] + '">' +
        it[1] + '<span class="filter-count">' + n + '</span></button>';
    }).join('') + '</div>';
  }

  function practiceHTML() {
    var s = subj();
    if (s && s.external) return externalSubjectHTML();
    if (!s || !s._order.length) return emptySubjectHTML();
    var list = questionList(false);
    if (!list.length) return emptyFilterHTML();
    if (!state.qid || list.indexOf(state.qid) < 0) state.qid = list[0];
    var q = qOf(state.qid);
    if (!q) return emptyFilterHTML();
    var idx = list.indexOf(state.qid);
    var done = list.filter(function (id) { var r = recOf(id); return r && r.seen; }).length;
    var html = '<div class="page-head">' + filtersHTML() +
      '<div class="filter-count">共 ' + list.length + ' 题 · 已完成 ' + done + '</div></div>';
    html += qcardHTML(q, false, null);
    html += '<div class="qfoot">' +
      '<button class="btn" data-act="prev"' + (idx <= 0 ? ' disabled' : '') + '>← 上一题</button>' +
      '<div class="qpos">第 <b>' + (idx + 1) + '</b> / ' + list.length + ' 题' +
      '<span class="kbd-tip"> · <span class="kbd">←</span> <span class="kbd">→</span> 切题，<span class="kbd">A</span>-<span class="kbd">D</span> 选择</span></div>' +
      '<button class="btn primary" data-act="next"' + (idx >= list.length - 1 ? ' disabled' : '') + '>下一题 →</button>' +
      '</div>';
    return html;
  }

  function emptySubjectHTML() {
    var s = subj();
    if (s && s.external) return externalSubjectHTML();
    return '<div class="empty"><div class="empty-ico">📚</div><h3>' + esc(s.title) + '题库待录入</h3>' +
      '<p>' + esc(s.desc) + '。题库整理完成后会直接出现在这里，届时可刷题、看统计、参加模拟考试。</p>' +
      '<button class="btn primary" data-act="switch-subject" data-sid="biochem">先去刷生物化学</button></div>';
  }

  function externalSubjectHTML() {
    var s = subj();
    var url = s.external || '';
    return '<div class="ext-card">' +
      '<span class="ext-kicker">外部题库 · 独立判题</span>' +
      '<h2>' + esc(s.title) + '</h2>' +
      '<p class="ext-sub">' + esc(s.desc) + '</p>' +
      '<p class="ext-text">编程题目判题逻辑原因，请跳转：</p>' +
      '<a class="ext-url" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(url) + '</a>' +
      '<a class="ext-btn" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">打开编程刷题站 <span>↗</span></a>' +
      '</div>';
  }
  function emptyFilterHTML() {
    return '<div class="empty"><div class="empty-ico">🔍</div><h3>没有符合条件的题目</h3>' +
      '<p>换个筛选条件或清空搜索关键词试试。</p>' +
      '<button class="btn" data-act="clear-filter">查看全部题目</button></div>';
  }

  /* ----------------------------- 作答 ----------------------------- */
  function isFillCorrect(q, val) {
    var v = normalize(val);
    if (!v) return false;
    var acc = [q.answer].concat(q.accepts || []);
    for (var i = 0; i < acc.length; i++) {
      var a = normalize(acc[i]);
      if (!a) continue;
      if (v === a) return true;
      if (v.length >= 2 && a.indexOf(v) >= 0) return true;
    }
    return false;
  }

  function answerChoice(q, k) {
    if (!q) return;
    if (isMulti(q)) { toggleMulti(q, k); return; }
    if (q.kind !== 'choice' && q.kind !== 'judge') return;
    var rec = ensureRec(q.id);
    if (rec.seen) return;
    rec.a = k;
    rec.seen = 1;
    rec.s = k === q.answer ? 'ok' : 'no';
    markLast(q.id);
    renderAll();
  }

  function toggleMulti(q, k) {
    var rec = isMulti(q) ? recOf(q.id) : null;
    if (rec && rec.seen) return;
    var cur = normSet(state.multiSel[q.id] || '');
    var next = cur.indexOf(k) >= 0 ? cur.replace(k, '') : normSet(cur + k);
    state.multiSel[q.id] = next;
    renderAll();
  }

  function submitMulti() {
    var q = qOf(state.qid);
    if (!q || !isMulti(q)) return;
    var sel = normSet(state.multiSel[q.id] || '');
    if (!sel) { toast('请至少选择一个选项'); return; }
    var rec = ensureRec(q.id);
    rec.a = sel;
    rec.seen = 1;
    rec.s = sameSet(sel, q.answer) ? 'ok' : 'no';
    delete state.multiSel[q.id];
    markLast(q.id);
    renderAll();
    toast(rec.s === 'ok' ? '回答正确' : '答错了，正确答案是 ' + normSet(q.answer).split('').join('、'));
  }

  function submitFill() {
    var q = qOf(state.qid);
    if (!q) return;
    var input = $('#fillInput');
    var val = input ? input.value.trim() : '';
    if (!val) { toast('请先填写答案'); if (input) input.focus(); return; }
    var rec = ensureRec(q.id);
    rec.a = val;
    rec.seen = 1;
    rec.s = isFillCorrect(q, val) ? 'ok' : 'no';
    markLast(q.id);
    renderAll();
    toast(rec.s === 'ok' ? '回答正确' : '答错了，看看参考答案');
  }

  function showFillAnswer() {
    var q = qOf(state.qid);
    if (!q) return;
    var extra = $('#fillExtra');
    if (!extra) return;
    var rec = recOf(q.id);
    extra.innerHTML = '<div class="ref-answer"><span class="lbl">参考答案</span>' + esc(q.answer) + '</div>' +
      '<div class="self-eval"><span class="hint-text">对照后自评：</span>' +
      '<button class="btn sm" data-act="fill-self" data-v="ok">算我答对</button>' +
      '<button class="btn sm" data-act="fill-self" data-v="no">确实没答对</button></div>';
  }

  function selfEval(v) {
    var q = qOf(state.qid);
    if (!q) return;
    var rec = ensureRec(q.id);
    rec.seen = 1;
    rec.s = v;
    if (q.kind === 'fill' && !rec.a) {
      var input = $('#fillInput');
      rec.a = input ? input.value.trim() : '';
    }
    if (q.kind === 'essay') {
      var ta = $('#essayInput');
      if (ta) rec.a = ta.value.trim();
    }
    markLast(q.id);
    renderAll();
    toast(v === 'ok' ? '已标记为掌握' : '已加入错题本');
  }

  function toggleFav() {
    var q = qOf(state.qid);
    if (!q) return;
    var rec = ensureRec(q.id);
    rec.fav = rec.fav ? 0 : 1;
    saveStore();
    renderAll();
    toast(rec.fav ? '已收藏' : '已取消收藏');
  }

  function redoQuestion() {
    var q = qOf(state.qid);
    if (!q) return;
    var rec = recOf(q.id);
    if (!rec) return;
    rec.seen = 0;
    rec.s = '';
    rec.a = '';
    delete state.multiSel[q.id];
    saveStore();
    renderAll();
  }

  function go(dir) {
    var list = questionList(false);
    var idx = list.indexOf(state.qid);
    if (idx < 0) idx = 0;
    var ni = idx + dir;
    if (ni < 0) { toast('已经是第一题'); return; }
    if (ni >= list.length) { toast('已经是最后一题'); return; }
    state.qid = list[ni];
    var q = qOf(state.qid);
    if (q) { state.openMod = q.section; markLast(state.qid); }
    renderAll();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function goQuestion(qid) {
    var q = qOf(qid);
    if (!q) return;
    state.view = 'practice';
    state.module = '';
    state.section = '';
    state.filter = 'all';
    state.search = '';
    state.openMod = q.section;
    state.qid = qid;
    markLast(qid);
    closeMenu();
    renderAll();
    window.scrollTo({ top: 0 });
  }

  /* ----------------------------- 统计 ----------------------------- */
  function wrongIds() {
    var s = subj();
    if (!s) return [];
    return s._order.filter(function (id) { var r = recOf(id); return r && r.s === 'no'; });
  }

  function renderStats() {
    var s = subj();
    if (!s || !s._order.length) return emptySubjectHTML();
    var total = s._order.length;
    var done = 0, ok = 0, wrong = 0, fav = 0;
    s._order.forEach(function (id) {
      var r = recOf(id);
      if (!r) return;
      if (r.seen) done++;
      if (r.s === 'ok') ok++;
      if (r.s === 'no') wrong++;
      if (r.fav) fav++;
    });
    var acc = (ok + wrong) ? Math.round(ok / (ok + wrong) * 100) : 0;
    var html = '<div class="page-head"><h1 class="page-title">学习统计<small>' + esc(s.title) + ' · 共 ' + total + ' 题</small></h1></div>';
    html += '<div class="stat-grid">' +
      '<div class="stat-card"><div class="stat-num">' + done + '<small>/ ' + total + '</small></div><div class="stat-label">已练习</div></div>' +
      '<div class="stat-card accent"><div class="stat-num">' + acc + '<small>%</small></div><div class="stat-label">正确率</div></div>' +
      '<div class="stat-card no"><div class="stat-num">' + wrong + '</div><div class="stat-label">错题数</div></div>' +
      '<div class="stat-card"><div class="stat-num">' + fav + '</div><div class="stat-label">收藏题</div></div>' +
      '</div>';

    html += '<div class="panel"><h3 class="panel-title">章节进度<small>按模块统计已完成题数</small></h3>';
    s.modules.forEach(function (m) {
      var d = 0;
      m._ids.forEach(function (id) { var r = recOf(id); if (r && r.seen) d++; });
      var pct = m._ids.length ? Math.round(d / m._ids.length * 100) : 0;
      html += '<div class="module-stat"><span class="ms-name">' + esc(m.title) + '</span>' +
        '<span class="ms-bar"><i style="width:' + pct + '%"></i></span>' +
        '<span class="ms-cnt">' + d + '/' + m._ids.length + '</span></div>';
    });
    html += '</div>';

    // 考点薄弱环节
    var tagMap = {};
    s._order.forEach(function (id) {
      var r = recOf(id);
      if (!r || !r.seen) return;
      var q = s.questions[id];
      (q.tags || []).forEach(function (tag) {
        if (!tagMap[tag]) tagMap[tag] = { n: 0, w: 0 };
        tagMap[tag].n++;
        if (r.s === 'no') tagMap[tag].w++;
      });
    });
    var tags = Object.keys(tagMap).filter(function (k) { return tagMap[k].n >= 2 && tagMap[k].w > 0; })
      .sort(function (a, b) {
        var ra = tagMap[a].w / tagMap[a].n, rb = tagMap[b].w / tagMap[b].n;
        if (rb !== ra) return rb - ra;
        return tagMap[b].w - tagMap[a].w;
      }).slice(0, 12);

    html += '<div class="panel"><h3 class="panel-title">薄弱考点<small>按错误率排序（作答 ≥ 2 题）</small></h3>';
    if (!tags.length) {
      html += '<p class="hint-text">暂无足够数据。多刷几题后，这里会自动指出容易错的考点。</p>';
    } else {
      html += '<div class="tag-list">' + tags.map(function (t) {
        return '<span class="tag-chip">' + esc(t) + '<em>错 ' + tagMap[t].w + '/' + tagMap[t].n + '</em></span>';
      }).join('') + '</div>';
    }
    html += '</div>';

    html += '<div class="panel"><h3 class="panel-title">最近考试</h3>';
    if (!store.history.length) {
      html += '<p class="hint-text">还没有考试记录，去参加一次模拟考试吧。</p>';
    } else {
      html += '<div class="history-list">' + store.history.slice(0, 5).map(function (h, i) {
        return '<div class="history-item"><span class="h-score">' + h.score + ' / ' + h.full + '</span>' +
          '<span class="h-meta">' + esc(h.scope || '') + ' · ' + fmtDate(h.at) + '</span>' +
          '<button class="btn" data-act="hist-view" data-i="' + i + '">查看</button></div>';
      }).join('') + '</div>';
    }
    html += '</div>';
    return html;
  }

  /* ----------------------------- 错题本 ----------------------------- */
  function renderWrong() {
    var s = subj();
    if (!s || !s._order.length) return emptySubjectHTML();
    var ids = wrongIds();
    var html = '<div class="page-head"><h1 class="page-title">错题本<small>' + esc(s.title) + ' · 共 ' + ids.length + ' 题</small></h1>' +
      '<div class="btn-row">' +
      '<button class="btn" data-act="wrong-print">导出错题卷 PDF</button>' +
      (ids.length ? '<button class="btn primary" data-act="wrong-practice">练习错题</button>' : '') +
      (ids.length ? '<button class="btn danger" data-act="wrong-clear">清空错题</button>' : '') +
      '</div></div>';
    if (!ids.length) {
      html += '<div class="empty"><div class="empty-ico">🎉</div><h3>错题本是空的</h3>' +
        '<p>做错的题会自动收进这里。保持这个状态！</p>' +
        '<button class="btn" data-act="clear-filter">去刷题</button></div>';
      return html;
    }
    html += '<div class="panel" style="padding:18px 20px">';
    ids.forEach(function (id) {
      var q = s.questions[id], rec = recOf(id);
      html += '<div class="wrong-item"><div class="wrong-meta">' +
        '<span class="type-chip ' + esc(q.kind) + '">' + typeLabel(q) + '</span>' +
        '<span>' + esc(q.name) + '</span><span>·</span><span>' + esc(moduleTitle(q.section)) + '</span>' +
        '<span class="spacer" style="flex:1"></span>' +
        '<button class="btn sm" data-act="open-q" data-q="' + esc(id) + '">重做</button>' +
        '</div>' +
        '<div class="wrong-stem">' + stemHTML(q.question) + '</div>' +
        '<div class="wrong-ans"><span>你的答案：<b class="bad">' + esc(answerText(q, rec.a)) + '</b></span>' +
        '<span>正确答案：<b class="good">' + esc(answerText(q, q.answer)) + '</b></span></div>' +
        '</div>';
    });
    html += '</div>';
    return html;
  }

  /* ----------------------------- 模拟考试 ----------------------------- */
  function examPool(scopeId) {
    var s = subj();
    return s._order.filter(function (id) {
      var q = s.questions[id];
      if (q.kind === 'essay') return false;
      if (scopeId && scopeId !== 'all' && q.section !== scopeId) return false;
      return true;
    });
  }

  function renderExam() {
    if (state.report) return renderReport();
    if (state.exam) return renderExamRunning();
    return renderExamSetup();
  }

  function renderExamSetup() {
    var s = subj();
    if (!s || !s._order.length) return emptySubjectHTML();
    var poolAll = examPool('all');
    if (!poolAll.length) {
      return '<div class="empty"><div class="empty-ico">📝</div><h3>暂无可用于考试的题目</h3><p>模拟考试仅抽取选择、判断、填空题。</p></div>';
    }
    var modules = s.modules.filter(function (m) {
      return m._ids.some(function (id) { return s.questions[id].kind !== 'essay'; });
    });
    var html = '<div class="exam-setup">';
    html += '<div class="page-head"><h1 class="page-title">模拟考试<small>' + esc(s.title) + ' · 从题库随机抽题，限时作答</small></h1></div>';
    html += '<div class="panel">' +
      '<div class="form-grid">' +
      '<div class="field"><label>考试范围</label><select id="examScope">' +
      '<option value="all">全部章节（' + poolAll.length + ' 题）</option>' +
      modules.map(function (m) {
        var n = m._ids.filter(function (id) { return s.questions[id].kind !== 'essay'; }).length;
        return '<option value="' + esc(m.id) + '">' + esc(m.title) + '（' + n + ' 题）</option>';
      }).join('') +
      '</select></div>' +
      '<div class="field"><label>题量</label><select id="examCount">' +
      '<option value="10">10 题</option><option value="20" selected>20 题</option>' +
      '<option value="30">30 题</option><option value="50">50 题</option><option value="all">全部</option>' +
      '</select></div>' +
      '<div class="field"><label>考试时长</label><select id="examMin">' +
      '<option value="10">10 分钟</option><option value="20">20 分钟</option>' +
      '<option value="30" selected>30 分钟</option><option value="45">45 分钟</option><option value="60">60 分钟</option>' +
      '</select></div>' +
      '<div class="field"><label>判分方式</label><input value="选择 2 分 · 判断 1 分 · 填空 2 分" disabled></div>' +
      '</div>' +
      '<div class="btn-row" style="margin-top:18px"><button class="btn primary" data-act="exam-start">开始考试</button>' +
      '<button class="btn" data-act="exam-paper">导出 PDF 试卷</button>' +
      '<button class="btn ghost" data-act="exam-paper-key">导出 PDF 试卷（含答案）</button></div>' +
      '<p class="hint-text" style="margin:10px 0 0">可先按上面的范围与题量直接导出纸质试卷，也可以在线考完后导出 PDF 成绩单。导出时在打印窗口选择“另存为 PDF”。</p>' +
      '<div class="exam-note">说明：考试从当前科目随机抽题，简答/论述题不参与自动判分；考试中的作答会同步记入练习进度与错题本。若中途关闭页面，重新打开可继续未完成的考试。</div>' +
      '</div>';

    html += '<div class="panel"><h3 class="panel-title">历史成绩</h3>';
    if (!store.history.length) {
      html += '<p class="hint-text">暂无记录。</p>';
    } else {
      html += '<div class="history-list">' + store.history.slice(0, 10).map(function (h, i) {
        return '<div class="history-item"><span class="h-score">' + h.score + ' / ' + h.full + '</span>' +
          '<span class="h-meta">' + esc(h.scope || '') + ' · ' + h.count + ' 题 · ' + fmtDate(h.at) + '</span>' +
          '<button class="btn" data-act="hist-view" data-i="' + i + '">查看</button>' +
          '<button class="btn" data-act="hist-pdf" data-i="' + i + '">导出 PDF</button></div>';
      }).join('') + '</div>';
    }
    html += '</div></div>';
    return html;
  }

  function examStats() {
    var ex = state.exam;
    if (!ex) return { answered: 0, total: 0 };
    var n = 0;
    ex.ids.forEach(function (id) {
      var a = ex.ans[id];
      if (a != null && String(a).trim() !== '') n++;
    });
    return { answered: n, total: ex.ids.length };
  }

  function renderExamRunning() {
    var ex = state.exam, s = subj();
    if (!ex) return '';
    var q = s.questions[ex.ids[ex.idx]];
    if (!q) { return '<div class="empty"><h3>考试数据异常</h3></div>'; }
    var st = examStats();
    var left = Math.max(0, Math.ceil((ex.endAt - Date.now()) / 1000));
    var html = '<div class="exam-top">' +
      '<div class="clock' + (left <= 60 ? ' low' : '') + '" id="examClock">⏱ ' + fmtClock(left) + '</div>' +
      '<div class="exam-progress">已答 ' + st.answered + ' / ' + st.total +
      '<span class="bar"><i style="width:' + (st.total ? st.answered / st.total * 100 : 0) + '%"></i></span></div>' +
      '<button class="btn sm" data-act="exam-pdf">导出 PDF 试卷</button>' +
      '<button class="btn sm primary" data-act="exam-submit">交卷</button>' +
      '</div>';

    html += '<div class="exam-layout"><div>';
    html += qcardHTML(q, true, ex.ans[q.id] || '');
    html += '<div class="qfoot">' +
      '<button class="btn" data-act="exam-prev"' + (ex.idx <= 0 ? ' disabled' : '') + '>← 上一题</button>' +
      '<div class="qpos">第 <b>' + (ex.idx + 1) + '</b> / ' + ex.ids.length + ' 题</div>' +
      '<button class="btn primary" data-act="exam-next"' + (ex.idx >= ex.ids.length - 1 ? ' disabled' : '') + '>下一题 →</button>' +
      '</div></div>';

    html += '<aside class="ans-card"><h4>答题卡</h4><div class="ans-grid">' +
      ex.ids.map(function (id, i) {
        var a = ex.ans[id];
        var done = a != null && String(a).trim() !== '';
        return '<button class="ans-cell' + (done ? ' done' : '') + (i === ex.idx ? ' cur' : '') + '" data-act="exam-goto" data-i="' + i + '">' + (i + 1) + '</button>';
      }).join('') +
      '</div><div class="ans-legend"><span><i style="background:var(--accent)"></i>已答</span><span><i style="background:var(--panel-3)"></i>未答</span></div>' +
      '<div style="margin-top:14px"><button class="btn sm" data-act="exam-quit">暂存退出</button></div>' +
      '</aside></div>';
    return html;
  }

  function renderReport() {
    var r = state.report, s = subj();
    if (!r) return renderExamSetup();
    var acc = r.count ? Math.round(r.correct / r.count * 100) : 0;
    var html = '<div class="page-head"><h1 class="page-title">考试报告<small>' + esc(s.title) + ' · ' + esc(r.scope || '') + ' · ' + fmtDate(r.at) + '</small></h1></div>';
    html += '<div class="score-hero">' +
      '<div class="score-big">' + r.score + '<small> / ' + r.full + '</small></div>' +
      '<div class="score-meta">' +
      '<div>正确<b>' + r.correct + ' / ' + r.count + '</b></div>' +
      '<div>正确率<b>' + acc + '%</b></div>' +
      '<div>用时<b>' + fmtClock(r.used) + '</b></div>' +
      '</div>' +
      '<div class="score-actions">' +
      '<button class="btn primary" data-act="report-pdf">导出 PDF</button>' +
      '<button class="btn" data-act="exam-retry">再考一次</button>' +
      '<button class="btn" data-act="view-wrong">查看错题</button>' +
      '<button class="btn ghost" data-act="back-practice">返回练习</button>' +
      '</div></div>' +
      '<p class="hint-text" style="margin:-6px 0 16px">导出 PDF：点击“导出 PDF”后，在打印窗口的“目标打印机”中选择“另存为 PDF”即可保存。</p>';

    html += '<div class="panel"><h3 class="panel-title">逐题回顾<small>红色为答错，绿色为答对</small></h3>';
    r.details.forEach(function (d) {
      var q = s.questions[d.id];
      if (!q) return;
      html += '<div class="review-item ' + (d.ok ? 'ok' : 'wrong') + '">' +
        '<div class="review-head"><span class="type-chip ' + esc(q.kind) + '">' + typeLabel(q) + '</span>' +
        '<span>' + esc(q.name) + '</span><span>· ' + esc(moduleTitle(q.section)) + '</span>' +
        '<span class="spacer" style="flex:1"></span><span>' + (d.ok ? '✓' : '✗') + '</span></div>' +
        '<div class="review-stem">' + stemHTML(q.question) + '</div>';
      if (isChoiceLike(q)) {
        html += '<div class="review-opts">' + (q.options || []).map(function (o) {
          return '<span>' + esc(o.k) + '. ' + esc(o.t) + '</span>';
        }).join('') + '</div>';
      }
      html += '<div class="review-ans"><span>你的答案：<b class="' + (d.ok ? 'good' : 'bad') + '">' + esc(answerText(q, d.ans)) + '</b></span>' +
        '<span>正确答案：<b class="good">' + esc(answerText(q, q.answer)) + '</b></span></div></div>';
    });
    html += '</div>';
    return html;
  }

  function startExam() {
    var s = subj();
    var scope = $('#examScope') ? $('#examScope').value : 'all';
    var count = $('#examCount') ? $('#examCount').value : '20';
    var min = parseInt(($('#examMin') ? $('#examMin').value : '30'), 10) || 30;
    var pool = examPool(scope);
    if (!pool.length) { toast('该范围暂无可用题目'); return; }
    var n = count === 'all' ? pool.length : Math.min(parseInt(count, 10), pool.length);
    var ids = shuffle(pool).slice(0, n);
    var ex = {
      ids: ids,
      ans: {},
      idx: 0,
      min: min,
      endAt: Date.now() + min * 60000,
      startedAt: Date.now(),
      scope: scope === 'all' ? '全部章节' : moduleTitle(scope),
      subject: s.id,
      submitted: false
    };
    state.exam = ex;
    state.report = null;
    state.view = 'exam';
    writeJSON(EXAM_PREFIX + s.id, ex);
    startTicker();
    renderAll();
    window.scrollTo({ top: 0 });
  }

  function saveExam() {
    if (state.exam) writeJSON(EXAM_PREFIX + state.sid, state.exam);
  }

  function startTicker() {
    if (ticker) return;
    ticker = setInterval(function () {
      if (!state.exam || state.view !== 'exam') return;
      var left = Math.ceil((state.exam.endAt - Date.now()) / 1000);
      var el = $('#examClock');
      if (el) {
        el.textContent = '⏱ ' + fmtClock(left);
        el.classList.toggle('low', left <= 60);
      }
      if (left <= 0) finishExam(true);
    }, 1000);
  }

  function examChoose(k) {
    var ex = state.exam;
    if (!ex) return;
    var q = qOf(ex.ids[ex.idx]);
    if (!q) return;
    if (isMulti(q)) {
      var cur = normSet(ex.ans[q.id] || '');
      ex.ans[q.id] = cur.indexOf(k) >= 0 ? cur.replace(k, '') : normSet(cur + k);
    } else {
      ex.ans[q.id] = k;
    }
    saveExam();
    renderExamView();
  }

  function examFillInput(val) {
    var ex = state.exam;
    if (!ex) return;
    var q = qOf(ex.ids[ex.idx]);
    if (!q) return;
    ex.ans[q.id] = val;
    saveExam();
    var cell = $('.ans-cell[data-i="' + ex.idx + '"]');
    if (cell) cell.classList.toggle('done', String(val).trim() !== '');
  }

  function renderExamView() {
    var v = $('#view');
    if (!v) return;
    v.innerHTML = renderExamRunning();
    paintIcons();
  }

  function examGo(i) {
    var ex = state.exam;
    if (!ex) return;
    if (i < 0 || i >= ex.ids.length) return;
    ex.idx = i;
    saveExam();
    renderExamView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function grade(q, ans) {
    if (isMulti(q)) return sameSet(ans, q.answer);
    if (q.kind === 'choice' || q.kind === 'judge') return ans === q.answer;
    if (q.kind === 'fill') return isFillCorrect(q, ans);
    return false;
  }

  function finishExam(auto) {
    var ex = state.exam;
    if (!ex || ex.submitted) return;
    ex.submitted = true;
    var s = subj();
    var score = 0, full = 0, correct = 0, details = [];
    ex.ids.forEach(function (id) {
      var q = s.questions[id];
      if (!q) return;
      var ans = ex.ans[id] == null ? '' : ex.ans[id];
      var ok = grade(q, ans);
      full += q.score;
      if (ok) { score += q.score; correct++; }
      details.push({ id: id, ans: ans, ok: ok });
      var rec = ensureRec(id);
      rec.seen = 1;
      rec.a = ans;
      rec.s = ok ? 'ok' : 'no';
    });
    var left = Math.max(0, Math.ceil((ex.endAt - Date.now()) / 1000));
    var report = {
      at: Date.now(),
      subject: s.id,
      scope: ex.scope,
      min: ex.min,
      used: Math.max(1, ex.min * 60 - Math.min(ex.min * 60, left)),
      score: score,
      full: full,
      correct: correct,
      count: ex.ids.length,
      details: details
    };
    store.history.unshift(report);
    if (store.history.length > 30) store.history = store.history.slice(0, 30);
    saveStore();
    try { localStorage.removeItem(EXAM_PREFIX + s.id); } catch (e) {}
    state.exam = null;
    state.report = report;
    state.view = 'exam';
    renderAll();
    toast(auto ? '考试时间到，已自动交卷' : '交卷成功，已自动判分');
    window.scrollTo({ top: 0 });
  }

  function confirmFinish() {
    var ex = state.exam;
    if (!ex) return;
    var st = examStats();
    var left = st.total - st.answered;
    if (left > 0) {
      confirmBox('确认交卷', '还有 ' + left + ' 题未作答，未作答的题将按错误计入成绩。确定现在交卷吗？', '确认交卷', function () {
        finishExam(false);
      });
    } else {
      confirmBox('确认交卷', '所有题目均已作答，确定交卷并查看成绩吗？', '确认交卷', function () {
        finishExam(false);
      });
    }
  }

  /* ----------------------------- 打印 / PDF ----------------------------- */
  function printDoc(html) {
    var area = $('#printArea');
    if (!area) return;
    area.innerHTML = html;
    setTimeout(function () {
      window.print();
      setTimeout(function () { area.innerHTML = ''; }, 1200);
    }, 80);
  }
  function pHead(title, sub) {
    return '<div class="p-head"><div class="p-brand">FAFU做题区之王</div>' +
      '<div class="p-title">' + esc(title) + '</div>' +
      '<div class="p-meta">' + esc(sub) + '</div></div>';
  }
  function pFoot() {
    return '<div class="p-foot">由 FAFU做题区之王生成 · ' + fmtDate(Date.now()) + '</div>';
  }

  function printReport(r) {
    var s = subj();
    var acc = r.count ? Math.round(r.correct / r.count * 100) : 0;
    var html = '<div class="p-doc">' + pHead('模拟考试报告', s.title + ' · ' + (r.scope || '') + ' · ' + fmtDate(r.at));
    html += '<div class="p-score"><b>' + r.score + '</b><span>/ ' + r.full + ' 分</span></div>';
    html += '<div class="p-stats"><span>正确 <b>' + r.correct + '</b> / ' + r.count + ' 题</span>' +
      '<span>正确率 <b>' + acc + '%</b></span><span>用时 <b>' + fmtClock(r.used) + '</b></span>' +
      '<span>题量 <b>' + r.count + '</b></span></div>';
    html += '<table class="p-table"><thead><tr><th style="width:34px">#</th><th style="width:56px">题型</th><th>题目</th><th style="width:80px">你的答案</th><th style="width:80px">正确答案</th><th style="width:44px">结果</th></tr></thead><tbody>';
    r.details.forEach(function (d, i) {
      var q = s.questions[d.id];
      if (!q) return;
      html += '<tr><td>' + (i + 1) + '</td><td>' + typeLabel(q) + '</td>' +
        '<td>' + esc(q.question) + (isChoiceLike(q) ? '<br><span style="color:#555">' +
          (q.options || []).map(function (o) { return esc(o.k) + '.' + esc(o.t); }).join('　') + '</span>' : '') + '</td>' +
        '<td>' + esc(answerText(q, d.ans)) + '</td><td>' + esc(answerText(q, q.answer)) + '</td>' +
        '<td>' + (d.ok ? '✓' : '✗') + '</td></tr>';
    });
    html += '</tbody></table>' + pFoot() + '</div>';
    printDoc(html);
  }

  function paperFromSetup(withAnswers) {
    var scope = $('#examScope') ? $('#examScope').value : 'all';
    var count = $('#examCount') ? $('#examCount').value : '20';
    var min = parseInt(($('#examMin') ? $('#examMin').value : '30'), 10) || 30;
    var pool = examPool(scope);
    if (!pool.length) { toast('该范围暂无可用题目'); return; }
    var n = count === 'all' ? pool.length : Math.min(parseInt(count, 10) || 20, pool.length);
    var ids = shuffle(pool).slice(0, n);
    printExamPaper(ids, {
      scope: scope === 'all' ? '全部章节' : moduleTitle(scope),
      min: min
    }, withAnswers);
  }

  function printExamPaper(ids, meta, withAnswers) {
    var s = subj();
    if (!ids || !ids.length) {
      if (!state.exam) return;
      ids = state.exam.ids;
      meta = { scope: state.exam.scope, min: state.exam.min };
    }
    if (!s || !ids.length) return;
    var full = 0;
    ids.forEach(function (id) { if (s.questions[id]) full += s.questions[id].score; });
    var sub = s.title + ' · ' + (meta.scope || '') + ' · 共 ' + ids.length + ' 题 · 满分 ' + full + ' 分' +
      (meta.min ? ' · 建议 ' + meta.min + ' 分钟' : '');
    var html = '<div class="p-doc">' + pHead(withAnswers ? '模拟考试试卷（含答案）' : '模拟考试试卷', sub);
    html += '<div class="p-meta" style="margin:0 0 12px">姓名：____________　　学号：____________　　班级：____________　　得分：__________</div>';
    ids.forEach(function (id, i) {
      var q = s.questions[id];
      if (!q) return;
      html += '<div class="p-q"><div class="p-q-head">' + (i + 1) + '. ' + typeLabel(q) + '（' + q.score + ' 分）</div>' +
        '<div class="p-q-stem">' + esc(q.question) + '</div>';
      if (isChoiceLike(q)) {
        html += '<div class="p-q-opts">' + (q.options || []).map(function (o) {
          return '<div class="p-opt">' + esc(o.k) + '. ' + esc(o.t) + '</div>';
        }).join('') + '</div>';
        html += '<div class="p-answer-line">答：____________</div>';
      } else if (q.kind === 'fill') {
        html += '<div class="p-answer-line">答：________________________________________</div>';
      }
      html += '</div>';
    });
    if (withAnswers) {
      html += '<div class="p-key-break"></div><div class="p-section">参考答案</div>';
      html += '<table class="p-table p-key-table"><thead><tr><th style="width:44px">#</th><th style="width:90px">题型</th><th>答案</th></tr></thead><tbody>';
      ids.forEach(function (id, i) {
        var q = s.questions[id];
        if (!q) return;
        html += '<tr><td>' + (i + 1) + '</td><td>' + typeLabel(q) + '</td><td>' + esc(answerText(q, q.answer)) + '</td></tr>';
      });
      html += '</tbody></table>';
    }
    html += pFoot() + '</div>';
    printDoc(html);
  }

  function printWrong() {
    var s = subj();
    var ids = wrongIds();
    if (!ids.length) { toast('错题本是空的，无需导出'); return; }
    var html = '<div class="p-doc">' + pHead('错题卷', s.title + ' · 共 ' + ids.length + ' 题');
    var lastMod = '';
    ids.forEach(function (id, i) {
      var q = s.questions[id], rec = recOf(id);
      if (q.section !== lastMod) {
        lastMod = q.section;
        html += '<div class="p-section">' + esc(moduleTitle(lastMod)) + '</div>';
      }
      html += '<div class="p-q"><div class="p-q-head">' + (i + 1) + '. ' + typeLabel(q) + '（' + q.score + ' 分）</div>' +
        '<div class="p-q-stem">' + esc(q.question) + '</div>';
      if (isChoiceLike(q)) {
        html += '<div class="p-q-opts">' + (q.options || []).map(function (o) {
          return esc(o.k) + '. ' + esc(o.t);
        }).join('　　') + '</div>';
      }
      html += '<div class="p-q-ans">你的答案：<span class="bad">' + esc(answerText(q, rec.a)) + '</span>　' +
        '正确答案：<span class="good">' + esc(answerText(q, q.answer)) + '</span></div></div>';
    });
    html += pFoot() + '</div>';
    printDoc(html);
  }

  /* ----------------------------- 弹窗 / Toast ----------------------------- */
  function showToast(msg) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 1800);
  }
  var toast = showToast;

  function openModal(html, title, cls) {
    var root = $('#modalRoot');
    if (!root) return;
    root.innerHTML = '<div class="modal-overlay" data-act="modal-overlay"><div class="modal' + (cls ? ' ' + cls : '') + '" role="dialog" aria-modal="true">' +
      '<div class="modal-head"><h3 class="modal-title" id="modalTitle">' + esc(title || '设置') + '</h3><button class="modal-close" data-act="modal-close">×</button></div>' +
      '<div class="modal-body">' + html + '</div></div></div>';
    document.body.style.overflow = 'hidden';
  }
  function closeModal() {
    var root = $('#modalRoot');
    if (root) root.innerHTML = '';
    document.body.style.overflow = '';
    pendingConfirm = null;
  }
  function confirmBox(title, msg, okText, cb) {
    openModal('<p style="margin:0 0 6px;font-size:13.5px">' + esc(msg) + '</p>' +
      '<div class="btn-row" style="justify-content:flex-end;margin-top:18px">' +
      '<button class="btn" data-act="modal-close">取消</button>' +
      '<button class="btn danger" data-act="confirm-ok">' + esc(okText) + '</button></div>');
    var mt = $('#modalTitle');
    if (mt) mt.textContent = title;
    pendingConfirm = cb;
  }

  function openSettings() {
    var mode = settings.mode || 'auto';
    var html = '<div class="setting-row" style="display:block">' +
      '<div class="setting-label">外观主题</div><div class="setting-desc">深色 / 浅色 / 跟随系统，随时切换</div>' +
      '<div class="theme-grid">' +
      ['light', 'dark', 'auto'].map(function (m) {
        var label = { light: '浅色', dark: '深色', auto: '跟随系统' }[m];
        return '<button class="theme-tile' + (mode === m ? ' active' : '') + '" data-act="set-theme" data-mode="' + m + '">' +
          '<span class="sw"></span>' + label + '</button>';
      }).join('') +
      '</div></div>';
    html += '<div class="setting-row"><div><div class="setting-label">数据管理</div>' +
      '<div class="setting-desc">进度保存在浏览器本地，可导出备份或换设备导入</div></div>' +
      '<div class="btn-row"><button class="btn sm" data-act="export-all">导出全部</button>' +
      '<button class="btn sm" data-act="import">导入</button></div></div>';
    html += '<div class="setting-row"><div><div class="setting-label">清空记录</div>' +
      '<div class="setting-desc">仅清空「' + esc(subj().title) + '」的练习与考试记录</div></div>' +
      '<button class="btn sm danger" data-act="reset-subject">清空本科目</button></div>';
    html += '<div class="setting-row"><div><div class="setting-label">清空全部</div>' +
      '<div class="setting-desc">删除所有科目的进度、错题与考试记录</div></div>' +
      '<button class="btn sm danger" data-act="reset-all">全部清空</button></div>';
    html += '<div class="setting-row" style="display:block"><div class="setting-label" style="margin-bottom:6px">快捷键</div>' +
      '<div class="shortcut-list"><span><b>← / →</b> 上一题 / 下一题</span><span><b>A–D 或 1–4</b> 选择选项</span>' +
      '<span><b>Esc</b> 关闭弹窗</span><span><b>Ctrl/⌘ + P</b> 打印或导出 PDF</span></div></div>';
    html += '<p class="hint-text" style="margin:14px 0 0">FAFU做题区之王 · 生物化学 / 习概 / 毛概 · 练习记录保存在本机浏览器；评论为云端共享，所有人都可以发布，也可以删除自己发过的评论。</p>';
    openModal(html);
    var mt = $('#modalTitle');
    if (mt) mt.textContent = '设置';
  }

  /* ----------------------------- 反馈 / 评论 ----------------------------- */
  function commentOwner() {
    try {
      var v = localStorage.getItem(COMMENT_OWNER_KEY);
      if (v && /^[a-z0-9_]{6,48}$/i.test(v)) return v;
    } catch (e) {}
    var id = 'c_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
    try { localStorage.setItem(COMMENT_OWNER_KEY, id); } catch (e) {}
    return id;
  }
  function commentAlias(owner) {
    var s = String(owner || '').replace(/[^a-z0-9]/gi, '').slice(-4).toUpperCase();
    return '匿名同学 ' + (s || '0000');
  }
  function currentCommentUid() { return cloudConn ? cloudConn.uid : commentOwner(); }
  function isMine(item) { return !!item && String(item.owner) === String(currentCommentUid()); }
  function commentTime(ts) {
    var n = Number(ts) || Date.now();
    var d = Date.now() - n;
    if (d < 60000) return '刚刚';
    if (d < 3600000) return Math.floor(d / 60000) + ' 分钟前';
    if (d < 86400000) return Math.floor(d / 3600000) + ' 小时前';
    if (d < 7 * 86400000) return Math.floor(d / 86400000) + ' 天前';
    return fmtDate(n).slice(0, 10);
  }
  function loadLocalComments() {
    var arr = readJSON(COMMENT_LOCAL_KEY, []);
    return Array.isArray(arr) ? arr : [];
  }
  function withTimeout(p, ms) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var t = setTimeout(function () { if (!done) { done = true; reject(new Error('连接超时')); } }, ms);
      Promise.resolve(p).then(function (v) {
        if (!done) { done = true; clearTimeout(t); resolve(v); }
      }, function (e) {
        if (!done) { done = true; clearTimeout(t); reject(e); }
      });
    });
  }
  function cloudError(j, status) {
    var code = String(j && j.code || '');
    var msg = String(j && (j.message || j.code) || ('HTTP ' + status));
    if (code === 'DATABASE_COLLECTION_NOT_EXIST') {
      msg = '云端集合 ' + CLOUD_COLLECTION + ' 还没创建（控制台 → 文档型数据库 → 新建集合）';
    } else if (code === 'DATABASE_PERMISSION_DENIED') {
      msg = '云端集合权限不足，请把权限改为「所有用户可读写」';
    } else if (code === 'LOGIN_TYPE_DISABLED' || status === 4045) {
      msg = '匿名登录还没开启，请在「身份认证」里打开匿名登录';
    }
    var e = new Error(msg);
    e.code = code;
    e.status = status || 0;
    return e;
  }
  function cloudDevice() {
    var key = 'fafu.comments.device';
    try {
      var v = localStorage.getItem(key);
      if (v && /^[a-z0-9_]{6,64}$/i.test(v)) return v;
      v = 'dev_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      localStorage.setItem(key, v);
      return v;
    } catch (e) {
      return 'dev_' + commentOwner();
    }
  }
  function cloudSignIn() {
    if (typeof fetch !== 'function') return Promise.reject(new Error('当前环境不支持联网，已使用本机模式'));
    if (cloudConn && cloudConn.token && cloudConn.exp > Date.now() + 60000) return Promise.resolve(cloudConn);
    if (cloudConnecting) return cloudConnecting;
    cloudConnecting = withTimeout(fetch(CLOUD_API_BASE + '/auth/v1/signin/anonymously', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-device-id': cloudDevice()
      },
      body: '{}'
    }), 9000).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok || !j.access_token) throw cloudError(j, r.status);
        cloudConn = {
          token: String(j.access_token),
          exp: Date.now() + (Number(j.expires_in) || 7200) * 1000,
          uid: String(j.sub || commentOwner())
        };
        return cloudConn;
      });
    }).catch(function (e) {
      cloudConnecting = null;
      throw e;
    });
    return cloudConnecting;
  }
  function cloudRequest(path, opts) {
    opts = opts || {};
    return cloudSignIn().then(function (c) {
      var headers = { 'content-type': 'application/json' };
      if (opts.headers) for (var k in opts.headers) headers[k] = opts.headers[k];
      headers.authorization = 'Bearer ' + c.token;
      return withTimeout(fetch(CLOUD_API_BASE + path, {
        method: opts.method || 'GET',
        headers: headers,
        body: opts.body
      }), 9000).then(function (r) {
        return r.text().then(function (txt) {
          var j = {};
          try { j = txt ? JSON.parse(txt) : {}; } catch (e) { j = {}; }
          if (!r.ok) {
            if (r.status === 401) { cloudConn = null; cloudConnecting = null; }
            throw cloudError(j, r.status);
          }
          return j;
        });
      });
    });
  }
  function cloudId(v) {
    if (v && typeof v === 'object') return String(v.$oid || v.$id || '');
    return String(v || '');
  }
  function cloudNum(v) {
    if (v && typeof v === 'object') return Number(v.$numberLong || v.$numberInt || 0);
    return Number(v) || 0;
  }
  function cloudList() {
    var order = encodeURIComponent(JSON.stringify([{ field: 'createdAt', direction: 'desc' }]));
    return cloudRequest(CLOUD_DB_PATH + '/documents?limit=100&order=' + order).then(function (res) {
      var arr = res && (res.list || res.data) || [];
      return (Array.isArray(arr) ? arr : []).map(function (d) {
        return {
          id: cloudId(d._id || d.id),
          text: String(d.text || ''),
          createdAt: cloudNum(d.createdAt) || Date.now(),
          owner: String(d.owner || ''),
          name: String(d.name || '')
        };
      }).filter(function (x) { return x.id && x.text; }).sort(function (a, b) { return b.createdAt - a.createdAt; });
    });
  }
  function cloudAdd(text) {
    return cloudSignIn().then(function (c) {
      var doc = {
        text: text,
        createdAt: Date.now(),
        owner: c.uid,
        name: commentAlias(c.uid)
      };
      var body = { data: [doc] };
      return cloudRequest(CLOUD_DB_PATH + '/documents', { method: 'POST', body: JSON.stringify(body) });
    }).then(function (res) {
      var ids = res && res.insertedIds;
      return String(ids && ids[0] || ('c_' + Date.now().toString(36)));
    });
  }
  function cloudRemove(id) {
    return cloudRequest(CLOUD_DB_PATH + '/documents/' + encodeURIComponent(id), { method: 'DELETE' });
  }

  function feedbackModalHTML() {
    return '<div class="fb-hero">' +
      '<div class="fb-kicker"><span class="ico" data-ico="chat"></span> 反馈 · 想加的科目</div>' +
      '<h3 class="fb-title">想在这里加什么科目？</h3>' +
      '<p class="fb-warn">请不要乱发评论，大家都看得到。</p>' +
      '<p class="fb-desc">写下科目名或建议。所有人都可以评论，也可以删除自己发过的评论。</p>' +
      '</div>' +
      '<div class="fb-form">' +
      '<textarea id="fbText" maxlength="200" rows="3" placeholder="例如：有机化学、大学物理、数据结构、概率论……"></textarea>' +
      '<div class="fb-form-foot"><span class="fb-count" id="fbCount">0/200</span>' +
      '<button class="btn primary" id="fbSubmit" data-act="fb-submit">发布</button></div>' +
      '</div>' +
      '<div class="fb-list-head"><b>大家的评论</b><span class="fb-mode" id="fbMode">连接中…</span></div>' +
      '<div class="fb-list" id="fbList"></div>' +
      '<div class="fb-foot" id="fbFoot"></div>';
  }

  function guideHTML() {
    if (!CLOUD_ENV) {
      return '<div class="fb-guide">' +
        '<p class="fb-guide-lead">当前为开源默认配置，评论仅保存在本机。</p>' +
        '<p class="fb-guide-tip">想开启共享评论：在 CloudBase 创建环境与集合 <code>fafu_comments</code>，开启匿名登录并设为「所有用户可读写」；然后把 <code>app.js</code> 顶部的 <code>CLOUD_ENV</code> 改为你的环境 ID，刷新页面即可。</p>' +
        '<p class="fb-guide-note">只填写环境 ID，不要把任何密钥或私密配置提交到仓库。</p>' +
        '</div>';
    }
    return '<div class="fb-guide">' +
      '<p class="fb-guide-lead">共享评论需要把网站放到线上，并在腾讯云 CloudBase 开启两项配置。大约 2 分钟。</p>' +
      '<ol class="fb-steps">' +
      '<li><b>确认地址</b><span>浏览器地址栏必须是 <code>https://…</code>。双击 <code>index.html</code> 打开（<code>file://</code>）时只能本机评论。</span></li>' +
      '<li><b>开启匿名登录</b><span>控制台 →「身份认证 / 登录授权」→ 匿名登录 → 开启。</span></li>' +
      '<li><b>新建集合</b><span>左侧「文档型数据库」→ 新建集合，名称填 <code>fafu_comments</code>；权限设为「所有用户可读写」。</span></li>' +
      '</ol>' +
      '<p class="fb-guide-tip">配好后回到网站刷新页面，再打开这个窗口点「重试云端」。显示「云端共享」就成功了。</p>' +
      '<div class="fb-guide-actions">' +
      '<a class="btn primary" href="' + CLOUD_CONSOLE_URL + '" target="_blank" rel="noopener noreferrer">打开 CloudBase 控制台 ↗</a>' +
      '<button class="btn" data-act="fb-retry-guide">我已配置，重试</button>' +
      '</div>' +
      '<p class="fb-guide-note">环境 ID：<code>' + esc(CLOUD_ENV) + '</code>　集合：<code>' + esc(CLOUD_COLLECTION) + '</code></p>' +
      '</div>';
  }

  function openFeedback() {
    openModal(feedbackModalHTML(), '反馈与评论', 'fb-modal');
    paintIcons();
    updateFbCount();
    if (commentState.mode === 'cloud') loadComments();
    else if (commentState.loaded) renderFeedback();
    else loadComments();
  }
  function loadComments() {
    if (!CLOUD_ENV) {
      commentState.mode = 'local';
      commentState.error = '当前未配置云端环境：评论仅保存在本机。';
      commentState.items = loadLocalComments().sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
      commentState.loaded = true;
      renderFeedback();
      return;
    }
    commentState.mode = 'loading';
    commentState.error = '';
    renderFeedback();
    withTimeout(cloudList(), 9000).then(function (items) {
      commentState.mode = 'cloud';
      commentState.items = items;
      commentState.loaded = true;
      renderFeedback();
    }).catch(function (e) {
      commentState.mode = 'local';
      commentState.error = String(e && (e.message || e.errMsg) || '云端未连接');
      commentState.items = loadLocalComments().sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
      commentState.loaded = true;
      renderFeedback();
    });
  }
  function retryComments() {
    commentState.loaded = false;
    cloudConn = null;
    cloudConnecting = null;
    loadComments();
  }
  function updateFbCount() {
    var ta = $('#fbText'), el = $('#fbCount');
    if (ta && el) el.textContent = ta.value.length + '/200';
  }
  function updateFbSubmit() {
    var b = $('#fbSubmit');
    if (!b) return;
    b.disabled = commentState.busy;
    b.textContent = commentState.busy ? '发布中…' : '发布';
  }
  function afterCommentAdd(item, mode, silent) {
    commentState.items = [item].concat(commentState.items.filter(function (x) { return x.id !== item.id; }));
    commentState.items.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
    commentState.mode = mode;
    commentState.loaded = true;
    commentState.busy = false;
    var ta = $('#fbText');
    if (ta) ta.value = '';
    updateFbCount();
    updateFbSubmit();
    renderFeedback();
    if (!silent) toast(mode === 'cloud' ? '已发布，所有人可见' : '已发布，仅本机可见');
  }
  function addLocalComment(text, silent) {
    var uid = commentOwner();
    var item = {
      id: 'l_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      text: text,
      createdAt: Date.now(),
      owner: uid,
      name: commentAlias(uid)
    };
    var arr = loadLocalComments();
    arr.unshift(item);
    writeJSON(COMMENT_LOCAL_KEY, arr.slice(0, 200));
    afterCommentAdd(item, 'local', silent);
  }
  function submitFeedback() {
    var ta = $('#fbText');
    if (!ta || commentState.busy) return;
    var text = ta.value.replace(/\s+/g, ' ').trim();
    if (!text) { toast('先写点内容再发布'); ta.focus(); return; }
    if (text.length > 200) text = text.slice(0, 200);
    commentState.busy = true;
    updateFbSubmit();
    if (commentState.mode !== 'cloud') {
      addLocalComment(text);
      return;
    }
    cloudAdd(text, null).then(function (id) {
      var uid = cloudConn ? cloudConn.uid : commentOwner();
      afterCommentAdd({
        id: id,
        text: text,
        createdAt: Date.now(),
        owner: uid,
        name: commentAlias(uid)
      }, 'cloud');
    }).catch(function (e) {
      commentState.error = String(e && (e.message || e.errMsg) || '云端未连接');
      addLocalComment(text, true);
      toast('云端未连接，已保存到本机');
    });
  }
  function deleteFeedback(id) {
    var item = commentState.items.filter(function (x) { return x.id === id; })[0];
    if (!item) return;
    if (!isMine(item)) { toast('只能删除自己的评论'); return; }
    confirmBox('删除评论', '删除后不可恢复，确定删除这条评论吗？', '删除', function () {
      if (commentState.mode === 'cloud') {
        cloudRemove(id).then(function () {
          commentState.items = commentState.items.filter(function (x) { return x.id !== id; });
          commentState.loaded = true;
          openFeedback();
          toast('评论已删除');
        }).catch(function () {
          openFeedback();
          toast('删除失败，请稍后重试');
        });
      } else {
        var arr = loadLocalComments().filter(function (x) { return x.id !== id; });
        writeJSON(COMMENT_LOCAL_KEY, arr);
        commentState.items = arr;
        commentState.loaded = true;
        openFeedback();
        toast('评论已删除');
      }
    });
  }
  function commentItemHTML(c) {
    var mine = isMine(c);
    return '<div class="fb-item">' +
      '<div class="fb-ava">同</div>' +
      '<div class="fb-item-main"><div class="fb-item-top"><b>' + esc(c.name || commentAlias(c.owner)) + '</b>' +
      (mine ? '<span class="fb-you">我</span>' : '') +
      '<time title="' + esc(fmtDate(c.createdAt)) + '">' + esc(commentTime(c.createdAt)) + '</time></div>' +
      '<p class="fb-text">' + esc(c.text) + '</p></div>' +
      '<div class="fb-item-actions">' +
      (mine ? '<button class="fb-del" data-act="fb-del" data-id="' + esc(c.id) + '" title="删除我的评论">删除</button>' : '') +
      '</div></div>';
  }
  function renderFeedback() {
    var list = $('#fbList');
    if (!list) return;
    var modeEl = $('#fbMode');
    var foot = $('#fbFoot');
    var mode = commentState.mode;
    if (modeEl) {
      modeEl.className = 'fb-mode ' + (mode === 'loading' ? '' : mode);
      modeEl.textContent = mode === 'cloud' ? '云端共享' : mode === 'local' ? '仅本机' : '连接中…';
    }
    if (mode === 'loading') {
      list.innerHTML = '<div class="fb-skeleton"><i></i><i></i><i></i></div>';
      if (foot) foot.innerHTML = '<span class="fb-status">正在连接云端评论…</span>';
      return;
    }
    if (!commentState.items.length) {
      list.innerHTML = '<div class="fb-empty">还没有人留言。来提第一个想加的科目吧。</div>';
    } else {
      list.innerHTML = commentState.items.map(commentItemHTML).join('');
    }
    if (foot) {
      if (mode === 'cloud') {
        foot.innerHTML = '<span class="fb-status ok">● 云端共享</span><span>已连接，所有访问者都能看到这些评论。</span>';
      } else {
        var errText = commentState.error ? String(commentState.error).slice(0, 180) : '';
        foot.innerHTML = '<span class="fb-status warn">● 本机模式</span><span>评论只保存在这台设备。' +
          '<button class="link-btn" data-act="fb-guide">怎么共享？</button>' +
          '<button class="link-btn" data-act="fb-retry">重试云端</button></span>' +
          (errText ? '<div class="fb-err">连接失败：' + esc(errText) + '</div>' : '');
      }
    }
  }

  function exportAll() {
    var subs = {};
    SUBJECTS.forEach(function (s) {
      var st = s.id === state.sid ? store : loadStore(s.id);
      if (st && (Object.keys(st.rec || {}).length || (st.history || []).length)) subs[s.id] = st;
    });
    var payload = { app: 'fafu-quiz', version: 2, exportedAt: Date.now(), settings: settings, subjects: subs };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    var d = new Date();
    a.href = url;
    a.download = 'FAFU刷题进度-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 500);
    toast('已导出进度文件');
  }

  function importData(text) {
    var data;
    try { data = JSON.parse(text); } catch (e) { toast('文件格式不正确'); return; }
    var subs = data.subjects || data;
    var n = 0;
    Object.keys(subs).forEach(function (sid) {
      if (!SUBJECTS.some(function (s) { return s.id === sid; })) return;
      var incoming = subs[sid];
      if (!incoming || !incoming.rec) return;
      var cur = loadStore(sid);
      Object.keys(incoming.rec).forEach(function (qid) { cur.rec[qid] = incoming.rec[qid]; n++; });
      if (incoming.history && incoming.history.length) {
        cur.history = incoming.history.concat(cur.history).slice(0, 30);
      }
      writeJSON(STORE_PREFIX + sid, cur);
    });
    if (data.settings && data.settings.mode) {
      settings.mode = data.settings.mode;
      writeJSON(THEME_KEY, settings);
      applyTheme();
    }
    store = loadStore(state.sid);
    renderAll();
    closeModal();
    toast('已导入 ' + n + ' 条记录');
  }

  function resetSubject() {
    confirmBox('清空本科目', '将清空「' + subj().title + '」的所有练习进度、错题、收藏和考试记录，且无法恢复。', '确认清空', function () {
      try { localStorage.removeItem(STORE_PREFIX + state.sid); } catch (e) {}
      try { localStorage.removeItem(EXAM_PREFIX + state.sid); } catch (e) {}
      store = loadStore(state.sid);
      state.exam = null;
      state.report = null;
      state.view = 'practice';
      state.filter = 'all';
      state.search = '';
      state.module = '';
      state.section = '';
      state.qid = subj()._order[0] || null;
      var fq = state.qid ? subj().questions[state.qid] : null;
      state.openMod = fq ? fq.section : '';
      renderAll();
      closeModal();
      toast('已清空本科目记录');
    });
  }
  function resetAll() {
    confirmBox('清空全部数据', '将删除所有科目的进度、错题、收藏和考试记录，且无法恢复。', '全部清空', function () {
      SUBJECTS.forEach(function (s) {
        try { localStorage.removeItem(STORE_PREFIX + s.id); } catch (e) {}
        try { localStorage.removeItem(EXAM_PREFIX + s.id); } catch (e) {}
      });
      store = loadStore(state.sid);
      state.exam = null;
      state.report = null;
      state.view = 'practice';
      state.filter = 'all';
      state.search = '';
      state.module = '';
      state.section = '';
      state.qid = subj()._order[0] || null;
      var fq = state.qid ? subj().questions[state.qid] : null;
      state.openMod = fq ? fq.section : '';
      renderAll();
      closeModal();
      toast('已清空全部记录');
    });
  }

  /* ----------------------------- 视图路由 ----------------------------- */
  function renderView() {
    var v = $('#view');
    if (!v) return;
    var html = '';
    if (state.view === 'practice') html = practiceHTML();
    else if (state.view === 'stats') html = renderStats();
    else if (state.view === 'wrong') html = renderWrong();
    else if (state.view === 'exam') html = renderExam();
    v.innerHTML = html;
    paintIcons();
    if (state.view === 'exam' && state.exam) startTicker();
  }

  /* ----------------------------- 视图切换 ----------------------------- */
  function switchSubject(sid) {
    if (state.exam) { toast('考试进行中，请先交卷'); return; }
    if (sid === state.sid) { closeMenu(); return; }
    var s = SUBJECTS.filter(function (x) { return x.id === sid; })[0];
    if (!s) return;
    saveStore();
    state.sid = sid;
    noteClosed = false;
    try { localStorage.setItem(SUBJ_KEY, sid); } catch (e) {}
    store = loadStore(sid);
    state.view = 'practice';
    state.module = '';
    state.section = '';
    state.filter = 'all';
    state.search = '';
    state.report = null;
    var last = store.last && s.questions[store.last] ? store.last : (s._order[0] || null);
    state.qid = last;
    if (last) state.openMod = s.questions[last].section;
    closeMenu();
    renderAll();
    window.scrollTo({ top: 0 });
  }

  function setView(v) {
    var cur = subj();
    if (cur && cur.external) { toast('编程类题目在外部站点，请点击页面中的链接前往'); return; }
    if (state.exam && v !== 'exam') { toast('考试进行中，请先交卷'); return; }
    if (v === 'exam' && !state.exam && !state.report) {
      var saved = readJSON(EXAM_PREFIX + (cur ? cur.id : state.sid), null);
      if (saved && !saved.submitted && saved.ids && saved.ids.length) {
        state.exam = saved;
        state.view = 'exam';
        startTicker();
        renderAll();
        window.scrollTo({ top: 0 });
        return;
      }
    }
    state.view = v;
    if (v === 'exam' && !state.exam) state.report = null;
    renderAll();
    window.scrollTo({ top: 0 });
  }

  function closeMenu() {
    var app = $('#app');
    if (app) app.classList.remove('menu-open');
    var scrim = $('#scrim');
    if (scrim) scrim.classList.remove('show');
  }
  function toggleMenu() {
    var app = $('#app');
    if (!app) return;
    var open = !app.classList.contains('menu-open');
    app.classList.toggle('menu-open', open);
    var scrim = $('#scrim');
    if (scrim) scrim.classList.toggle('show', open);
  }

  /* ----------------------------- 事件 ----------------------------- */
  function onClick(e) {
    var t = e.target.closest('[data-act]');
    if (!t) return;
    var act = t.getAttribute('data-act');

    if (act === 'modal-overlay') { if (e.target === t) closeModal(); return; }
    if (act === 'modal-close') { closeModal(); return; }
    if (act === 'confirm-ok') { var cb = pendingConfirm; closeModal(); if (cb) cb(); return; }
    if (act === 'open-settings') { openSettings(); return; }
    if (act === 'open-feedback') { openFeedback(); return; }
    if (act === 'fb-submit') { submitFeedback(); return; }
    if (act === 'fb-del') { deleteFeedback(t.getAttribute('data-id')); return; }
    if (act === 'fb-retry') { retryComments(); return; }
    if (act === 'fb-guide') { openModal(guideHTML(), '开启云端评论', 'fb-modal'); return; }
    if (act === 'fb-retry-guide') { openFeedback(); retryComments(); return; }
    if (act === 'toggle-theme') {
      setTheme(isDark() ? 'light' : 'dark');
      return;
    }
    if (act === 'toggle-menu' || act === 'scrim') { toggleMenu(); return; }
    if (act === 'switch-subject') { switchSubject(t.getAttribute('data-sid')); return; }

    if (act === 'nav-all' || act === 'clear-filter') {
      state.module = ''; state.section = ''; state.filter = 'all'; state.search = '';
      state.view = 'practice';
      state.qid = subj()._order[0] || null;
      if (state.qid) state.openMod = qOf(state.qid).section;
      closeMenu();
      renderAll();
      return;
    }
    if (act === 'nav-mod') {
      var mid = t.getAttribute('data-m');
      state.module = mid; state.section = ''; state.filter = 'all'; state.search = '';
      state.view = 'practice';
      state.openMod = mid;
      var fid = firstOfModule(mid);
      if (fid) state.qid = fid;
      closeMenu();
      renderAll();
      return;
    }
    if (act === 'nav-sec') {
      var smid = t.getAttribute('data-m');
      state.module = smid; state.section = t.getAttribute('data-s');
      state.filter = 'all'; state.search = ''; state.view = 'practice';
      state.openMod = smid;
      var list0 = questionList(false);
      if (list0.length) state.qid = list0[0];
      closeMenu();
      renderAll();
      return;
    }
    if (act === 'filter') {
      state.filter = t.getAttribute('data-f');
      state.view = 'practice';
      var l = questionList(false);
      if (l.length) state.qid = l[0];
      renderAll();
      return;
    }
    if (act === 'view-stats') { setView('stats'); return; }
    if (act === 'view-wrong') { setView('wrong'); return; }
    if (act === 'view-exam') { setView('exam'); return; }
    if (act === 'back-practice') { state.report = null; setView('practice'); return; }

    if (act === 'option') {
      if (state.exam) { examChoose(t.getAttribute('data-k')); return; }
      var q = qOf(state.qid);
      if (!q) return;
      if (recOf(q.id) && recOf(q.id).seen) return;
      answerChoice(q, t.getAttribute('data-k'));
      return;
    }
    if (act === 'multi-submit') { submitMulti(); return; }
    if (act === 'fill-submit') { submitFill(); return; }
    if (act === 'fill-show') { showFillAnswer(); return; }
    if (act === 'fill-self') { selfEval(t.getAttribute('data-v')); return; }
    if (act === 'self') { selfEval(t.getAttribute('data-v')); return; }
    if (act === 'essay-show') {
      var qe = qOf(state.qid);
      if (!qe) return;
      var re = ensureRec(qe.id);
      re.seen = 1;
      var ta = $('#essayInput');
      if (ta) re.a = ta.value.trim();
      saveStore();
      renderAll();
      return;
    }
    if (act === 'fav') { toggleFav(); return; }
    if (act === 'redo') { redoQuestion(); return; }
    if (act === 'prev') { go(-1); return; }
    if (act === 'next') { go(1); return; }
    if (act === 'open-q') { goQuestion(t.getAttribute('data-q')); return; }
    if (act === 'wrong-practice') {
      if (!wrongIds().length) { toast('错题本是空的'); return; }
      state.view = 'practice';
      state.filter = 'wrong';
      state.module = ''; state.section = ''; state.search = '';
      var wl = questionList(false);
      state.qid = wl[0] || null;
      renderAll();
      return;
    }
    if (act === 'wrong-print') { printWrong(); return; }
    if (act === 'wrong-clear') {
      confirmBox('清空错题', '将清空「' + subj().title + '」的错题本（题目仍保留练习记录）。', '确认清空', function () {
        Object.keys(store.rec).forEach(function (qid) {
          if (store.rec[qid] && store.rec[qid].s === 'no') store.rec[qid].s = '';
        });
        saveStore();
        renderAll();
        toast('错题本已清空');
      });
      return;
    }

    if (act === 'exam-start') { startExam(); return; }
    if (act === 'exam-paper') { paperFromSetup(false); return; }
    if (act === 'exam-paper-key') { paperFromSetup(true); return; }
    if (act === 'exam-goto') { examGo(parseInt(t.getAttribute('data-i'), 10)); return; }
    if (act === 'exam-prev') { examGo((state.exam ? state.exam.idx : 0) - 1); return; }
    if (act === 'exam-next') { examGo((state.exam ? state.exam.idx : 0) + 1); return; }
    if (act === 'exam-submit') { confirmFinish(); return; }
    if (act === 'exam-quit') {
      confirmBox('暂存退出', '考试进度会保存，下次进入「模拟考试」可继续作答，倒计时不会暂停。', '暂存并退出', function () {
        saveExam();
        state.exam = null;
        if (ticker) { clearInterval(ticker); ticker = null; }
        state.view = 'practice';
        renderAll();
        toast('已暂存，计时仍在继续');
      });
      return;
    }
    if (act === 'exam-pdf') { printExamPaper(); return; }
    if (act === 'report-pdf') { if (state.report) printReport(state.report); return; }
    if (act === 'exam-retry') { state.report = null; setView('exam'); return; }
    if (act === 'hist-view') {
      var i = parseInt(t.getAttribute('data-i'), 10);
      var h = store.history[i];
      if (h) { state.report = h; state.view = 'exam'; renderAll(); window.scrollTo({ top: 0 }); }
      return;
    }
    if (act === 'hist-pdf') {
      var j = parseInt(t.getAttribute('data-i'), 10);
      if (store.history[j]) printReport(store.history[j]);
      return;
    }

    if (act === 'credit-hide') { setCredit(true); return; }
    if (act === 'credit-show') { setCredit(false); return; }
    if (act === 'note-hide') { noteClosed = true; syncSubjectNote(); return; }
    if (act === 'note-show') { noteClosed = false; syncSubjectNote(); return; }

    if (act === 'set-theme') {
      var mode = t.getAttribute('data-mode');
      setTheme(mode);
      $$('.theme-tile').forEach(function (el) { el.classList.toggle('active', el.getAttribute('data-mode') === mode); });
      return;
    }
    if (act === 'export-all') { exportAll(); return; }
    if (act === 'import') { var fi = $('#importFile'); if (fi) fi.click(); return; }
    if (act === 'reset-subject') { resetSubject(); return; }
    if (act === 'reset-all') { resetAll(); return; }
  }

  document.addEventListener('click', onClick);

  document.addEventListener('input', function (e) {
    if (e.target.id === 'fbText') { updateFbCount(); return; }
    if (e.target.id === 'search') {
      clearTimeout(window.__searchTimer);
      window.__searchTimer = setTimeout(function () {
        state.search = e.target.value.trim();
        if (state.search) { state.module = ''; state.section = ''; }
        state.view = 'practice';
        var l = questionList(false);
        state.qid = l[0] || null;
        if (state.qid) state.openMod = qOf(state.qid).section;
        renderAll();
      }, 160);
      return;
    }
    if (e.target.id === 'examFill' && state.exam) {
      examFillInput(e.target.value);
      return;
    }
    if (e.target.id === 'essayInput') {
      var q = qOf(state.qid);
      if (!q) return;
      var rec = ensureRec(q.id);
      rec.a = e.target.value;
      clearTimeout(window.__essayTimer);
      window.__essayTimer = setTimeout(saveStore, 400);
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if ($('#modalRoot') && $('#modalRoot').innerHTML) closeModal();
      closeMenu();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && e.target && e.target.id === 'fbText') {
      e.preventDefault();
      submitFeedback();
      return;
    }
    var tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if ($('#modalRoot') && $('#modalRoot').innerHTML) return;
    if (state.view !== 'practice' || !state.qid) return;
    var q = qOf(state.qid);
    if (!q) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); return; }
    if (e.key === 'ArrowRight') { e.preventDefault(); go(1); return; }
    if (isChoiceLike(q)) {
      if (isMulti(q) && e.key === 'Enter') { e.preventDefault(); submitMulti(); return; }
      var key = e.key;
      var k = '';
      if (/^[1-8]$/.test(key)) k = String.fromCharCode(64 + parseInt(key, 10));
      else if (/^[a-hA-H]$/.test(key)) k = key.toUpperCase();
      if (k && (q.options || []).some(function (o) { return o.k === k; })) {
        e.preventDefault();
        if (isMulti(q)) {
          if (!recOf(q.id) || !recOf(q.id).seen) answerChoice(q, k);
        } else if (!recOf(q.id) || !recOf(q.id).seen) {
          answerChoice(q, k);
        }
      }
    }
  });

  var fileInput = $('#importFile');
  if (fileInput) {
    fileInput.addEventListener('change', function () {
      var f = this.files && this.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () { importData(String(reader.result || '')); };
      reader.readAsText(f, 'utf-8');
      this.value = '';
    });
  }

  /* ----------------------------- 初始化 ----------------------------- */
  function init() {
    if (!SUBJECTS.length) {
      var v = $('#view');
      if (v) v.innerHTML = '<div class="empty"><h3>题库未加载</h3><p>请确认 data.js 与 index.html 在同一目录。</p></div>';
      return;
    }
    migrate();
    applyTheme();
    applyCredit();
    var saved = null;
    try { saved = localStorage.getItem(SUBJ_KEY); } catch (e) {}
    state.sid = saved && SUBJECTS.some(function (s) { return s.id === saved; }) ? saved : SUBJECTS[0].id;
    store = loadStore(state.sid);

    var s = subj();
    var last = store.last && s.questions[store.last] ? store.last : (s._order[0] || null);
    state.qid = last;
    if (last) state.openMod = s.questions[last].section;

    // 恢复未完成的考试
    var expiredExam = false;
    try {
      var ex = readJSON(EXAM_PREFIX + state.sid, null);
      if (ex && !ex.submitted && ex.ids && ex.ids.length) {
        if (ex.endAt > Date.now()) {
          state.exam = ex;
          state.view = 'exam';
        } else {
          state.exam = ex;
          state.view = 'exam';
          expiredExam = true;
        }
      }
    } catch (e2) {}

    state.ready = true;
    renderAll();
    if (expiredExam) {
      toast('上次考试已超时，正在自动交卷');
      finishExam(true);
    } else if (state.view === 'exam' && state.exam) {
      startTicker();
    }
    paintIcons();
  }

  init();
})();

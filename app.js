/* 챔프훈련 — UFC 챔피언에게 배우는 비공식 훈련 앱 (vanilla JS, 빌드 없음) */
(function () {
  'use strict';

  var DATA = window.UFC_DATA, P = window.CHAMP_PLAN, MOVES = window.CHAMP_MOVES;
  var FIGHTERS = DATA.fighters, FBY = {};
  FIGHTERS.forEach(function (f) { FBY[f.id] = f; });
  var IDS = FIGHTERS.map(function (f) { return f.id; });
  var DAYS = ['월', '화', '수', '목', '금', '토', '일'];
  var TABS = [
    { id: 'summary', label: '요약' },
    { id: 'week', label: '일주일' },
    { id: 'day', label: '하루' },
    { id: 'month', label: '4주' },
    { id: 'year', label: '12개월' },
    { id: 'injury', label: '부상·출처' }
  ];
  var NAV = [
    { id: 'today', label: '오늘', d: 'M5 12l4 4 10-10' },
    { id: 'timer', label: '타이머', d: 'M12 8v5l3 2M9 2h6M12 21a8 8 0 100-16 8 8 0 000 16z' },
    { id: 'records', label: '기록', d: 'M5 20v-6M12 20V9M19 20V4' },
    { id: 'champions', label: '선수', d: 'M12 11a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.6-7 8-7s8 3 8 7' },
    { id: 'guide', label: '안전', d: 'M12 3l8 3v6c0 5-3.4 8-8 9-4.6-1-8-4-8-9V6zM12 8v5M12 16v.5' }
  ];

  /* ---------------- 저장 ---------------- */
  var saveFailed = false;
  var LS = {
    get: function (k, d) {
      try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; }
    },
    set: function (k, v) {
      try { localStorage.setItem(k, JSON.stringify(v)); saveFailed = false; return true; } catch (e) { saveFailed = true; return false; }
    },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };

  /* 저장 공간이 막힌 브라우저에서도 화면은 돌아가도록 메모리에 들고 있는다 */
  var log = P.cleanLog(LS.get('ufc.log', null), IDS);
  if (!log) {
    var old = {};
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); old[k] = localStorage.getItem(k); } } catch (e) {}
    log = P.migrate(old, function (fid, mode, i) {
      var f = FBY[fid]; if (!f) return false;
      var t = (mode === 'beginner' ? f.weeklyBeginner : f.weeklyModel).table;
      var row = t.rows.filter(function (r) { return P.strip(r[0]).trim() === DAYS[i]; })[0];
      return !row || row.slice(1).every(function (c, j) { return /강도|부하/.test(t.headers[j + 1]) || /^(완전 )?휴식|^[—-]?$/.test(P.strip(c).trim()); });
    }).filter(function (e) { return FBY[e.fid]; });
    LS.set('ufc.log', log);
  }
  log.sort(function (a, b) { return a.ts - b.ts; });
  var plan = P.cleanPlan(LS.get('ufc.plan', null), IDS);
  var draft = LS.get('ufc.draft', null); // 오늘 운동의 체크·힘든 정도·메모

  function saveLog() { log.sort(function (a, b) { return a.ts - b.ts; }); return LS.set('ufc.log', log); }
  function getDraft(n) {
    var key = plan.id + ':' + n, today = P.key(new Date());
    if (!draft || draft.key !== key || (draft.date !== today && !touched())) draft = { key: key, date: today, done: {}, rpe: 0, pain: false, note: '' };
    return draft;
  }
  function touched() { return !!draft && (Object.keys(draft.done).length > 0 || draft.rpe > 0 || !!draft.note); }
  function saveDraft() { LS.set('ufc.draft', draft); }

  /* ---------------- 날짜 ---------------- */
  function todayIdx() { return (new Date().getDay() + 6) % 7; }
  function dateLabel(k) { var d = P.parse(k); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + DAYS[(d.getDay() + 6) % 7]; }
  function $(id) { return document.getElementById(id); }

  /* ---------------- html helpers ---------------- */
  function escHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function stripTags(h) {
    return String(h).replace(/<[^>]*>/g, '')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  }

  function sourceBadge(cellHtml) {
    var plain = stripTags(cellHtml).trim();
    var cls = 'note';
    if (plain.indexOf('확인됨') === 0) cls = 'ok';
    else if (plain.indexOf('재구성') === 0) cls = 're';
    return '<span class="badge ' + cls + '">' + escHtml(plain) + '</span>';
  }

  function tableHtml(t, opts) {
    opts = opts || {};
    if (!t || !t.rows) return '';
    var headersPlain = t.headers.map(stripTags);
    var h = '<div class="table-wrap"><table class="rtable ' + (opts.cls || '') + '"><thead><tr>';
    h += t.headers.map(function (x) { return '<th>' + x + '</th>'; }).join('');
    h += '</tr></thead><tbody>';
    t.rows.forEach(function (row) {
      h += '<tr>';
      row.forEach(function (cell, i) {
        var content = cell;
        if (opts.badgeCol === i) content = sourceBadge(cell);
        var label = escHtml(headersPlain[i] || '');
        h += '<td data-label="' + label + '">' + content + '</td>';
      });
      h += '</tr>';
    });
    h += '</tbody></table></div>';
    return h;
  }

  function ulHtml(items) {
    var out = '<ul class="blist">', depth = 0;
    (items || []).forEach(function (it) {
      var indent = 0, html = it;
      if (Array.isArray(it)) { indent = it[0]; html = it[1]; }
      var lvl = indent >= 2 ? 1 : 0;
      while (depth < lvl) { out += '<ul class="blist sub">'; depth++; }
      while (depth > lvl) { out += '</ul>'; depth--; }
      out += '<li>' + html + '</li>';
    });
    while (depth > 0) { out += '</ul>'; depth--; }
    out += '</ul>';
    return out;
  }

  function blocksHtml(blocks, opts) {
    opts = opts || {};
    return (blocks || []).map(function (b) {
      switch (b.type) {
        case 'h3': return '<h3 class="subhead">' + b.html + '</h3>';
        case 'p': return '<p class="para">' + b.html + '</p>';
        case 'quote': return '<blockquote class="quote">' + b.html + '</blockquote>';
        case 'ul': return ulHtml(b.items);
        case 'ol': return '<ol class="olist">' + b.items.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol>';
        case 'table': return tableHtml(b, opts.tableOpts || {});
        default: return '';
      }
    }).join('');
  }

  function ccHtml(f) {
    return '<span class="cc" title="' + escHtml(f.country) + '" aria-label="' + escHtml(f.country) + '">' + escHtml(f.cc) + '</span>';
  }

  /* ---------------- 주소 (#today, #fighter-<id>-<tab>, #guide-<n>) ---------------- */
  var state = { view: 'today', gender: 'all', goal: '전체', force: false, open: {}, month: null, del: null, form: null, mode: 'beginner' };

  function parseRoute() {
    var h = location.hash.slice(1), m;
    if ((m = h.match(/^fighter-(.+?)(?:-(summary|day|week|month|year|injury))?$/))) return { view: 'fighter', id: m[1], tab: m[2] || 'summary' };
    if ((m = h.match(/^guide(?:-(\d))?$/))) return { view: 'guide', sec: m[1] };
    if (/^(timer|records|champions|plan)$/.test(h)) return { view: h };
    return { view: 'today' };
  }
  function go(h) { if (location.hash === '#' + h) render(true); else location.hash = h; }

  function render(top) {
    var r = parseRoute(), y = window.scrollY || 0;
    state.view = r.view;
    var html;
    if (r.view === 'fighter') html = fighterView(r.id, r.tab);
    else if (r.view === 'guide') html = guideView();
    else if (r.view === 'timer') html = timerView();
    else if (r.view === 'records') html = recordsView();
    else if (r.view === 'champions') html = championsView();
    else if (r.view === 'plan' || !plan) html = planView();
    else html = todayView();
    $('app').innerHTML = html;
    paintNav(); paintTimer();
    var sec = r.sec && $('sec' + r.sec);
    if (sec && top) sec.scrollIntoView();
    else window.scrollTo(0, top ? 0 : y);
  }

  function paintNav() {
    var cur = state.view === 'fighter' ? 'champions' : state.view === 'plan' ? 'today' : state.view;
    $('nav').innerHTML = NAV.map(function (n) {
      return '<a href="#' + n.id + '"' + (cur === n.id ? ' aria-current="page"' : '') + '><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + n.d + '"/></svg>' + n.label + '</a>';
    }).join('');
  }
  function headHtml(title, sub) {
    return '<header class="phead"><img src="icons/icon-192.png" alt="" width="40" height="40"><div><h1>' + title + '</h1>' + (sub ? '<p>' + sub + '</p>' : '') + '</div></header>' +
      (saveFailed ? '<p class="alert">이 브라우저가 저장을 막고 있어요. 창을 닫으면 기록이 사라져요.</p>' : '');
  }
  function seg(name, items, value, label) {
    return '<div class="seg" role="group" aria-label="' + label + '" style="grid-template-columns:repeat(' + items.length + ',1fr)">' + items.map(function (x) {
      return '<button class="seg-btn' + (String(value) === String(x[0]) ? ' active' : '') + '" data-action="' + name + '" data-v="' + x[0] + '" aria-pressed="' + (String(value) === String(x[0])) + '">' + x[1] + '</button>';
    }).join('') + '</div>';
  }

  /* ---------------- 계획 만들기 ---------------- */
  var GOALS = DATA.meta.goals.filter(function (g) { return !/전체|재활|데이터|스파링/.test(g); });
  function byGoal(g) {
    return FIGHTERS.filter(function (f) { return f.goals.indexOf(g) >= 0; }).sort(function (a, b) { return a.difficulty - b.difficulty; });
  }
  function maxDays(fid) { return FBY[fid].weeklyBeginner.table.rows.length; }
  function defaultDays(fid) {
    return FBY[fid].weeklyBeginner.table.rows.map(function (r) { return DAYS.indexOf(P.strip(r[0]).trim()); });
  }
  function form() {
    if (!state.form) {
      var main = LS.get('ufc.main', null), fid = plan ? plan.fid : FBY[main] ? main : 'joshua-van';
      var goal = FBY[fid].goals.filter(function (g) { return GOALS.indexOf(g) >= 0; })[0] || GOALS[0];
      state.form = plan ? { fid: fid, goal: goal, level: plan.level, days: plan.days.slice(), gear: plan.gear, partner: plan.partner }
        : { fid: fid, goal: goal, level: 1, days: defaultDays(fid), gear: 'home', partner: false };
    }
    return state.form;
  }

  function planView() {
    var f = form(), F = FBY[f.fid], max = maxDays(f.fid), list = byGoal(f.goal);
    if (list.indexOf(F) < 0) list.push(F);
    var s = P.session(F, { id: '-', fid: f.fid, level: f.level, days: f.days.length ? f.days : [0, 2], gear: f.gear, partner: f.partner }, []);
    return '<main class="page">' + headHtml(plan ? '계획 바꾸기' : '4주 계획 만들기', '챔피언의 훈련을 내 수준에 맞게 줄여 드려요') +
      '<section class="card setup">' +
        '<h2 class="sec-title">무엇을 키우고 싶으세요?</h2><div class="chips">' + GOALS.map(function (g) {
          return '<button class="chip' + (g === f.goal ? ' active' : '') + '" data-action="f-goal" data-v="' + g + '" aria-pressed="' + (g === f.goal) + '">' + g + '</button>';
        }).join('') + '</div>' +
        '<div class="picks">' + list.map(function (x) {
          return '<button class="pick' + (x.id === f.fid ? ' active' : '') + '" data-action="f-fid" data-v="' + x.id + '" aria-pressed="' + (x.id === f.fid) + '"><b>' + escHtml(x.nameKo) + '</b><span>' + escHtml(x.badge) + ' · 난이도 ' + escHtml(x.stars) + '</span></button>';
        }).join('') + '</div>' +
        '<h2 class="sec-title">운동은 얼마나 하셨어요?</h2>' + seg('f-level', [[1, P.LEVELS[1].name], [2, P.LEVELS[2].name], [3, P.LEVELS[3].name]], f.level, '운동 수준') +
        '<h2 class="sec-title">무슨 요일에 할까요? <small>일주일에 2~' + max + '일</small></h2><div class="days">' + DAYS.map(function (d, i) {
          var on = f.days.indexOf(i) >= 0;
          return '<button data-action="f-day" data-v="' + i + '" aria-pressed="' + on + '" class="' + (on ? 'active' : '') + '">' + d + '</button>';
        }).join('') + '</div><p class="hint" id="day-hint" role="status"></p>' +
        '<h2 class="sec-title">어디서 하세요?</h2>' + seg('f-gear', [['home', '집, 기구 없음'], ['gym', '체육관']], f.gear, '운동 장소') +
        '<h2 class="sec-title">같이 연습할 상대가 있나요?</h2>' + seg('f-partner', [[0, '혼자 해요'], [1, '있어요']], f.partner ? 1 : 0, '연습 상대') +
      '</section>' +
      '<section class="card"><h2 class="sec-title">첫 운동은 이렇게 시작해요</h2><ul class="plain">' + s.tasks.map(function (t) { return '<li>' + escHtml(t.text) + '</li>'; }).join('') + '</ul>' +
        '<p class="hint">4주 동안 조금씩 늘리고 마지막 주에는 절반으로 줄여요. 일정은 선수의 공개된 훈련을 바탕으로 <span class="badge re">재구성</span>한 것이에요.</p></section>' +
      '<p class="alert">심장 질환, 고혈압, 관절 수술 이력이 있거나 임신 중이면 시작 전에 의사와 상담하세요.</p>' +
      '<div class="actions"><button class="btn primary big" data-action="f-save">' + (plan ? '이 계획으로 새로 시작' : '4주 시작하기') + '</button>' +
      (plan ? '<a class="btn ghost" href="#today">그대로 두기</a>' : '<a class="btn ghost" href="#champions">선수부터 둘러보기</a>') + '</div></main>';
  }

  /* ---------------- 오늘 ---------------- */
  function moveOf(text) { for (var i = 0; i < MOVES.length; i++) if (MOVES[i][0].test(text)) return MOVES[i]; return null; }
  function movesIn(text) {
    var one = moveOf(text); if (!one) return [];
    // "스쿼트·런지·풀업"처럼 여러 동작이면 모두 보여 준다
    var out = [];
    text.replace(/\(.*?\)/g, function (m) { return /[·]/.test(m) ? m : ''; }).split(/[·+(),/]| 또는 /).forEach(function (x) {
      var m = moveOf(x); if (m && out.indexOf(m) < 0) out.push(m);
    });
    return out.length ? out : [one];
  }

  function weekStrip() {
    var mon = P.monday(new Date()), t = todayIdx();
    return '<ol class="strip" aria-label="이번 주">' + DAYS.map(function (d, i) {
      var k = P.key(new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i));
      var did = log.some(function (e) { return e.date === k; }), on = plan.days.indexOf(i) >= 0;
      return '<li class="' + (did ? 'did' : on ? 'on' : '') + (i === t ? ' now' : '') + '"' + (i === t ? ' aria-current="date"' : '') + '><span>' + d + '</span><b>' + (did ? '✓' : on ? '○' : '') + '</b><i class="sr">' + (did ? '운동함' : on ? '운동하는 날' : '쉬는 날') + '</i></li>';
    }).join('') + '</ol>';
  }
  function nextDay() {
    var t = todayIdx();
    for (var i = 1; i <= 7; i++) if (plan.days.indexOf((t + i) % 7) >= 0) return (i === 1 ? '내일 ' : t + i > 6 ? '다음 주 ' : '') + DAYS[(t + i) % 7] + '요일';
  }

  function todayView() {
    var F = FBY[plan.fid], s = P.session(F, plan, log), today = P.key(new Date());
    var did = log.filter(function (e) { return e.plan === plan.id && e.date === today; })[0];
    var isDay = plan.days.indexOf(todayIdx()) >= 0;
    var html = '<main class="page">' + headHtml(dateLabel(today) + '요일', '<a href="#fighter-' + F.id + '">' + escHtml(F.nameKo) + '</a> 방식 · ' + P.LEVELS[plan.level].name + ' · <a href="#plan">계획 바꾸기</a>') + weekStrip();

    if (did) {
      return html + '<section class="card rest"><h2>오늘 운동을 마쳤어요</h2><p>힘든 정도 ' + did.rpe + ', ' + did.done + '/' + did.total + '개를 했어요. 다음 운동은 <b>' + nextDay() + '</b>이에요.</p>' +
        '<div class="actions"><a class="btn ghost" href="#records">기록 보기</a></div></section>' + previewHtml(s, '다음 운동') + '</main>';
    }
    var d = getDraft(s.n);
    if (d.date !== today) {
      return html + '<section class="card rest"><h2>기록하지 않은 운동이 있어요</h2><p><b>' + dateLabel(d.date) + '요일</b>에 ' + Object.keys(d.done).length + '/' + s.tasks.length + '개를 체크해 두셨어요. 그날 운동으로 남길까요?</p>' +
        '<div class="actions"><button class="btn primary" data-action="late">그날로 기록하기</button><button class="btn ghost" data-action="drop">지우고 새로 하기</button></div></section></main>';
    }
    if (s.cycleEnd) {
      html += '<section class="card rest"><h2>4주를 다 마쳤어요</h2><p>' + (plan.level < 3 ? '힘든 정도가 6 이하였다면 한 단계 올려 보세요. ' : '') + '같은 계획을 이어 가도 되고, 다른 선수로 바꿔도 돼요.</p><div class="actions"><a class="btn ghost" href="#plan">계획 바꾸기</a></div></section>';
    }
    if (!isDay && !state.force) {
      return html + '<section class="card rest"><h2>오늘은 쉬는 날이에요</h2><p>다음 운동은 <b>' + nextDay() + '</b>이에요. 가볍게 걷거나 스트레칭만 하세요.</p>' +
        '<div class="actions"><button class="btn ghost" data-action="force">그래도 오늘 할래요</button></div></section>' + previewHtml(s, '다음 운동') + '</main>';
    }
    return html + sessionHtml(s) + '</main>';
  }
  function phaseHtml(s) {
    return '<p class="phase"><b>' + s.week + '주차 ' + s.phase + '</b> · 이번 주 ' + s.perWeek + '번 중 ' + s.inWeek + '번째</p>';
  }
  function previewHtml(s, title) {
    return '<section class="card"><h2 class="sec-title">' + title + '</h2>' + phaseHtml(s) + '<ul class="plain">' + s.tasks.map(function (t) { return '<li>' + escHtml(t.text) + '</li>'; }).join('') + '</ul></section>';
  }

  function sessionHtml(s) {
    var d = getDraft(s.n), n = s.tasks.filter(function (_, i) { return d.done[i]; }).length;
    var html = '<section class="card session">' + phaseHtml(s) + '<p class="hint">' + s.weekNote + '</p>' +
      (s.adjust ? '<p class="alert">' + s.adjust + '</p>' : '') +
      '<div class="progress" role="progressbar" aria-label="오늘 진행" aria-valuemin="0" aria-valuemax="' + s.tasks.length + '" aria-valuenow="' + n + '" id="bar"><div class="progress-bar" style="width:' + n / s.tasks.length * 100 + '%"></div></div>' +
      '<ul class="tasks">' + s.tasks.map(function (t, i) {
        var open = state.open[i], mv = movesIn(t.text);
        return '<li class="' + (d.done[i] ? 'done' : '') + '" data-task="' + i + '"><label><input type="checkbox" id="task-' + i + '" data-i="' + i + '"' + (d.done[i] ? ' checked' : '') + '><span>' + escHtml(t.text) + (t.note ? '<small>' + escHtml(t.note) + '</small>' : '') + '</span></label>' +
          '<div class="tbtns">' + (mv.length ? '<button class="btn small ghost" data-action="how" data-i="' + i + '" aria-expanded="' + !!open + '">하는 법</button>' : '') +
          (t.timer ? '<button class="btn small ghost" data-action="task-timer" data-i="' + i + '">타이머 ' + timerLabel(t.timer) + '</button>' : '') + '</div>' +
          '<div class="how"' + (open ? '' : ' hidden') + '>' + mv.map(function (m) { return '<p><b>' + m[1] + '</b> ' + m[2] + ' <em>더 쉽게: ' + m[3] + '</em></p>'; }).join('') + '</div></li>';
      }).join('') + '</ul>' +
      '<p class="alert">가슴이 아프거나 어지럽거나 머리가 아프면 바로 멈추세요.</p></section>';
    return html + '<section class="card finish"><h2 class="sec-title">얼마나 힘들었어요?</h2><div class="rpe-scale" role="group" aria-label="힘든 정도 1에서 10">' +
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(function (x) {
        return '<button class="rpe-btn' + (d.rpe === x ? ' active' : '') + (x >= 8 ? ' hi' : '') + '" data-action="rpe" data-v="' + x + '" aria-pressed="' + (d.rpe === x) + '">' + x + '</button>';
      }).join('') + '</div><p class="hint" id="rpe-word" role="status">' + rpeWord(d.rpe) + '</p>' +
      '<label class="check"><input type="checkbox" id="pain"' + (d.pain ? ' checked' : '') + '><span>아픈 곳이 있었어요</span></label>' +
      '<label class="field">메모<textarea id="note" rows="2" maxlength="500" placeholder="예: 왼쪽 어깨가 뻐근했음">' + escHtml(d.note) + '</textarea></label>' +
      '<button class="btn primary big" data-action="finish">운동 끝, 기록하기</button><p class="hint" id="finish-hint" role="alert"></p></section>';
  }
  function rpeWord(n) {
    return !n ? '1은 산책, 10은 더는 못 할 만큼이에요.' : n <= 3 ? n + ': 가벼웠어요' : n <= 6 ? n + ': 적당했어요' : n <= 8 ? n + ': 힘들었어요' : n + ': 아주 힘들었어요. 다음에는 줄이세요.';
  }
  function timerLabel(t) { return t.rounds > 1 ? fmt(t.work) + ' × ' + t.rounds : fmt(t.work); }

  function finish(late) {
    var s = P.session(FBY[plan.fid], plan, log), d = getDraft(s.n), now = new Date();
    if (!d.rpe && !late) { $('finish-hint').textContent = '힘든 정도를 먼저 골라 주세요. 다음 운동의 양을 정할 때 써요.'; return; }
    log.push({
      id: plan.id + '-' + now.getTime(), ts: now.getTime(), date: d.date, fid: plan.fid, plan: plan.id, week: s.week, title: s.week + '주차 ' + s.phase,
      done: s.tasks.filter(function (_, i) { return d.done[i]; }).length, total: s.tasks.length, rpe: d.rpe, pain: d.pain, note: d.note.trim()
    });
    saveLog(); draft = null; LS.del('ufc.draft'); state.force = false; state.open = {};
    render(true);
  }

  /* ---------------- 기록 ---------------- */
  function recordsView() {
    var now = new Date(), st = P.stats(log, now);
    var m = state.month || new Date(now.getFullYear(), now.getMonth(), 1), y = m.getFullYear(), mo = m.getMonth();
    var first = (new Date(y, mo, 1).getDay() + 6) % 7, len = new Date(y, mo + 1, 0).getDate(), by = {};
    log.forEach(function (e) { by[e.date] = Math.max(by[e.date] || 0, e.rpe || 1); });
    var cells = '';
    for (var i = 0; i < first; i++) cells += '<span></span>';
    for (var d = 1; d <= len; d++) {
      var k = P.key(new Date(y, mo, d)), r = by[k];
      cells += '<span class="' + (r ? (r >= 8 ? 'hi' : 'did') : '') + (k === P.key(now) ? ' now' : '') + '">' + d + (r ? '<i class="sr"> 운동함</i>' : '') + '</span>';
    }
    var chart = log.filter(function (e) { return e.rpe; }).slice(-10);
    return '<main class="page">' + headHtml('운동 기록', '이 기기에만 저장돼요') +
      '<section class="nums"><div><b>' + st.total + '</b>모두</div><div><b>' + st.month + '</b>이번 달</div><div><b>' + st.streak + '</b>이어 온 주</div></section>' +
      '<section class="card"><div class="mhead"><button class="icon-btn" data-action="month" data-v="-1" aria-label="지난달">‹</button><h2>' + y + '년 ' + (mo + 1) + '월</h2><button class="icon-btn" data-action="month" data-v="1" aria-label="다음 달">›</button></div>' +
        '<div class="cal">' + DAYS.map(function (x) { return '<em>' + x + '</em>'; }).join('') + cells + '</div><p class="hint">빨간 날은 힘든 정도가 8 이상이었어요.</p></section>' +
      (chart.length > 1 ? '<section class="card"><h2 class="sec-title">힘든 정도, 최근 ' + chart.length + '번</h2><div class="bars">' + chart.map(function (e) {
        return '<div class="' + (e.rpe >= 8 ? 'hi' : '') + '"><b>' + e.rpe + '</b><i style="height:' + e.rpe * 9 + 'px"></i><span>' + +e.date.slice(8) + '일' + '</span></div>';
      }).join('') + '</div></section>' : '') +
      '<section class="card"><h2 class="sec-title">지난 운동</h2>' + (log.length ? '<ul class="hist">' + log.slice().reverse().slice(0, state.all ? 9999 : 20).map(function (e) {
        return '<li><div><b>' + dateLabel(e.date) + '</b> ' + escHtml(FBY[e.fid].nameKo) + (e.title ? ' · ' + escHtml(e.title) : '') +
          '<p>' + (e.rpe ? '힘든 정도 ' + e.rpe : '완료 표시') + (e.total ? ' · ' + e.done + '/' + e.total + '개' : '') + (e.pain ? ' · <strong class="no">통증</strong>' : '') + '</p>' + (e.note ? '<p class="note">' + escHtml(e.note) + '</p>' : '') + '</div>' +
          '<button class="btn small ghost" data-action="del" data-v="' + escHtml(e.id) + '">' + (state.del === e.id ? '정말 지우기' : '지우기') + '</button></li>';
      }).join('') + '</ul>' + (log.length > 20 && !state.all ? '<button class="btn ghost" data-action="all">전부 보기</button>' : '') : '<p class="para muted">아직 기록이 없어요. 첫 운동을 마치면 여기에 쌓여요.</p>') + '</section>' +
      '<section class="card"><h2 class="sec-title">기록 옮기기</h2><p class="para">폰을 바꾸거나 브라우저 기록을 지우기 전에 아래 글을 복사해 두세요. 새 기기에서는 붙여 넣고 불러오면 돼요.</p>' +
        '<label class="field">백업 글<textarea id="backup" rows="3" spellcheck="false"></textarea></label><div class="actions"><button class="btn ghost" data-action="export">지금 기록 복사</button><button class="btn ghost" data-action="import">붙여 넣은 기록 불러오기</button></div><p class="hint" id="backup-hint" role="status"></p></section></main>';
  }
  function exportLog() {
    var t = JSON.stringify({ app: 'champ', plan: plan, log: log }), box = $('backup'), hint = $('backup-hint');
    box.value = t; box.select();
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { hint.textContent = '복사했어요. 메모장이나 나에게 보내기에 붙여 두세요.'; })
      .catch(function () { hint.textContent = '위 글을 길게 눌러 직접 복사해 주세요.'; });
  }
  function importLog() {
    var hint = $('backup-hint'), o, add;
    try { o = JSON.parse($('backup').value); } catch (e) {}
    add = o && P.cleanLog(o.log, IDS);
    if (!add) { hint.textContent = '읽을 수 없는 글이에요. 복사한 글 전체를 붙여 넣어 주세요.'; return; }
    var have = {}; log.forEach(function (e) { have[e.id] = 1; });
    add = add.filter(function (e) { return !have[e.id] && (have[e.id] = 1); });
    log = log.concat(add);
    var p = (!plan || !P.planLog(plan, log).length) && P.cleanPlan(o.plan, IDS); if (p) { plan = p; LS.set('ufc.plan', plan); }
    saveLog(); render(); $('backup-hint').textContent = add.length + '개를 불러왔어요.';
  }

  /* ---------------- 선수 ---------------- */
  function championsView() {
    var list = FIGHTERS.filter(function (f) {
      return (state.gender === 'all' || f.gender === state.gender) && (state.goal === '전체' || f.goals.indexOf(state.goal) >= 0);
    });
    return '<main class="page wide">' + headHtml('챔피언 11명', DATA.meta.date.replace(/-/g, '.') + ' 공식 랭킹 기준') +
      '<section class="filter-panel">' + seg('gender', [['all', '전체'], ['M', '남자'], ['W', '여자']], state.gender, '성별') +
      '<div class="chips" role="group" aria-label="목표">' + DATA.meta.goals.map(function (x) {
        return '<button class="chip' + (state.goal === x ? ' active' : '') + '" data-action="goal" data-v="' + x + '" aria-pressed="' + (state.goal === x) + '">' + x + '</button>';
      }).join('') + '</div></section><section class="grid">' + (list.map(cardHtml).join('') || '<div class="empty">조건에 맞는 챔피언이 없어요. 다른 목표를 골라 보세요.</div>') + '</section>' + footHtml() + '</main>';
  }
  function cardHtml(f) {
    return '<a class="fcard" href="#fighter-' + f.id + '"><div class="fcard-top">' + ccHtml(f) + '<span class="div">' + escHtml(f.division) + ' · ' + escHtml(f.weight) + '</span><span class="stars">난이도 ' + escHtml(f.stars) + '</span></div>' +
      '<h2 class="fname"><span class="en">' + escHtml(f.nameKo) + '</span><span class="ko">' + escHtml(f.nameEn) + '</span></h2><p class="tagline">' + escHtml(f.tagline) + '</p>' +
      '<div class="tags"><span class="tag rec">' + escHtml(f.badge) + '</span>' + (plan && plan.fid === f.id ? '<span class="tag goal">지금 하는 계획</span>' : '') + '</div></a>';
  }
  function footHtml() {
    return '<footer class="foot">UFC나 선수와 관계없는 비공식 앱이에요. 훈련 참고 자료이고 의학 조언이 아니에요.</footer>';
  }

  function fighterView(id, tab) {
    var f = FBY[id];
    if (!f) return '<main class="page"><div class="empty">챔피언을 찾을 수 없어요. <a class="btn ghost" href="#champions">선수 목록</a></div></main>';
    var body = { summary: tabSummary, day: tabDay, week: tabWeek, month: tabMonth, year: tabYear, injury: tabInjury }[tab](f);
    return '<main class="page wide"><a class="back" href="#champions">‹ 선수 목록</a><section class="hero">' +
      '<div class="hero-top"><span class="div-pill">' + escHtml(f.division) + ' · ' + escHtml(f.weight) + '</span><span class="stars">난이도 ' + escHtml(f.stars) + '</span></div>' +
      '<h1 class="hero-name">' + escHtml(f.nameKo) + ' <span>' + escHtml(f.nameEn) + '</span></h1><p class="hero-tag">' + escHtml(f.tagline) + '</p>' +
      (plan && plan.fid === id ? '<a class="btn primary" href="#today">오늘 운동 보기</a>' : '<button class="btn primary" data-action="start-with" data-v="' + id + '">내 수준으로 4주 시작</button>') +
      '<div class="legend"><span class="badge ok">확인됨</span> 공개 출처가 있는 사실 <span class="badge re">재구성</span> 그걸 바탕으로 만든 일정</div></section>' +
      '<nav class="tabs" aria-label="선수 자료">' + TABS.map(function (t) {
        return '<a class="tab' + (tab === t.id ? ' active' : '') + '"' + (tab === t.id ? ' aria-current="page"' : '') + ' href="#fighter-' + id + '-' + t.id + '">' + t.label + '</a>';
      }).join('') + '</nav>' + body + footHtml() + '</main>';
  }
  var PRO = '<p class="alert">프로 선수의 훈련이에요. 의료진과 전담 코치가 있는 환경이라, 그대로 따라 하면 다쳐요.</p>';

  function tabDay(f) {
    return PRO + '<section class="card"><h2 class="sec-title">' + f.sectionTitlesHtml['3'] + '</h2>' + blocksHtml(f.schedule, { tableOpts: { cls: 'schedule' } }) + '</section>';
  }
  function tabWeek(f) {
    var beg = state.mode === 'beginner', g = beg ? f.weeklyBeginner : f.weeklyModel, headers = g.table.headers.map(stripTags);
    return seg('mode', [['beginner', '일반인용'], ['model', '선수 훈련 구경']], state.mode, '일주일 보기') + (beg ? '' : PRO) +
      '<section class="card"><div class="subhead-plain">' + g.title.replace(/^\s*4-\d\.\s*/, '') + '</div><div class="week-list">' + g.table.rows.map(function (row) {
        return '<div class="day-row"><span class="dow">' + row[0] + '</span><div class="day-cols">' + row.slice(1).map(function (c, i) {
          var h = headers[i + 1] || '';
          if (/강도|부하/.test(h)) return '<div class="dcol"><span class="dlabel">' + escHtml(h) + '</span><span class="intensity ' + intensityClass(c) + '">' + c + '</span></div>';
          return beg ? '<ul class="plain">' + P.splitTasks(c).map(function (t) { return '<li>' + escHtml(P.readable(t.replace(/(\d+)R/g, '$1라운드'))) + '</li>'; }).join('') + '</ul>'
            : '<div class="dcol"><span class="dlabel">' + escHtml(h) + '</span><div class="dval">' + c + '</div></div>';
        }).join('') + '</div></div>';
      }).join('') + '</div>' + blocksHtml(g.extras) + '</section>';
  }
  function intensityClass(html) {
    var p = stripTags(html).trim();
    if (/고/.test(p) || /\b(9|10)\b/.test(p)) return 'hi';
    if (/저/.test(p) || /\b(1|2|3|4|5)\b/.test(p)) return 'lo';
    if (/중/.test(p)) return 'mid';
    var m = p.match(/\d+/);
    if (m) { var n = +m[0]; return n >= 8 ? 'hi' : n >= 6 ? 'mid' : 'lo'; }
    return 'mid';
  }

  function tabSummary(f) {
    return '<section class="card">' +
      '<h2 class="sec-title">프로필 &amp; 전투 스타일</h2>' +
      '<div class="kv-list">' +
        f.profile.map(function (p) {
          return '<div class="kv"><div class="kv-k">' + p.item + '</div><div class="kv-v"><div class="kv-val">' + p.value + '</div><div class="kv-basis">' + p.basis + '</div></div></div>';
        }).join('') +
      '</div>' +
    '</section>' +
    '<section class="card"><h2 class="sec-title">훈련 철학</h2>' + blocksHtml(f.philosophy) + '</section>' +
    '<section class="card"><h2 class="sec-title">핵심 훈련법 분석</h2>' + blocksHtml(f.analysis) + '</section>' +
    '<section class="card"><h2 class="sec-title">따라 할 때 핵심 5가지</h2>' +
      '<ol class="tips">' + f.tips.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ol>' +
    '</section>';
  }

  function tabMonth(f) {
    return '<section class="card">' +
      '<h2 class="sec-title">' + f.sectionTitlesHtml['5'] + '</h2>' +
      (f.monthly.table ? tableHtml(f.monthly.table, { cls: 'monthly' }) : '') +
      blocksHtml(f.monthly.extras) +
    '</section>';
  }

  function tabYear(f) {
    return '<section class="card">' +
      '<h2 class="sec-title">' + f.sectionTitlesHtml['6'] + '</h2>' +
      (f.yearly.table ? tableHtml(f.yearly.table, { cls: 'yearly' }) : '') +
      blocksHtml(f.yearly.extras) +
    '</section>';
  }

  function tabInjury(f) {
    return '<section class="card">' +
      '<h2 class="sec-title">' + f.sectionTitlesHtml['7'] + '</h2>' +
      blocksHtml(f.injuries) +
    '</section>' +
    '<section class="card">' +
      '<h2 class="sec-title">' + f.sectionTitlesHtml['9'] + '</h2>' +
      tableHtml({ headers: ['내용', '출처', '구분'], rows: f.sources }, { badgeCol: 2, cls: 'sources' }) +
    '</section>' +
    '<section class="card">' +
      '<h2 class="sec-title">표기 규칙</h2>' +
      '<p class="para"><span class="badge ok">확인됨</span> 공개 보도·본인/코치 발언으로 확인된 사실 · <span class="badge re">재구성</span> 확인된 사실을 바탕으로 일반인이 따라 할 수 있게 체계화한 루틴(선수의 실제 프로그램 그대로가 아님)</p>' +
      '<p class="para muted">안전 고지는 <button class="link-btn" data-action="open-guide" data-scroll="7">가이드·안전</button>에서 확인하세요.</p>' +
    '</section>';
  }


  /* ---------------- 안전·안내 ---------------- */
  function guideView() {
    var R = DATA.readme, order = ['7', '5', '4', '3', '1', '6'];
    return '<main class="page wide">' + headHtml('안전과 안내', '시작하기 전에 안전 고지만은 꼭 읽어 주세요') +
      order.map(function (k) {
        var sec = R.sections[k];
        return '<section class="card" id="sec' + k + '"><h2 class="sec-title">' + escHtml(sec.title) + '</h2>' +
          (k === '4' ? '<p class="para">아래 순서는 <a href="#today">오늘 화면</a>이 대신 계산해 줘요.</p>' : '') +
          blocksHtml(sec.blocks, { tableOpts: { cls: k === '6' ? 'sources' : '' } }) + '</section>';
      }).join('') +
      '<section class="card"><h2 class="sec-title">비공식 앱이에요</h2><p class="para">UFC, 선수, 체육관이 만들거나 승인한 앱이 아니에요. 선수 이름은 누구의 훈련인지 설명하려고만 썼고, 로고와 사진은 쓰지 않아요.</p></section>' +
      '<section class="card"><h2 class="sec-title">홈 화면에 추가하기</h2><p class="para">안드로이드 크롬은 오른쪽 위 ⋮에서 <b>홈 화면에 추가</b>, 아이폰 사파리는 공유 버튼에서 <b>홈 화면에 추가</b>를 누르세요. 한 번 열어 두면 인터넷이 없어도 열려요.</p></section></main>';
  }

  /* ---------------- 타이머 ---------------- */
  var cfg = LS.get('ufc.timerCfg', null) || { rounds: 3, work: 180, rest: 60 };
  var T = LS.get('ufc.timer', null); // { c, name, t0, paused } — 지난 시간으로 계산하므로 화면을 옮기거나 새로 고쳐도 이어진다
  if (!T || !T.c || !(T.c.rounds > 0) || !(T.c.work > 0)) T = null;
  var full = false, tick = null, lastSeg = -1, ctx = null, bells = [], wake = null;
  var PHASE = { prep: '준비', work: '운동', rest: '휴식', done: '끝' };
  function fmt(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  function elapsed() { return T.paused != null ? T.paused : (Date.now() - T.t0) / 1000; }

  function timerView() {
    var steps = [['rounds', '라운드', 1, 1, 20, function (v) { return v + '번'; }], ['work', '한 라운드', 30, 20, 3600, fmt], ['rest', '쉬는 시간', 10, 0, 600, fmt]];
    return '<main class="page">' + headHtml('라운드 타이머', '화면을 옮겨도 계속 가요') +
      '<section class="card"><div class="chips">' + [[3, 120, 60, '처음 2분 × 3'], [3, 180, 60, '3분 × 3'], [5, 180, 60, '3분 × 5'], [5, 300, 60, '5분 × 5']].map(function (p) {
        var on = cfg.rounds === p[0] && cfg.work === p[1] && cfg.rest === p[2];
        return '<button class="chip' + (on ? ' active' : '') + '" data-action="preset" data-v="' + p.slice(0, 3) + '" aria-pressed="' + on + '">' + p[3] + '</button>';
      }).join('') + '</div>' + steps.map(function (s) {
        return '<div class="step"><span>' + s[1] + '</span><button class="icon-btn" data-action="step" data-k="' + s[0] + '" data-v="' + -s[2] + '" aria-label="' + s[1] + ' 줄이기">−</button><b>' + s[5](cfg[s[0]]) + '</b><button class="icon-btn" data-action="step" data-k="' + s[0] + '" data-v="' + s[2] + '" aria-label="' + s[1] + ' 늘리기">+</button></div>';
      }).join('') + '<button class="btn primary big" data-action="timer-start">시작</button><p class="hint">10초 준비한 뒤 종이 울리고, 라운드가 끝나기 10초 전에 한 번 더 알려 줘요. 켜져 있는 동안 화면이 꺼지지 않게 해요. 폰이 무음이면 소리가 안 날 수 있어요.</p></section></main>';
  }
  function step(k, v) {
    var lim = { rounds: [1, 20], work: [20, 3600], rest: [0, 600] }[k], x = cfg[k] + v;
    if (k === 'work' && cfg.work < 60 && v > 0) x = Math.min(60, cfg.work + 10);
    if (k === 'work' && cfg.work <= 60 && v < 0) x = cfg.work - 10;
    cfg[k] = Math.min(lim[1], Math.max(lim[0], x)); LS.set('ufc.timerCfg', cfg); render();
  }

  function startTimer(c, name) {
    T = { c: { rounds: c.rounds, work: c.work, rest: c.rest, prep: 10 }, name: name || '', t0: Date.now(), paused: null };
    full = true; lastSeg = 0; run();
    var b = $('timer').querySelector('[data-action="t-pause"]'); if (b) b.focus();
  }
  function run() {
    LS.set('ufc.timer', T); audio(); ringPlan(); keepAwake();
    clearInterval(tick); tick = setInterval(paintTimer, 200); paintTimer();
  }
  function pauseTimer() { T.paused = elapsed(); LS.set('ufc.timer', T); quiet(); clearInterval(tick); letSleep(); paintTimer(); }
  function resumeTimer() { T.t0 = Date.now() - T.paused * 1000; T.paused = null; run(); }
  function skipTimer() {
    var to = P.timerAt(T.c, elapsed()).to;
    if (T.paused != null) T.paused = to; else T.t0 = Date.now() - to * 1000;
    if (T.paused != null) { LS.set('ufc.timer', T); paintTimer(); } else run();
  }
  function stopTimer() { T = null; full = false; LS.del('ufc.timer'); quiet(); clearInterval(tick); letSleep(); paintTimer(); }

  function paintTimer() {
    var el = $('timer');
    document.body.classList.toggle('has-timer', !!T && !full);
    if (!T) { el.innerHTML = ''; el.className = ''; return; }
    var a = P.timerAt(T.c, elapsed()), paused = T.paused != null;
    if (a.i !== lastSeg) { if (lastSeg >= 0 && !paused && navigator.vibrate) navigator.vibrate(a.phase === 'work' ? 400 : [200, 100, 200]); lastSeg = a.i; }
    if (a.phase === 'done' && tick) { clearInterval(tick); tick = null; letSleep(); }
    var sig = [full, a.phase, a.round, paused].join();
    if (el.dataset.sig !== sig || !el.innerHTML) { // 누르는 도중 단추가 바뀌지 않도록, 상태가 바뀔 때만 새로 그린다
      var had = el.contains(document.activeElement) && document.activeElement.dataset.action;
      el.dataset.sig = sig;
      el.className = (full ? 'full ' : 'mini ') + a.phase;
      var label = PHASE[a.phase] + (a.phase === 'done' || a.phase === 'prep' ? '' : ' ' + a.round + '/' + T.c.rounds);
      var btn = a.phase === 'done' ? '<button class="btn primary" data-action="t-again">다시</button>' : '<button class="btn primary" data-action="' + (paused ? 't-resume' : 't-pause') + '">' + (paused ? '계속' : '멈춤') + '</button>';
      el.innerHTML = full
        ? '<div role="dialog" aria-modal="true" aria-label="라운드 타이머"><button class="btn ghost" data-action="t-min">작게 보기</button><p class="tname">' + escHtml(T.name) + '</p><p class="tphase" role="status">' + label + '</p><p class="tnum" id="tnum"></p><div class="tbar"><i id="tbar"></i></div><div class="actions">' + btn +
          (a.phase === 'done' ? '' : '<button class="btn ghost" data-action="t-skip">다음으로</button>') + '<button class="btn ghost" data-action="t-stop">' + (a.phase === 'done' ? '닫기' : '그만하기') + '</button></div></div>'
        : '<button class="mbody" data-action="t-max" aria-label="타이머 크게 보기"><span>' + label + (paused ? ' · 멈춤' : '') + '</span><b id="tnum"></b></button>' + btn + '<button class="btn ghost" data-action="t-stop">끝내기</button>';
      if (had) { var again = el.querySelector('[data-action="' + had + '"]') || el.querySelector('.btn.primary'); if (again) again.focus(); }
    }
    $('tnum').textContent = a.phase === 'done' ? '0:00' : fmt(a.left);
    if ($('tbar')) $('tbar').style.width = (1 - a.left / a.len) * 100 + '%';
  }

  /* 종소리는 남은 구간 전체를 미리 예약해, 화면이 바빠도 제때 울린다 */
  function audio() {
    try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); } catch (e) { ctx = null; }
  }
  function beep(at, freq, dur) {
    var t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = freq; o.type = 'triangle';
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + dur + 0.05); bells.push(o);
  }
  function quiet() { bells.forEach(function (o) { try { o.stop(); } catch (e) {} }); bells = []; }
  function ringPlan() {
    quiet(); if (!ctx) return;
    var e = elapsed();
    P.segments(T.c).forEach(function (s, i, all) {
      var at = s.to - e; if (at <= 0) return;
      var next = all[i + 1];
      if (!next) { beep(at, 880, 0.5); beep(at + 0.6, 880, 0.5); beep(at + 1.2, 880, 0.9); }
      else if (next.phase === 'work') beep(at, 880, 0.9);
      else { beep(at, 520, 0.5); beep(at + 0.6, 520, 0.7); }
      if (s.phase === 'work' && s.to - s.from >= 30 && at > 10) beep(at - 10, 1200, 0.15);
      if (s.phase !== 'work') [3, 2, 1].forEach(function (n) { if (at > n) beep(at - n, 700, 0.1); });
    });
  }
  function keepAwake() {
    if (!navigator.wakeLock || document.hidden) return;
    navigator.wakeLock.request('screen').then(function (w) { if (T && T.paused == null && P.timerAt(T.c, elapsed()).phase !== 'done') { letSleep(); wake = w; } else w.release(); }).catch(function () {});
  }
  function letSleep() { if (wake) { wake.release().catch(function () {}); wake = null; } }

  /* ---------------- 누르기 ---------------- */
  function toggleDay(i) {
    var f = form(), at = f.days.indexOf(i), max = maxDays(f.fid), msg = '';
    if (at >= 0) { if (f.days.length > 2) f.days.splice(at, 1); else msg = '일주일에 이틀은 골라야 계획을 짤 수 있어요.'; }
    else if (f.days.length < max) f.days.push(i);
    else msg = '이 선수의 일반인용 훈련은 일주일에 ' + max + '일까지예요. 다른 날을 먼저 빼 주세요.';
    f.days.sort(); render(); $('day-hint').textContent = msg;
  }
  function pickFighter(id) { var f = form(); f.fid = id; if (f.days.length > maxDays(id)) f.days = defaultDays(id); }

  var ACT = {
    'f-goal': function (v) { var f = form(); f.goal = v; if (FBY[f.fid].goals.indexOf(v) < 0) pickFighter(byGoal(v)[0].id); render(); },
    'f-fid': function (v) { pickFighter(v); render(); },
    'f-level': function (v) { form().level = +v; render(); },
    'f-day': function (v) { toggleDay(+v); },
    'f-gear': function (v) { form().gear = v; render(); },
    'f-partner': function (v) { form().partner = v === '1'; render(); },
    'f-save': function () {
      var f = form();
      plan = { id: 'p' + Date.now(), fid: f.fid, level: f.level, days: f.days, gear: f.gear, partner: f.partner };
      LS.set('ufc.plan', plan); state.form = null; state.force = false; state.open = {}; go('today');
    },
    'start-with': function (v) { state.form = null; pickFighter(v); form().days = defaultDays(v); form().goal = FBY[v].goals.filter(function (g) { return GOALS.indexOf(g) >= 0; })[0] || GOALS[0]; go('plan'); },
    force: function () { state.force = true; render(true); },
    how: function (v, el) { var i = el.dataset.i, box = el.closest('li').querySelector('.how'); state.open[i] = box.hidden; box.hidden = !box.hidden; el.setAttribute('aria-expanded', !box.hidden); },
    'task-timer': function (v, el) { var t = P.session(FBY[plan.fid], plan, log).tasks[el.dataset.i]; startTimer(t.timer, t.text); },
    rpe: function (v) {
      var d = getDraft(P.session(FBY[plan.fid], plan, log).n); d.rpe = +v; saveDraft();
      document.querySelectorAll('.rpe-btn').forEach(function (b) { var on = b.dataset.v === v; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
      $('rpe-word').textContent = rpeWord(d.rpe); $('finish-hint').textContent = '';
    },
    finish: function () { finish(false); }, late: function () { finish(true); },
    drop: function () { draft = null; LS.del('ufc.draft'); render(true); },
    gender: function (v) { state.gender = v; render(); },
    goal: function (v) { state.goal = v; render(); },
    mode: function (v) { state.mode = v; render(); },
    month: function (v) { var m = state.month || new Date(); state.month = new Date(m.getFullYear(), m.getMonth() + +v, 1); render(); },
    del: function (v) { if (state.del !== v) { state.del = v; render(); return; } log = log.filter(function (e) { return e.id !== v; }); state.del = null; saveLog(); render(); },
    all: function () { state.all = true; render(); },
    'export': exportLog, 'import': importLog,
    'open-guide': function (v, el) { go('guide' + (el.dataset.scroll ? '-' + el.dataset.scroll : '')); },
    preset: function (v) { var p = v.split(','); cfg = { rounds: +p[0], work: +p[1], rest: +p[2] }; LS.set('ufc.timerCfg', cfg); render(); },
    step: function (v, el) { step(el.dataset.k, +v); },
    'timer-start': function () { startTimer(cfg, ''); },
    't-pause': pauseTimer, 't-resume': resumeTimer, 't-skip': skipTimer, 't-stop': stopTimer,
    't-again': function () { startTimer(T.c, T.name); },
    't-min': function () { full = false; paintTimer(); }, 't-max': function () { full = true; paintTimer(); }
  };
  document.addEventListener('click', function (e) {
    if (T && T.paused == null && !ctx) { audio(); ringPlan(); } // 새로 고친 뒤에는 한 번 눌러야 소리를 낼 수 있다
    var el = e.target.closest('[data-action]');
    if (el && ACT[el.dataset.action]) {
      var focus = el.dataset.action, v = el.dataset.v, k = el.dataset.k;
      ACT[focus](v, el);
      if (!document.contains(el)) { // 다시 그린 뒤에도 키보드 위치를 지킨다
        var same = document.querySelectorAll('#app [data-action="' + focus + '"]');
        for (var i = 0; i < same.length; i++) if (same[i].dataset.v === v && same[i].dataset.k === k) { same[i].focus({ preventScroll: true }); break; }
      }
    }
  });
  document.addEventListener('keydown', function (e) {
    if (!T || !full) return;
    if (e.key === 'Escape') ACT['t-min']();
    if (e.key === 'Tab') { // 큰 타이머가 떠 있는 동안 뒤 화면으로 넘어가지 않게 한다
      var b = $('timer').querySelectorAll('button'), last = b[b.length - 1];
      if (e.shiftKey ? document.activeElement === b[0] : document.activeElement === last) { e.preventDefault(); (e.shiftKey ? last : b[0]).focus(); }
    }
  });
  document.addEventListener('change', function (e) {
    var el = e.target; if (!plan || !(el.dataset.i || el.id === 'pain')) return;
    var s = P.session(FBY[plan.fid], plan, log), d = getDraft(s.n);
    if (el.id === 'pain') d.pain = el.checked;
    else {
      if (el.checked) d.done[el.dataset.i] = true; else delete d.done[el.dataset.i];
      el.closest('li').classList.toggle('done', el.checked);
      var n = Object.keys(d.done).length; $('bar').setAttribute('aria-valuenow', n); $('bar').firstChild.style.width = n / s.tasks.length * 100 + '%';
    }
    saveDraft();
  });
  document.addEventListener('input', function (e) {
    if (e.target.id !== 'note') return;
    getDraft(P.session(FBY[plan.fid], plan, log).n).note = e.target.value; saveDraft();
  });
  window.addEventListener('hashchange', function () { full = false; state.del = null; if (parseRoute().view !== 'plan') state.form = null; render(true); });

  var shownDate = P.key(new Date());
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return;
    if (T && T.paused == null && P.timerAt(T.c, elapsed()).phase !== 'done') { keepAwake(); if (ctx && ctx.state !== 'running') { audio(); ringPlan(); } }
    if (shownDate !== P.key(new Date())) { shownDate = P.key(new Date()); state.force = false; render(); } // 켜 둔 채 날이 바뀐 경우
    else paintTimer();
  });

  /* ---------------- 시작 ---------------- */
  if (T && T.paused == null) {
    lastSeg = P.timerAt(T.c, elapsed()).i;
    if (P.timerAt(T.c, elapsed()).phase === 'done') { T = null; LS.del('ufc.timer'); } else { tick = setInterval(paintTimer, 200); keepAwake(); }
  }
  render(false);

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
})();

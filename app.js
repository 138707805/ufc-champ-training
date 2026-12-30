/* UFC 챔피언 훈련 프로그램 — PWA app (vanilla JS, no build step) */
(function () {
  'use strict';

  var DATA = window.UFC_DATA;
  var FIGHTERS = DATA.fighters;
  var FBY = {};
  FIGHTERS.forEach(function (f) { FBY[f.id] = f; });

  var DAYS = ['월', '화', '수', '목', '금', '토', '일'];
  var TABS = [
    { id: 'summary', label: '요약·스타일' },
    { id: 'day', label: '하루 시간표' },
    { id: 'week', label: '주별(7일)' },
    { id: 'month', label: '월별(4주)' },
    { id: 'year', label: '연별(12개월)' },
    { id: 'injury', label: '부상·출처' }
  ];

  /* ---------------- storage helpers ---------------- */
  var LS = {
    get: function (k, d) {
      try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; }
    },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };

  /* ---------------- date helpers ---------------- */
  function pad(n) { return String(n).padStart(2, '0'); }
  function dateKey(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function weekKey(d) {
    d = d || new Date();
    var t = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    var dow = (t.getDay() + 6) % 7;
    t.setDate(t.getDate() - dow);
    return dateKey(t);
  }
  function todayIdx() { return (new Date().getDay() + 6) % 7; }
  function todayLabel() {
    var d = new Date();
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + DAYS[todayIdx()] + '요일';
  }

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

  /* ---------------- main champion ---------------- */
  function getMainId() { var v = LS.get('ufc.main', null); return (v && FBY[v]) ? v : null; }
  function setMain(id) {
    if (getMainId() === id) LS.del('ufc.main');
    else LS.set('ufc.main', id);
  }

  /* ---------------- routing ---------------- */
  var state = {
    view: 'home',
    fighterId: null,
    tab: 'summary',
    scrollTo: null,
    home: { gender: 'all', goal: '전체' },
    inAppNav: false
  };

  function parseRoute() {
    var p = location.pathname.replace(/\/+$/, '');
    if (!p) p = '/';
    var q = new URLSearchParams(location.search);
    if (p.indexOf('/fighter/') === 0) {
      var id = decodeURIComponent(p.split('/')[2] || '');
      var tab = q.get('tab') || 'summary';
      if (!TABS.some(function (t) { return t.id === tab; })) tab = 'summary';
      return { view: 'fighter', fighterId: id, tab: tab };
    }
    if (p === '/guide') {
      return { view: 'guide', scrollTo: (location.hash || '').replace('#sec', '') || null };
    }
    return { view: 'home' };
  }

  function navigate(path, opts) {
    opts = opts || {};
    if (opts.replace) history.replaceState({ ufc: true }, '', path);
    else { history.pushState({ ufc: true }, '', path); state.inAppNav = true; }
    render({ scroll: true });
  }

  function render(opts) {
    opts = opts || {};
    var r = parseRoute();
    state.view = r.view;
    state.fighterId = r.fighterId || null;
    state.tab = r.tab || 'summary';
    state.scrollTo = r.scrollTo || null;

    if (state.view === 'fighter') renderFighter(state.fighterId, state.tab, opts);
    else if (state.view === 'guide') renderGuide(state.scrollTo);
    else renderHome(opts);
  }

  /* ---------------- topbar ---------------- */
  function topbarHtml() {
    return '<header class="topbar">' +
      '<a class="brand" href="/" data-action="go-home">' +
        '<img class="logo" src="/icons/icon-192.png" alt="" width="40" height="40">' +
        '<span class="brand-text"><strong>UFC 챔피언 훈련</strong><small>현역 11명에게 배우는 훈련법</small></span>' +
      '</a>' +
      '<button class="guide-link" data-action="open-guide">가이드·안전</button>' +
      '</header>';
  }

  /* ---------------- HOME ---------------- */
  function renderHome(opts) {
    opts = opts || {};
    var mainId = getMainId();
    var main = mainId ? FBY[mainId] : null;
    var g = state.home.gender, goal = state.home.goal;
    var list = FIGHTERS.filter(function (f) {
      if (g !== 'all' && f.gender !== g) return false;
      if (goal !== '전체' && f.goals.indexOf(goal) === -1) return false;
      return true;
    });
    var mCount = FIGHTERS.filter(function (f) { return f.gender === 'M'; }).length;
    var wCount = FIGHTERS.filter(function (f) { return f.gender === 'W'; }).length;

    var html = topbarHtml() + '<main class="home">';
    if (main) html += pinnedHtml(main);

    html += '<section class="filter-panel">' +
      '<div class="seg" role="group" aria-label="성별 필터">' +
        segBtn('filter-gender', 'gender', 'all', '전체 ' + FIGHTERS.length, g === 'all') +
        segBtn('filter-gender', 'gender', 'M', '남자 ' + mCount, g === 'M') +
        segBtn('filter-gender', 'gender', 'W', '여자 ' + wCount, g === 'W') +
      '</div>' +
      '<div class="chips" role="group" aria-label="목표 필터">' +
        DATA.meta.goals.map(function (x) {
          return '<button class="chip ' + (goal === x ? 'active' : '') + '" data-action="filter-goal" data-goal="' + escHtml(x) + '">' + (x === '전체' ? '전체 목표' : escHtml(x)) + '</button>';
        }).join('') +
      '</div>' +
      '<div class="result-count"><strong>' + list.length + '명</strong> 표시 중 · 카드를 누르면 훈련 프로그램이 열립니다</div>' +
    '</section>';

    html += '<section class="grid" id="fighter-grid">';
    if (list.length) html += list.map(function (f) { return fighterCardHtml(f, mainId === f.id); }).join('');
    else html += '<div class="empty">조건에 맞는 챔피언이 없습니다. 다른 목표를 선택해 보세요.</div>';
    html += '</section>';

    html += '<section class="home-extra">' +
      '<button class="extra-card" data-action="open-guide" data-scroll="4"><strong>처음 시작하는 8주 사용법</strong><span>1주차 챔피언 한 명 → 4주 블록 반복 → RPE 기록 → 6주차 디로드</span></button>' +
      '<button class="extra-card" data-action="open-guide" data-scroll="5"><strong>확인된 것 vs 재구성</strong><span>[확인됨] 공개 출처 사실 · [재구성] 일반인용으로 체계화한 루틴</span></button>' +
      '<button class="extra-card warn" data-action="open-guide" data-scroll="7"><strong>안전 고지</strong><span>하드 스파링 주 1회 이내 · 감량 주 0.5~1kg · 의학적 조언 아님</span></button>' +
      '<div class="extra-card static"><strong>📲 홈 화면에 앱으로 설치</strong><span>안드로이드 크롬: 오른쪽 위 ⋮ → <b>홈 화면에 추가</b> · 아이폰 사파리: 공유 → 홈 화면에 추가</span></div>' +
    '</section>';

    html += '<footer class="foot">기준일 2026-12-30 · 챔피언 명단 출처 ufc.com/rankings · 훈련 참고자료(의학 조언 아님) · 오프라인에서도 열립니다</footer>';
    html += '</main>';

    document.getElementById('app').innerHTML = html;
    if (opts.scroll) window.scrollTo(0, 0);
  }

  function segBtn(action, key, value, label, active) {
    return '<button class="seg-btn ' + (active ? 'active' : '') + '" data-action="' + action + '" data-' + key + '="' + value + '" aria-pressed="' + active + '">' + escHtml(label) + '</button>';
  }

  function pinnedHtml(f) {
    return '<section class="pinned">' +
      '<div class="pinned-tag">📌 내 메인 챔피언</div>' +
      '<div class="pinned-body">' +
        '<div class="pinned-info">' +
          '<div class="pinned-name">' + ccHtml(f) + ' ' + escHtml(f.nameEn) + ' <small>' + escHtml(f.nameKo) + '</small></div>' +
          '<div class="pinned-sub">' + escHtml(f.division) + ' · ' + escHtml(f.tagline) + '</div>' +
        '</div>' +
        '<div class="pinned-actions">' +
          '<button class="btn primary" data-action="open-today" data-id="' + f.id + '">오늘 루틴 보기</button>' +
          '<button class="btn ghost" data-action="toggle-main" data-id="' + f.id + '">해제</button>' +
        '</div>' +
      '</div>' +
    '</section>';
  }

  function fighterCardHtml(f, isMain) {
    return '<article class="fcard ' + (isMain ? 'is-main' : '') + '" data-action="open-fighter" data-id="' + f.id + '" tabindex="0" role="button" aria-label="' + escHtml(f.nameEn) + ' 훈련 프로그램 보기">' +
      '<div class="fcard-top">' +
        ccHtml(f) +
        '<span class="div">' + escHtml(f.division) + ' · ' + escHtml(f.weight) + '</span>' +
        '<span class="stars" title="일반인 난이도 ' + escHtml(f.stars) + '">' + escHtml(f.stars) + '</span>' +
      '</div>' +
      '<h2 class="fname"><span class="en">' + escHtml(f.nameEn) + '</span><span class="ko">' + escHtml(f.nameKo) + '</span></h2>' +
      '<p class="tagline">' + escHtml(f.tagline) + '</p>' +
      '<div class="tags">' +
        '<span class="tag rec">' + escHtml(f.badge) + '</span>' +
        f.goals.map(function (x) { return '<span class="tag goal">' + escHtml(x) + '</span>'; }).join('') +
      '</div>' +
      '<div class="fcard-meta">' +
        '<span>하루 ' + escHtml(f.sessions) + '세션</span>' +
        '<span>스파링 ' + escHtml(f.sparring) + '</span>' +
        '<span>S&amp;C ' + escHtml(f.snc) + '</span>' +
      '</div>' +
      '<div class="fcard-foot">' +
        '<span class="diff">난이도 ' + escHtml(f.stars) + '</span>' +
        '<button class="main-btn ' + (isMain ? 'on' : '') + '" data-action="toggle-main" data-id="' + f.id + '" aria-pressed="' + isMain + '">' + (isMain ? '★ 내 메인 챔피언' : '☆ 내 메인 챔피언 지정') + '</button>' +
      '</div>' +
    '</article>';
  }

  /* ---------------- FIGHTER DETAIL ---------------- */
  var currentFighterId = null;

  function renderFighter(id, tab, opts) {
    opts = opts || {};
    var f = FBY[id];
    if (!f) { renderNotFound(); return; }
    currentFighterId = id;
    var isMain = getMainId() === id;
    var y = window.scrollY || 0;

    var html = '<header class="dhead">' +
      '<button class="icon-btn back" data-action="go-home" aria-label="뒤로 가기">←</button>' +
      '<div class="dhead-title">' + ccHtml(f) + '<span>' + escHtml(f.nameEn) + '</span></div>' +
      '<button class="main-btn small ' + (isMain ? 'on' : '') + '" data-action="toggle-main" data-id="' + id + '" aria-pressed="' + isMain + '">' + (isMain ? '★ 메인' : '☆ 메인 지정') + '</button>' +
    '</header>' +
    '<main class="detail">' + heroHtml(f) +
      '<nav class="tabs" role="tablist" aria-label="훈련 프로그램 탭">' +
        TABS.map(function (t) {
          return '<button class="tab ' + (tab === t.id ? 'active' : '') + '" role="tab" aria-selected="' + (tab === t.id) + '" data-action="switch-tab" data-tab="' + t.id + '">' + t.label + '</button>';
        }).join('') +
      '</nav>' +
      '<section class="tabbody" id="tabbody">' + tabBodyHtml(f, tab) + '</section>' +
      '<footer class="foot">기준일 2026-12-30 · ' + escHtml(f.nameEn) + ' 원문 내용을 그대로 옮긴 훈련 참고자료(의학 조언 아님)</footer>' +
    '</main>';

    document.getElementById('app').innerHTML = html;

    if (tab === 'day') paintTimer();
    else pauseTimer();

    if (opts.preserveScroll) window.scrollTo(0, y);
    else if (opts.scroll) window.scrollTo(0, 0);
  }

  function heroHtml(f) {
    return '<section class="hero">' +
      '<div class="hero-top"><span class="div-pill">' + escHtml(f.division) + ' · ' + escHtml(f.weight) + '</span><span class="stars">' + escHtml(f.stars) + '</span></div>' +
      '<h1 class="hero-name">' + escHtml(f.nameEn) + ' <span>' + escHtml(f.nameKo) + '</span></h1>' +
      '<p class="hero-tag">' + escHtml(f.tagline) + '</p>' +
      '<div class="stat-row">' +
        '<div class="stat"><span>하루 세션</span><strong>' + escHtml(f.sessions) + '</strong></div>' +
        '<div class="stat"><span>스파링</span><strong>' + escHtml(f.sparring) + '</strong></div>' +
        '<div class="stat"><span>S&amp;C</span><strong>' + escHtml(f.snc) + '</strong></div>' +
        '<div class="stat"><span>주기화</span><strong>' + escHtml(f.period) + '</strong></div>' +
      '</div>' +
      '<div class="hero-intro">' + blocksHtml(f.intro) + '</div>' +
      '<div class="legend"><span class="badge ok">확인됨</span> 공개 출처로 확인된 사실 <span class="badge re">재구성</span> 확인된 사실을 일반인용으로 체계화한 루틴</div>' +
    '</section>';
  }

  function tabBodyHtml(f, tab) {
    if (tab === 'day') return tabDay(f);
    if (tab === 'week') return tabWeek(f);
    if (tab === 'month') return tabMonth(f);
    if (tab === 'year') return tabYear(f);
    if (tab === 'injury') return tabInjury(f);
    return tabSummary(f);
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

  /* ---------------- DAY TAB + TIMER ---------------- */
  function tabDay(f) {
    return timerHtml() +
      '<section class="card">' +
      '<h2 class="sec-title">' + f.sectionTitlesHtml['3'] + '</h2>' +
      blocksHtml(f.schedule, { tableOpts: { cls: 'schedule' } }) +
      '</section>';
  }

  var timer = {
    phase: 'idle', round: 1, roundLen: 180, restLen: 60, rounds: 5,
    remain: 180, endAt: 0, running: false, intervalId: null
  };

  function timerHtml() {
    return '<section class="card timer-card" id="timer-card">' +
      '<div class="timer-head"><h2 class="sec-title">라운드 타이머</h2><span class="timer-sub">라운드 · 휴식 스톱워치</span></div>' +
      '<div class="timer-presets">' +
        '<button class="chip" data-action="timer-preset" data-round="180" data-rest="60" data-rounds="5">3분 · 1분 × 5R</button>' +
        '<button class="chip" data-action="timer-preset" data-round="300" data-rest="60" data-rounds="5">5분 · 1분 × 5R</button>' +
        '<button class="chip" data-action="timer-preset" data-round="180" data-rest="30" data-rounds="8">3분 · 30초 × 8R</button>' +
      '</div>' +
      '<div class="timer-display">' +
        '<div class="timer-phase" id="timer-phase">대기</div>' +
        '<div class="timer-time" id="timer-time">03:00</div>' +
        '<div class="timer-round" id="timer-round">라운드 1 / 5</div>' +
      '</div>' +
      '<div class="timer-controls">' +
        '<button class="btn primary" data-action="timer-toggle" id="timer-toggle">시작</button>' +
        '<button class="btn ghost" data-action="timer-reset">리셋</button>' +
      '</div>' +
    '</section>';
  }

  var audioCtx = null;
  function ensureBeepCtx() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();
    } catch (e) {}
  }
  function beep(freq, dur, delay) {
    if (!audioCtx) return;
    try {
      dur = dur || 0.18; delay = delay || 0;
      var t = audioCtx.currentTime + delay / 1000;
      var o = audioCtx.createOscillator(), gn = audioCtx.createGain();
      o.type = 'sine'; o.frequency.value = freq;
      gn.gain.setValueAtTime(0.0001, t);
      gn.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
      gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(gn); gn.connect(audioCtx.destination);
      o.start(t); o.stop(t + dur + 0.03);
    } catch (e) {}
  }
  function fmtTime(sec) {
    sec = Math.max(0, Math.ceil(sec));
    return pad(Math.floor(sec / 60)) + ':' + pad(sec % 60);
  }
  function pauseTimer() {
    if (timer.running) {
      timer.remain = Math.max(0, (timer.endAt - Date.now()) / 1000);
      timer.running = false;
      if (timer.intervalId) { clearInterval(timer.intervalId); timer.intervalId = null; }
    }
  }
  function timerReset() {
    pauseTimer();
    timer.phase = 'idle'; timer.round = 1; timer.remain = timer.roundLen;
    paintTimer();
  }
  function timerToggle() {
    if (timer.running) { pauseTimer(); paintTimer(); return; }
    if (timer.phase === 'done') { timer.phase = 'idle'; timer.round = 1; timer.remain = timer.roundLen; }
    if (timer.phase === 'idle') { timer.phase = 'round'; timer.round = 1; timer.remain = timer.roundLen; }
    timer.endAt = Date.now() + timer.remain * 1000;
    timer.running = true;
    ensureBeepCtx();
    if (timer.intervalId) clearInterval(timer.intervalId);
    timer.intervalId = setInterval(timerTick, 200);
    paintTimer();
  }
  function timerTick() {
    if (!timer.running) return;
    timer.remain = (timer.endAt - Date.now()) / 1000;
    if (timer.remain <= 0) {
      if (timer.phase === 'round') {
        if (timer.round < timer.rounds) {
          timer.phase = 'rest'; timer.remain = timer.restLen; beep(440);
        } else {
          timer.phase = 'done'; timer.remain = 0; timer.running = false;
          clearInterval(timer.intervalId); timer.intervalId = null;
          beep(880); beep(880, 0.25, 220);
        }
      } else if (timer.phase === 'rest') {
        timer.round += 1; timer.phase = 'round'; timer.remain = timer.roundLen; beep(880);
      }
      timer.endAt = Date.now() + timer.remain * 1000;
    }
    paintTimer();
  }
  function paintTimer() {
    var phaseEl = document.getElementById('timer-phase');
    if (!phaseEl) return;
    var timeEl = document.getElementById('timer-time');
    var roundEl = document.getElementById('timer-round');
    var btn = document.getElementById('timer-toggle');
    var cur = timer.running ? Math.max(0, (timer.endAt - Date.now()) / 1000) : timer.remain;
    timeEl.textContent = fmtTime(timer.phase === 'idle' ? timer.roundLen : cur);
    roundEl.textContent = '라운드 ' + timer.round + ' / ' + timer.rounds;
    phaseEl.textContent = timer.phase === 'idle' ? '대기' : timer.phase === 'round' ? '라운드' : timer.phase === 'rest' ? '휴식' : '완료';
    phaseEl.className = 'timer-phase ' + timer.phase;
    btn.textContent = timer.running ? '일시정지' : (timer.phase === 'done' ? '다시 시작' : '시작');
    var chips = document.querySelectorAll('.timer-presets .chip');
    Array.prototype.forEach.call(chips, function (c) {
      var on = +c.dataset.round === timer.roundLen && +c.dataset.rest === timer.restLen && +c.dataset.rounds === timer.rounds;
      c.classList.toggle('active', on);
    });
  }
  function setTimerPreset(roundLen, restLen, rounds) {
    pauseTimer();
    timer.roundLen = roundLen; timer.restLen = restLen; timer.rounds = rounds;
    timer.phase = 'idle'; timer.round = 1; timer.remain = roundLen;
    paintTimer();
  }

  /* ---------------- WEEK TAB ---------------- */
  function weekStoreKey(fid, mode) { return 'ufc.week.' + fid + '.' + mode + '.' + weekKey(); }
  function todayStoreKey(fid, mode) { return 'ufc.today.' + fid + '.' + mode + '.' + dateKey(); }
  function getDayDone(fid, mode, dayIdx) { return !!LS.get(weekStoreKey(fid, mode), {})[dayIdx]; }
  function setDayDone(fid, mode, dayIdx, val) {
    var k = weekStoreKey(fid, mode), s = LS.get(k, {});
    if (val) s[dayIdx] = true; else delete s[dayIdx];
    LS.set(k, s);
  }
  function getTodayTasksDone(fid, mode) { return LS.get(todayStoreKey(fid, mode), {}); }
  function setTaskDone(fid, mode, idx, val) {
    var k = todayStoreKey(fid, mode), s = LS.get(k, {});
    if (val) s[idx] = true; else delete s[idx];
    LS.set(k, s);
  }
  function currentMode() { return LS.get('ufc.mode.' + currentFighterId, 'model') === 'beginner' ? 'beginner' : 'model'; }

  function splitCircled(html) {
    var parts = String(html).split(/(?=[①-⑳])/).map(function (s) { return s.trim(); }).filter(Boolean);
    return parts;
  }

  function getTodayInfo(f, mode) {
    var table = mode === 'beginner' ? f.weeklyBeginner.table : f.weeklyModel.table;
    var headers = table.headers.map(stripTags);
    var dIdx = todayIdx();
    var row = null;
    table.rows.forEach(function (r) { if (stripTags(r[0]).trim() === DAYS[dIdx]) row = r; });
    var tasks = [];
    if (row) {
      if (mode === 'beginner') {
        tasks = splitCircled(row[1] || '');
      } else if (headers.indexOf('세션') !== -1 && headers.indexOf('내용') !== -1) {
        var si = headers.indexOf('세션');
        tasks = stripTags(row[si]).split('/').map(function (s) { return s.trim(); }).filter(Boolean).map(escHtml);
      } else {
        for (var i = 1; i < row.length; i++) {
          var h = headers[i] || '';
          if (/강도|부하/.test(h)) continue;
          var plain = stripTags(row[i]).trim();
          if (!plain || plain === '—' || plain === '-') continue;
          tasks.push('<span class="task-prefix">' + escHtml(h) + '</span> ' + row[i]);
        }
      }
    }
    var plainTasks = tasks.map(function (t) {
      return stripTags(t).replace(/^\s*(오전|오후)\s*/, '').trim();
    });
    var isRest = tasks.length === 0 || plainTasks.every(function (t) { return /^휴식/.test(t) || t === '—'; });
    return { row: row, tasks: tasks, isRest: isRest, headers: headers, dIdx: dIdx };
  }

  function todayRowSummary(row, mode, headers) {
    if (!row) return '';
    if (mode === 'beginner') return '<div class="row-brief">' + row[1] + '</div>';
    var bits = [];
    for (var i = 1; i < row.length; i++) {
      var h = headers[i] || '';
      if (/강도|부하/.test(h)) continue;
      bits.push('<span class="brief-k">' + escHtml(h) + '</span> ' + row[i]);
    }
    return '<div class="row-brief">' + bits.join('<span class="dot">·</span>') + '</div>';
  }

  function todayCardInner(f, mode) {
    var info = getTodayInfo(f, mode);
    var done = getTodayTasksDone(f.id, mode);
    var total = info.tasks.length;
    var checked = 0;
    for (var i = 0; i < total; i++) if (done[i]) checked++;
    var pct = total ? Math.round(checked / total * 100) : (info.isRest ? 100 : 0);
    var dayDone = getDayDone(f.id, mode, info.dIdx);
    return '<div class="today-head">' +
        '<div><h2 class="sec-title">오늘의 루틴 <span class="today-dow">' + DAYS[info.dIdx] + '요일</span></h2>' +
        '<div class="today-date">' + todayLabel() + ' 기준</div></div>' +
        '<label class="done-toggle ' + (dayDone ? 'on' : '') + '"><input type="checkbox" data-action="day-done" data-day="' + info.dIdx + '" data-mode="' + mode + '" ' + (dayDone ? 'checked' : '') + '><span>오늘 완료</span></label>' +
      '</div>' +
      (info.row ? todayRowSummary(info.row, mode, info.headers) : '') +
      '<div class="progress" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100"><div class="progress-bar" id="today-bar" style="width:' + pct + '%"></div></div>' +
      '<div class="progress-label" id="today-label">' + (info.isRest ? '오늘은 휴식일 — 가볍게 회복하세요' : checked + ' / ' + total + ' 완료 · ' + pct + '%') + '</div>' +
      (total && !info.isRest
        ? '<ul class="tasklist">' + info.tasks.map(function (t, idx) {
            var on = !!done[idx];
            return '<li><label class="task ' + (on ? 'done' : '') + '"><input type="checkbox" data-action="task" data-idx="' + idx + '" data-mode="' + mode + '" ' + (on ? 'checked' : '') + '><span>' + t + '</span></label></li>';
          }).join('') + '</ul>' +
          '<div class="today-actions"><button class="btn ghost small" data-action="reset-today" data-mode="' + mode + '">오늘 체크 초기화</button><span class="today-hint">체크는 이 기기에 자동 저장됩니다</span></div>'
        : '<p class="para muted today-rest">오늘은 휴식일입니다. 완전 휴식 또는 가벼운 산책·스트레칭으로 회복하세요. 체크리스트 대신 완료 표시만 남길 수 있습니다.</p>');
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

  function weeklyListHtml(f, mode, table) {
    var headers = table.headers.map(stripTags);
    var dIdx = todayIdx();
    var week = LS.get(weekStoreKey(f.id, mode), {});
    return '<div class="week-list">' + table.rows.map(function (row) {
      var dayName = stripTags(row[0]).trim();
      var idx = DAYS.indexOf(dayName);
      var isToday = idx === dIdx;
      var done = !!week[idx];
      var cols = '';
      for (var i = 1; i < row.length; i++) {
        var h = headers[i] || '';
        if (/강도|부하/.test(h)) {
          cols += '<div class="dcol int"><span class="dlabel">' + escHtml(h) + '</span><span class="intensity ' + intensityClass(row[i]) + '">' + row[i] + '</span></div>';
        } else {
          cols += '<div class="dcol"><span class="dlabel">' + escHtml(h) + '</span><div class="dval">' + row[i] + '</div></div>';
        }
      }
      return '<div class="day-row ' + (isToday ? 'today' : '') + ' ' + (done ? 'done' : '') + '" data-day-row="' + idx + '">' +
        '<div class="day-head">' +
          '<span class="dow ' + (isToday ? 'now' : '') + '">' + escHtml(dayName) + (isToday ? '<small>오늘</small>' : '') + '</span>' +
          '<label class="day-check"><input type="checkbox" data-action="day-done" data-day="' + idx + '" data-mode="' + mode + '" ' + (done ? 'checked' : '') + '><span>완료</span></label>' +
        '</div>' +
        '<div class="day-cols">' + cols + '</div>' +
      '</div>';
    }).join('') + '</div>';
  }

  function tabWeek(f) {
    var mode = currentMode();
    var table = mode === 'beginner' ? f.weeklyBeginner.table : f.weeklyModel.table;
    var group = mode === 'beginner' ? f.weeklyBeginner : f.weeklyModel;
    return '<div class="mode-toggle" role="group" aria-label="주별 프로그램 보기 전환">' +
        '<button class="seg-btn ' + (mode === 'model' ? 'active' : '') + '" data-action="set-mode" data-mode="model" aria-pressed="' + (mode === 'model') + '">선수 원본 모델</button>' +
        '<button class="seg-btn ' + (mode === 'beginner' ? 'active' : '') + '" data-action="set-mode" data-mode="beginner" aria-pressed="' + (mode === 'beginner') + '">일반인 축소판</button>' +
      '</div>' +
      '<section class="card today-card" id="today-card">' + todayCardInner(f, mode) + '</section>' +
      '<section class="card">' +
        '<h2 class="sec-title">' + (mode === 'beginner' ? '일반인 따라하기 버전 (7일)' : '선수 모델 주간표 (7일)') + '</h2>' +
        '<div class="subhead-plain">' + group.title + '</div>' +
        weeklyListHtml(f, mode, table) +
        blocksHtml(group.extras) +
      '</section>' +
      '<section class="card rpe-card" id="rpe-card">' + rpeCardInner(f) + '</section>';
  }

  function refreshWeek() {
    var f = FBY[currentFighterId];
    if (!f) return;
    var body = document.getElementById('tabbody');
    if (!body) return;
    var y = window.scrollY;
    body.innerHTML = tabWeek(f);
    window.scrollTo(0, y);
  }

  function refreshTodayProgress(fid, mode) {
    var f = FBY[fid];
    var info = getTodayInfo(f, mode);
    var done = getTodayTasksDone(fid, mode);
    var total = info.tasks.length, checked = 0;
    for (var i = 0; i < total; i++) if (done[i]) checked++;
    var pct = total ? Math.round(checked / total * 100) : (info.isRest ? 100 : 0);
    var bar = document.getElementById('today-bar');
    var lab = document.getElementById('today-label');
    if (bar) bar.style.width = pct + '%';
    if (bar) bar.setAttribute('aria-valuenow', pct);
    if (lab) lab.textContent = info.isRest ? '오늘은 휴식일 — 가볍게 회복하세요' : checked + ' / ' + total + ' 완료 · ' + pct + '%';
  }

  function syncDayDone(dayIdx, val) {
    var inputs = document.querySelectorAll('input[data-action="day-done"][data-day="' + dayIdx + '"]');
    Array.prototype.forEach.call(inputs, function (inp) {
      inp.checked = val;
      if (inp.closest('.done-toggle')) inp.closest('.done-toggle').classList.toggle('on', val);
    });
    var row = document.querySelector('.day-row[data-day-row="' + dayIdx + '"]');
    if (row) row.classList.toggle('done', val);
  }

  /* ---------------- RPE ---------------- */
  function rpeLogKey(fid) { return 'ufc.rpeLog.' + fid; }
  function getRpeLog(fid) { return LS.get(rpeLogKey(fid), []); }
  function saveRpe(fid, patch) {
    var log = getRpeLog(fid);
    var today = dateKey();
    var e = null;
    log.forEach(function (x) { if (x.date === today) e = x; });
    if (!e) { e = { date: today, score: 0, note: '' }; log.push(e); }
    Object.keys(patch).forEach(function (k) { e[k] = patch[k]; });
    log.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    LS.set(rpeLogKey(fid), log.slice(-30));
    return e;
  }

  function rpeCardInner(f) {
    var today = dateKey();
    var log = getRpeLog(f.id);
    var entry = { date: today, score: 0, note: '' };
    log.forEach(function (x) { if (x.date === today) entry = x; });
    var recent = log.filter(function (e) { return e.score > 0; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 7);
    var avg = recent.length ? (recent.reduce(function (s, e) { return s + e.score; }, 0) / recent.length).toFixed(1) : null;
    var sorted = log.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 7);
    return '<div class="rpe-head"><h2 class="sec-title">오늘 세션 RPE <span class="rpe-sub">1~10 · 주간 부하 관리</span></h2></div>' +
      '<p class="para muted">운동 직후 체감 강도를 1~10으로 남겨 보세요. 최근 평균이 8을 넘으면 다음 주 볼륨을 20% 줄입니다.</p>' +
      '<div class="rpe-scale" role="group" aria-label="오늘 RPE 선택">' +
        Array.from({ length: 10 }, function (_, i) { return i + 1; }).map(function (n) {
          return '<button class="rpe-btn ' + (entry.score === n ? 'active' : '') + (n >= 8 ? ' hi' : '') + '" data-action="rpe-score" data-score="' + n + '" aria-pressed="' + (entry.score === n) + '">' + n + '</button>';
        }).join('') +
      '</div>' +
      '<textarea class="rpe-note" id="rpe-note" rows="2" placeholder="오늘 메모 (컨디션·통증·인상)">' + escHtml(entry.note || '') + '</textarea>' +
      '<div class="rpe-foot"><span id="rpe-status">' + (entry.score ? '오늘 기록 ' + entry.score + '/10 저장됨' : '오늘 기록 없음') + '</span>' +
        '<span class="rpe-avg">' + (avg ? '최근 ' + recent.length + '회 평균 <strong>' + avg + '</strong>' : '') + '</span></div>' +
      (sorted.length ? '<div class="rpe-log"><div class="rpe-log-title">최근 기록</div><ul>' +
        sorted.map(function (e) {
          return '<li><span class="rpe-date">' + e.date.slice(5) + '</span><span class="rpe-score">' + (e.score ? e.score + '/10' : '-') + '</span><span class="rpe-note-text">' + escHtml(e.note || '') + '</span></li>';
        }).join('') + '</ul></div>' : '');
  }

  /* ---------------- MONTH / YEAR / INJURY ---------------- */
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

  /* ---------------- GUIDE (README) ---------------- */
  function renderGuide(scrollToSec) {
    var R = DATA.readme;
    var html = topbarHtml() + '<main class="guide">' +
      '<div class="guide-head"><button class="icon-btn back" data-action="go-home" aria-label="뒤로 가기">←</button><h1>가이드 · 안전</h1></div>' +
      '<section class="card"><h2 class="sec-title">' + escHtml(R.title.replace(/^🥊\s*/, '')) + '</h2>' + blocksHtml(R.intro) + '</section>';
    Object.keys(R.sections).forEach(function (k) {
      var sec = R.sections[k];
      html += '<section class="card" id="sec' + k + '"><h2 class="sec-title">' + k + '. ' + escHtml(sec.title) + '</h2>' +
        blocksHtml(sec.blocks, { tableOpts: { cls: k === '6' ? 'sources' : '' } }) + '</section>';
    });
    html += '<footer class="foot">기준일 2026-12-30 · 원문 README 전체 내용</footer></main>';
    document.getElementById('app').innerHTML = html;
    window.scrollTo(0, 0);
    if (scrollToSec) {
      var el = document.getElementById('sec' + scrollToSec);
      if (el) setTimeout(function () { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
    }
  }

  function renderNotFound() {
    document.getElementById('app').innerHTML = topbarHtml() +
      '<main class="home"><div class="empty"><p>챔피언 정보를 찾을 수 없습니다.</p><button class="btn primary" data-action="go-home">홈으로</button></div></main>';
  }

  /* ---------------- EVENTS ---------------- */
  var rpeNoteTimer = null;

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="/"]');
    if (a) { e.preventDefault(); navigate(a.getAttribute('href')); return; }
    var el = e.target.closest && e.target.closest('[data-action]');
    if (!el) return;
    var act = el.dataset.action;

    if (act === 'go-home') {
      if (state.view === 'home') { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
      if (state.inAppNav) { history.back(); }
      else { navigate('/', { replace: true }); }
    } else if (act === 'open-fighter') {
      navigate('/fighter/' + el.dataset.id);
    } else if (act === 'open-today') {
      navigate('/fighter/' + el.dataset.id + '?tab=week');
    } else if (act === 'toggle-main') {
      if (e.stopPropagation) e.stopPropagation();
      setMain(el.dataset.id);
      if (state.view === 'home') renderHome({ scroll: false });
      else if (state.view === 'fighter') renderFighter(state.fighterId, state.tab, { preserveScroll: true });
    } else if (act === 'filter-gender') {
      state.home.gender = el.dataset.gender; renderHome({ scroll: false });
    } else if (act === 'filter-goal') {
      state.home.goal = el.dataset.goal; renderHome({ scroll: false });
    } else if (act === 'open-guide') {
      var s = el.dataset.scroll;
      navigate('/guide' + (s ? '#sec' + s : ''));
    } else if (act === 'switch-tab') {
      var tab = el.dataset.tab;
      if (state.view === 'fighter') {
        history.replaceState({ ufc: true }, '', '/fighter/' + state.fighterId + '?tab=' + tab);
        renderFighter(state.fighterId, tab, { scroll: true });
      }
    } else if (act === 'set-mode') {
      LS.set('ufc.mode.' + currentFighterId, el.dataset.mode);
      refreshWeek();
    } else if (act === 'reset-today') {
      LS.del(todayStoreKey(currentFighterId, el.dataset.mode));
      refreshWeek();
    } else if (act === 'rpe-score') {
      var score = +el.dataset.score;
      var noteEl = document.getElementById('rpe-note');
      var patch = { score: score };
      if (noteEl) patch.note = noteEl.value;
      clearTimeout(rpeNoteTimer);
      saveRpe(currentFighterId, patch);
      var card = document.getElementById('rpe-card');
      if (card) card.innerHTML = rpeCardInner(FBY[currentFighterId]);
    } else if (act === 'timer-toggle') {
      timerToggle();
    } else if (act === 'timer-reset') {
      timerReset();
    } else if (act === 'timer-preset') {
      setTimerPreset(+el.dataset.round, +el.dataset.rest, +el.dataset.rounds);
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var el = e.target;
    if (el && el.matches && el.matches('[data-action="open-fighter"]')) {
      e.preventDefault();
      navigate('/fighter/' + el.dataset.id);
    }
  });

  document.addEventListener('change', function (e) {
    var el = e.target;
    if (!el || !el.matches) return;
    if (el.matches('input[data-action="day-done"]')) {
      var mode = el.dataset.mode || currentMode();
      var day = +el.dataset.day;
      setDayDone(currentFighterId, mode, day, el.checked);
      syncDayDone(day, el.checked);
    } else if (el.matches('input[data-action="task"]')) {
      var m2 = el.dataset.mode || currentMode();
      var idx = +el.dataset.idx;
      setTaskDone(currentFighterId, m2, idx, el.checked);
      var lab = el.closest('label');
      if (lab) lab.classList.toggle('done', el.checked);
      refreshTodayProgress(currentFighterId, m2);
    }
  });

  document.addEventListener('input', function (e) {
    var el = e.target;
    if (el && el.id === 'rpe-note') {
      clearTimeout(rpeNoteTimer);
      rpeNoteTimer = setTimeout(function () {
        saveRpe(currentFighterId, { note: el.value });
        var st = document.getElementById('rpe-status');
        if (st) {
          var log = getRpeLog(currentFighterId);
          var entry = null;
          log.forEach(function (x) { if (x.date === dateKey()) entry = x; });
          st.textContent = entry && entry.score ? '오늘 기록 ' + entry.score + '/10 저장됨' : '메모 저장됨';
        }
      }, 350);
    }
  });

  window.addEventListener('popstate', function () {
    render({ scroll: true });
  });

  /* ---------------- BOOT ---------------- */
  history.replaceState({ ufc: true }, '', location.pathname + location.search + location.hash);
  render({ scroll: false });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js').catch(function () {});
    });
  }
})();

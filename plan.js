/* 계획·타이머·통계 계산 (화면 없음, `node --test`로 시험) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CHAMP_PLAN = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var WEEKS = [
    { name: '기초', f: 0.8, note: '자세를 익히는 주예요. 조금 남긴 느낌으로 끝내세요.' },
    { name: '늘리기', f: 0.9, note: '양을 조금 늘려요. 자세가 무너지면 바로 줄이세요.' },
    { name: '다지기', f: 1, note: '이번 4주에서 가장 많이 하는 주예요.' },
    { name: '쉬어 가기', f: 0.5, note: '양을 절반으로 줄여 몸을 회복해요. 스파링은 없어요.' }
  ];
  var LEVELS = {
    1: { name: '처음이에요', f: 0.6, work: 120 },
    2: { name: '가끔 해요', f: 0.8, work: 180 },
    3: { name: '꾸준히 해요', f: 1, work: 180 }
  };

  function strip(h) {
    return String(h).replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  }
  function splitTasks(html) {
    return strip(html).split(/[①-⑳]/).map(function (s) { return s.trim().replace(/\bor\b/g, '또는'); }).filter(Boolean);
  }

  /* 상대가 없거나, 처음이거나, 쉬어 가는 주면 맞대결을 혼자 하는 동작으로 바꾼다 */
  function swapPartner(t, solo, noSpar) {
    if (noSpar || solo) {
      if (/스파이더/.test(t)) return ['셰도우복싱 3R×2분', '파트너 교대 훈련 대신'];
      if (/롤링/.test(t)) return [t.replace(/^.*?롤링/, '브리지·힙 이스케이프').replace(/\(라이트\)/, ''), '맞잡고 하는 롤링 대신'];
      if (/스파링/.test(t)) return ['셰도우복싱 ' + (t.match(/\d+R/) || ['3R'])[0], '스파링 대신'];
    }
    if (solo) {
      if (/테이크다운 디펜스/.test(t)) return ['스프롤 천천히 5×1분', '상대 없이 하는 방어 연습'];
      if (/테이크다운/.test(t)) return [t.replace(/테이크다운( 엔트리)? 드릴/, '레벨 체인지·스텝인').replace(/\(파트너[^)]*\)/, ''), '상대 없이 하는 진입 연습'];
      if (/클린치/.test(t)) return [t.replace(/클린치 그립·발걸기/, '제자리 발걸기 동작'), '상대 없이 하는 발 기술'];
      if (/로우킥 드릴/.test(t)) return [t.replace(/레그킥·로우킥 드릴/, '로우킥 허공 연습'), ''];
    }
    return [t, ''];
  }

  var HOME = [
    [/미트\/샌드백|미트 또는 샌드백|미트/, '셰도우복싱'],
    [/트랩바 데드 또는 고블릿 스쿼트|프론트 스쿼트 또는 고블릿|클린 또는 고블릿 스쿼트|프론트 스쿼트/, '맨몸 스쿼트'],
    [/파워 클린 또는 케틀벨 스윙|케틀벨 스윙/, '글루트 브리지'],
    [/벤치\/푸시업/, '푸시업'],
    [/메디신볼 스쿼트 점프|메디신볼 스로/, '낮은 스쿼트 점프'],
    [/원암 로우|로프 클라임 대신 풀업/, '수건 로우'],
    [/풀업/, '수건 로우'],
    [/페이스 풀/, '엎드려 Y·T 들기'],
    [/배틀 로프·바이크/, '마운틴 클라이머·제자리 뛰기'],
    [/슬레드 푸시 또는 언덕/, '언덕 빠르게 걷기'],
    [/레그 익스텐션/, '제자리 런지'],
    [/로잉/, '마운틴 클라이머']
  ];
  function swapGear(t) {
    var out = t;
    HOME.forEach(function (r) { if (out === t) out = out.replace(r[0], r[1]); });
    return [out, out === t ? '' : '기구 없이 하는 동작'];
  }

  /* 횟수·라운드·세트·달리기 시간만 줄인다. 원본보다 늘어나는 일은 없다. */
  function scale(t, f, down) { // down: 줄이기로 한 날은 내림해서 실제로 줄어들게 한다
    f = Math.min(1, f);
    function n(x) { return Math.max(1, down ? Math.floor(+x * f + 1e-9) : Math.ceil(+x * f - 1e-9)); }
    function mins(x) { return Math.min(+x, Math.max(10, Math.round(+x * f / 5) * 5)); }
    var iv = t.match(/^\d+분 인터벌\(1분 빠르게\/1분 천천히 ×(\d+)\)$/);
    if (iv) return n(iv[1]) * 2 + '분 인터벌(1분 빠르게/1분 천천히 ×' + n(iv[1]) + ')';
    var run = /조깅|걷기/.test(t);
    var re = /(\d+)개\(각 (\d+)×(\d+)세트\)|(\d+)분×(\d+)|×(\d+)\)|(\d+)×(\d+)|(\d+)R|(\d+)(라운드|세트)|(\d+)(?:~(\d+))?회|(\d+)(?:~(\d+))?분/g;
    return t.replace(re, function (m, a1, a2, a3, b1, b2, c1, d1, d2, e1, g1, g2, h1, h2, k1, k2) {
      if (a1) return +a2 * n(a3) + '개(각 ' + a2 + '×' + n(a3) + '세트)';
      if (b1) return b1 + '분×' + n(b2);
      if (c1) return '×' + n(c1) + ')';
      if (d1) return n(d1) + '×' + d2;
      if (e1) return n(e1) + '라운드';
      if (g1) return n(g1) + g2;
      if (h1) return n(h2 || h1) + '회';
      if (run && +k1 >= 10) return mins(k2 || k1) + '분';
      return m;
    });
  }

  /* "4×6"은 읽기 어려우니 "6회씩 4세트"로 풀어 쓴다 */
  function readable(t) {
    return t.replace(/(\d+)라운드×(\d+)분/, '$2분씩 $1라운드')
      .replace(/(\d+)분×(\d+)/, '$1분씩 $2라운드')
      .replace(/(\d+)개\(각 (\d+)×(\d+)세트\)/, '$1개($2개씩 $3세트)')
      .replace(/(\d+)×(\d+)분/, '$2분씩 $1라운드')
      .replace(/(\d+)×(\d+)초/, '$2초씩 $1세트')
      .replace(/(\d+)×(\d+)/, '$2회씩 $1세트')
      .replace(/×(\d+)\)/, '$1번)')
      .replace(/(\d+)회 (언덕 )?스프린트/, '$2스프린트 $1회');
  }

  function timerFor(t, work) {
    var m;
    if ((m = t.match(/(\d+)분 빠르게\/(\d+)분 천천히 ×(\d+)/))) return { rounds: +m[3], work: m[1] * 60, rest: m[2] * 60 };
    if ((m = t.match(/(\d+)회 스프린트 (\d+)초\/(\d+)초/))) return { rounds: +m[1], work: +m[2], rest: +m[3] };
    if ((m = t.match(/(\d+)라운드×(\d+)분/))) return { rounds: +m[1], work: m[2] * 60, rest: 60 };
    if ((m = t.match(/(\d+)분씩 교대 (\d+)라운드/))) return { rounds: +m[2], work: m[1] * 60, rest: 60 };
    if ((m = t.match(/(\d+)×(\d+)분/))) return { rounds: +m[1], work: m[2] * 60, rest: 60 };
    if ((m = t.match(/(\d+)분×(\d+)/))) return { rounds: +m[2], work: m[1] * 60, rest: 60 };
    if ((m = t.match(/(\d+)×(\d+)초/))) return { rounds: +m[1], work: +m[2], rest: 30 };
    if ((m = t.match(/(\d+)라운드/))) return { rounds: +m[1], work: work, rest: 60 };
    if ((m = t.match(/(\d+)분/))) return { rounds: 1, work: m[1] * 60, rest: 0 };
    return null;
  }

  function planLog(plan, log) {
    return log.filter(function (e) { return e.plan === plan.id; })
      .sort(function (a, b) { return a.ts - b.ts; });
  }

  /* 최근 세 번이 평균 8 이상이거나 직전에 통증이 있었으면 20% 줄인다 */
  function adjust(done) {
    var last = done[done.length - 1];
    if (last && last.pain) return { f: 0.8, why: '지난번에 통증이 있다고 적으셔서 오늘은 양을 줄였어요. 아픈 부위를 쓰는 동작은 빼고, 계속 아프면 진료를 먼저 받으세요.' };
    var r = done.slice(-3).filter(function (e) { return e.rpe > 0; });
    if (r.length === 3 && r.reduce(function (s, e) { return s + e.rpe; }, 0) / 3 >= 8) {
      return { f: 0.8, why: '최근 세 번이 평균 8 이상으로 힘들었어요. 그래서 오늘은 양을 줄였어요.' };
    }
    return { f: 1, why: '' };
  }

  function session(fighter, plan, log) {
    var done = planLog(plan, log), n = done.length, per = plan.days.length;
    var w = Math.floor(n / per), week = WEEKS[w % 4], lv = LEVELS[plan.level];
    var rows = fighter.weeklyBeginner.table.rows, adj = adjust(done);
    var noSpar = plan.level === 1 || w % 4 === 3;
    var f = lv.f * week.f, cut = false;
    function make(t, x, down) {
      t = scale(t, x, down).replace(/\s+/g, ' ').trim();
      if (plan.level === 1) t = t.replace(/라운드×3분/, '라운드×2분').replace(/^서킷 3분×/, '서킷 2분×'); // 처음이면 한 라운드를 2분으로
      return t.replace(/^(브리지·힙 이스케이프 \d+)×4분/, '$1×2분');
    }
    var tasks = splitTasks(rows[n % rows.length][1]).map(function (raw) {
      var p = swapPartner(raw, !plan.partner, noSpar);
      var g = plan.gear === 'home' ? swapGear(p[0]) : [p[0], ''];
      var text = make(g[0], f, false);
      if (adj.f < 1) { var less = make(g[0], f * adj.f, true); cut = cut || less !== text; text = less; }
      return { text: readable(text), note: p[1] || g[1], raw: raw, timer: timerFor(text, lv.work) };
    });
    return {
      n: n, week: w % 4 + 1, cycle: Math.floor(w / 4) + 1, phase: week.name, weekNote: week.note,
      inWeek: n % per + 1, perWeek: per, tasks: tasks, adjust: adj.f < 1 && !cut ? adj.why.replace(/(그래서 )?오늘은 양을 줄였어요/, '오늘은 이미 가장 적은 양이니, 힘들면 중간에 멈추세요') : adj.why,
      cycleEnd: n > 0 && n % (per * 4) === 0
    };
  }

  /* ---------- 타이머: 지난 시간만으로 지금 구간을 구한다(화면이 꺼졌다 켜져도 맞음) ---------- */
  function segments(c) {
    var s = [], t = 0;
    function add(phase, round, len) { if (len > 0) { s.push({ phase: phase, round: round, from: t, to: t + len }); t += len; } }
    add('prep', 1, c.prep || 0);
    for (var r = 1; r <= c.rounds; r++) {
      add('work', r, c.work);
      if (r < c.rounds) add('rest', r, c.rest);
    }
    return s;
  }
  function timerAt(c, elapsed) {
    var s = segments(c);
    for (var i = 0; i < s.length; i++) {
      if (elapsed < s[i].to) return { i: i, phase: s[i].phase, round: s[i].round, left: s[i].to - Math.max(elapsed, 0), len: s[i].to - s[i].from, to: s[i].to };
    }
    return { i: s.length, phase: 'done', round: c.rounds, left: 0, len: 1, to: s.length ? s[s.length - 1].to : 0 };
  }

  /* ---------- 날짜·통계 ---------- */
  function pad(n) { return String(n).padStart(2, '0'); }
  function key(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function monday(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getDay() + 6) % 7); }
  function parse(k) { var p = k.split('-'); return new Date(+p[0], p[1] - 1, +p[2]); }

  function stats(log, now) {
    var weeks = {}, ym = key(now).slice(0, 7), month = 0;
    log.forEach(function (e) {
      weeks[key(monday(parse(e.date)))] = 1;
      if (e.date.slice(0, 7) === ym) month++;
    });
    var d = monday(now), streak = 0;
    if (!weeks[key(d)]) d.setDate(d.getDate() - 7); // 이번 주는 아직 안 했어도 끊긴 게 아니다
    while (weeks[key(d)]) { streak++; d.setDate(d.getDate() - 7); }
    return { total: log.length, month: month, streak: streak };
  }

  /* 예전 버전 기록(ufc.rpeLog.*, ufc.week.*)을 새 기록으로 옮긴다. 원본은 지우지 않는다. */
  function migrate(store, isRest) { // isRest: 예전에는 쉬는 날에도 완료를 누를 수 있었다. 운동으로 세지 않는다
    var by = {};
    function at(date, fid) {
      var k = date + '|' + fid;
      return by[k] || (by[k] = { id: 'old-' + k, ts: parse(date).getTime(), date: date, fid: fid, rpe: 0, note: '', old: true });
    }
    Object.keys(store).forEach(function (k) {
      var v, m;
      try { v = JSON.parse(store[k]); } catch (e) { return; }
      if ((m = k.match(/^ufc\.rpeLog\.(.+)$/)) && Array.isArray(v)) {
        v.forEach(function (e) {
          if (!e || !/^\d{4}-\d\d-\d\d$/.test(e.date) || !(e.score || e.note)) return;
          var x = at(e.date, m[1]); x.rpe = +e.score || 0; x.note = String(e.note || '');
        });
      } else if ((m = k.match(/^ufc\.week\.(.+)\.(model|beginner)\.(\d{4}-\d\d-\d\d)$/)) && v) {
        Object.keys(v).forEach(function (i) {
          var d = parse(m[3]); d.setDate(d.getDate() + +i);
          if (v[i] && !isNaN(d) && !(isRest && isRest(m[1], m[2], +i))) at(key(d), m[1]);
        });
      }
    });
    return Object.keys(by).sort().map(function (k) { return by[k]; });
  }

  /* 붙여 넣은 백업에서 쓸 수 있는 줄만 남긴다 */
  function cleanLog(a, ids) {
    if (!Array.isArray(a)) return null;
    return a.filter(function (e) {
      return e && typeof e.date === 'string' && /^\d{4}-\d\d-\d\d$/.test(e.date) && ids.indexOf(e.fid) >= 0;
    }).map(function (e) {
      return {
        id: String(e.id || e.date + e.fid), ts: +e.ts || parse(e.date).getTime(), date: e.date, fid: e.fid,
        plan: e.plan ? String(e.plan) : undefined, week: +e.week || undefined, title: e.title ? String(e.title) : undefined,
        done: +e.done || 0, total: +e.total || 0, rpe: Math.min(10, Math.max(0, +e.rpe || 0)), pain: !!e.pain, note: String(e.note || '').slice(0, 500), old: !!e.old
      };
    });
  }
  function cleanPlan(p, ids) {
    if (!p || ids.indexOf(p.fid) < 0 || [1, 2, 3].indexOf(+p.level) < 0 || !Array.isArray(p.days)) return null;
    var days = p.days.filter(function (d, i, a) { return d >= 0 && d <= 6 && d % 1 === 0 && a.indexOf(d) === i; }).sort();
    if (days.length < 2 || days.length > 4) return null;
    return { id: String(p.id), fid: p.fid, level: +p.level, days: days, gear: p.gear === 'home' ? 'home' : 'gym', partner: !!p.partner };
  }

  return {
    WEEKS: WEEKS, LEVELS: LEVELS, strip: strip, splitTasks: splitTasks, scale: scale, readable: readable, timerFor: timerFor, session: session,
    segments: segments, timerAt: timerAt, key: key, monday: monday, parse: parse, stats: stats, migrate: migrate,
    cleanLog: cleanLog, cleanPlan: cleanPlan, planLog: planLog
  };
});

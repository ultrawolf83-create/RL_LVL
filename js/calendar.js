var Cal = (function () {
  'use strict';

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  // Always construct dates from local parts. new Date("2026-08-14") parses as
  // UTC and shifts the day for anyone west of Greenwich.
  function parseKey(key) {
    var p = String(key).split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }

  function toKey(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }

  function todayKey(now) { return toKey(now || new Date()); }

  function monthKey(dateKey) { return String(dateKey).slice(0, 7); }

  function weekKey(dateKey) {
    var d = parseKey(dateKey);
    var day = (d.getDay() + 6) % 7;
    var thu = new Date(d.getFullYear(), d.getMonth(), d.getDate() - day + 3);
    var year = thu.getFullYear();
    var jan4 = new Date(year, 0, 4);
    var jan4day = (jan4.getDay() + 6) % 7;
    var week1thu = new Date(year, 0, 4 - jan4day + 3);
    var week = 1 + Math.round((thu - week1thu) / 604800000);
    return year + '-W' + pad(week);
  }

  function addDays(dateKey, n) {
    var d = parseKey(dateKey);
    return toKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
  }

  function compare(a, b) { return a < b ? -1 : (a > b ? 1 : 0); }

  function daysBetween(a, b) {
    return Math.round((parseKey(b) - parseKey(a)) / 86400000);
  }

  function ensureReserves(state, today) {
    var p = state.player;
    var mk = monthKey(today), wk = weekKey(today);
    if (p.restDays.periodKey !== mk) {
      p.restDays = { periodKey: mk, remaining: Perks.monthlyRestDays(state) };
    }
    if (p.streakSaves.periodKey !== mk) {
      p.streakSaves = { periodKey: mk, remaining: Perks.monthlyStreakSaves(state) };
    }
    if (p.rerolls.periodKey !== wk) {
      p.rerolls = { periodKey: wk, free: Perks.weeklyRerolls(state), purchased: p.rerolls.purchased || 0 };
    }
  }

  function normalizeRanges(ranges) {
    var sorted = ranges.slice().sort(function (x, y) { return compare(x.start, y.start); });
    var out = [];
    for (var i = 0; i < sorted.length; i++) {
      var cur = sorted[i], last = out[out.length - 1];
      if (last && compare(cur.start, addDays(last.end, 1)) <= 0) {
        if (compare(cur.end, last.end) > 0) last.end = cur.end;
        if (cur.note && !last.note) last.note = cur.note;
      } else {
        out.push({ id: cur.id, start: cur.start, end: cur.end, note: cur.note || '' });
      }
    }
    return out;
  }

  function isUnable(state, dateKey) {
    var rs = state.calendar.unableRanges;
    for (var i = 0; i < rs.length; i++) {
      if (compare(dateKey, rs[i].start) >= 0 && compare(dateKey, rs[i].end) <= 0) return true;
    }
    return false;
  }

  function isRest(state, dateKey) {
    return state.calendar.restDaysUsed.indexOf(dateKey) !== -1;
  }

  // 'paused' short-circuits everything: it is the dev switch that suspends
  // penalties, streak changes, and gates while the app is being calibrated.
  function dayType(state, dateKey) {
    if (state.dev && state.dev.paused) return 'paused';
    if (isUnable(state, dateKey)) return 'unable';
    if (isRest(state, dateKey)) return 'rest';
    return 'normal';
  }

  function addUnableRange(state, start, end, note, today) {
    if (!start || !end) return { ok: false, error: 'Pick a start and end date.' };
    if (compare(end, start) < 0) return { ok: false, error: 'The end date is before the start date.' };
    if (compare(start, today) <= 0) {
      return { ok: false, error: 'Unable days must be declared before the day begins. Use a rest day for today or yesterday.' };
    }
    state.calendar.unableRanges.push({
      id: 'ur_' + start + '_' + end, start: start, end: end, note: note || ''
    });
    state.calendar.unableRanges = normalizeRanges(state.calendar.unableRanges);
    return { ok: true };
  }

  function removeUnableRange(state, id, today) {
    var rs = state.calendar.unableRanges;
    for (var i = 0; i < rs.length; i++) {
      if (rs[i].id === id) {
        if (compare(rs[i].start, today) <= 0) {
          return { ok: false, error: 'This range has already started and cannot be cancelled.' };
        }
        rs.splice(i, 1);
        return { ok: true };
      }
    }
    return { ok: false, error: 'Range not found.' };
  }

  function spendRestDay(state, dateKey, today) {
    var yesterday = addDays(today, -1);
    if (dateKey !== today && dateKey !== yesterday) {
      return { ok: false, error: 'Rest days apply to today or yesterday only.' };
    }
    if (isRest(state, dateKey)) return { ok: false, error: 'That day is already a rest day.' };
    if (isUnable(state, dateKey)) return { ok: false, error: 'That day is already an unable day.' };
    if (state.player.restDays.remaining <= 0) {
      return { ok: false, error: 'No rest days left this month. The reserve resets on the 1st.' };
    }
    state.player.restDays.remaining -= 1;
    state.calendar.restDaysUsed.push(dateKey);
    return { ok: true };
  }

  // Calendar grid -----------------------------------------------------------

  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
                'July', 'August', 'September', 'October', 'November', 'December'];

  // Monday-first grid, padded with nulls so every row holds seven cells.
  function monthGrid(year, monthIndex) {
    var first = new Date(year, monthIndex, 1);
    var pad = (first.getDay() + 6) % 7;
    var days = new Date(year, monthIndex + 1, 0).getDate();
    var cells = [], i;
    for (i = 0; i < pad; i++) cells.push(null);
    for (i = 1; i <= days; i++) cells.push(toKey(new Date(year, monthIndex, i)));
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }

  function monthLabel(year, monthIndex) { return MONTHS[monthIndex] + ' ' + year; }

  function shiftMonth(year, monthIndex, delta) {
    var d = new Date(year, monthIndex + delta, 1);
    return { year: d.getFullYear(), month: d.getMonth() };
  }

  // Everything the calendar needs to colour and label one day.
  function daySummary(state, dateKey) {
    var exp = 0, gold = 0, entries = 0, byCat = {};
    for (var i = 0; i < state.log.length; i++) {
      var e = state.log[i];
      if (e.forDate !== dateKey) continue;
      exp += e.exp; gold += e.gold; entries++;
      byCat[e.categoryId] = (byCat[e.categoryId] || 0) + e.exp;
    }
    var result = (state.dayResults || {})[dateKey] || null;
    var type = dayType(state, dateKey);
    var today = todayKey();
    if (dateKey === today && type === 'normal') {
      var quests = (state.daily && state.daily.date === today) ? state.daily.quests : [];
      var cleared = 0;
      for (var q = 0; q < quests.length; q++) if (quests[q].done) cleared++;
      result = { cleared: cleared, total: quests.length, failed: false, live: true };
    }
    return {
      date: dateKey, exp: exp, gold: gold, entries: entries, byCat: byCat,
      type: type, result: result,
      isToday: dateKey === today,
      isFuture: compare(dateKey, today) > 0
    };
  }

  function recordDayResult(state, dateKey, res) {
    state.dayResults = state.dayResults || {};
    var quests = (state.daily && state.daily.quests) || [];
    var cleared = 0;
    for (var i = 0; i < quests.length; i++) if (quests[i].done) cleared++;
    var lost = 0;
    for (var j = 0; j < (res.losses || []).length; j++) lost += res.losses[j].amount;
    state.dayResults[dateKey] = {
      cleared: cleared, total: quests.length,
      failed: !!(res.failed && res.failed.length),
      skipped: !!res.skipped, reason: res.reason || null, lost: lost
    };
  }

  return {
    MONTHS: MONTHS, monthGrid: monthGrid, monthLabel: monthLabel, shiftMonth: shiftMonth,
    daySummary: daySummary, recordDayResult: recordDayResult,
    parseKey: parseKey, toKey: toKey, todayKey: todayKey, monthKey: monthKey, weekKey: weekKey,
    addDays: addDays, compare: compare, daysBetween: daysBetween, ensureReserves: ensureReserves,
    normalizeRanges: normalizeRanges, isUnable: isUnable, isRest: isRest, dayType: dayType,
    addUnableRange: addUnableRange, removeUnableRange: removeUnableRange, spendRestDay: spendRestDay
  };
})();

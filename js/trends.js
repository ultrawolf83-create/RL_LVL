// Reading the log back: what moved, what stalled, and how fast.
//
// Pure over state - no DOM, no storage. Everything here is derived from
// state.log and state.dayResults, so there is nothing new to persist and
// nothing that can fall out of sync with the save.
var Trends = (function () {
  'use strict';

  function inRange(dateKey, fromKey, toKey) {
    return Cal.compare(dateKey, fromKey) >= 0 && Cal.compare(dateKey, toKey) <= 0;
  }

  function rangeExp(state, fromKey, toKey) {
    var total = 0;
    for (var i = 0; i < state.log.length; i++) {
      if (inRange(state.log[i].forDate, fromKey, toKey)) total += state.log[i].exp;
    }
    return total;
  }

  // EXP per day, oldest first, with empty days included so a gap reads as a gap.
  function daily(state, days, todayKey) {
    var today = todayKey || Cal.todayKey();
    var byDate = {};
    for (var i = 0; i < state.log.length; i++) {
      var e = state.log[i];
      byDate[e.forDate] = (byDate[e.forDate] || 0) + e.exp;
    }
    var out = [];
    for (var d = days - 1; d >= 0; d--) {
      var key = Cal.addDays(today, -d);
      out.push({ date: key, exp: byDate[key] || 0 });
    }
    return out;
  }

  // EXP per week, newest first, split by attribute. Buckets are built from the
  // day range rather than from week arithmetic, so a partial current week and
  // the boundary at the far end both behave.
  function weekly(state, weeks, todayKey) {
    var today = todayKey || Cal.todayKey();
    var earliest = Cal.addDays(today, -(weeks * 7 - 1));
    var buckets = {}, order = [];
    for (var d = 0; d < weeks * 7; d++) {
      var key = Cal.addDays(today, -d);
      var wk = Cal.weekKey(key);
      if (!buckets[wk]) {
        buckets[wk] = { weekKey: wk, total: 0, byCat: {}, start: key, end: key };
        order.push(wk);
      }
      if (Cal.compare(key, buckets[wk].start) < 0) buckets[wk].start = key;
      if (Cal.compare(key, buckets[wk].end) > 0) buckets[wk].end = key;
    }
    for (var i = 0; i < state.log.length; i++) {
      var e = state.log[i];
      if (!inRange(e.forDate, earliest, today)) continue;
      var b = buckets[Cal.weekKey(e.forDate)];
      if (!b) continue;
      b.total += e.exp;
      b.byCat[e.categoryId] = (b.byCat[e.categoryId] || 0) + e.exp;
    }
    return order.map(function (k) { return buckets[k]; });
  }

  function summary(state, todayKey) {
    var today = todayKey || Cal.todayKey();
    var last7 = rangeExp(state, Cal.addDays(today, -6), today);
    var prev7 = rangeExp(state, Cal.addDays(today, -13), Cal.addDays(today, -7));

    var byDate = {}, totalExp = 0;
    for (var i = 0; i < state.log.length; i++) {
      var e = state.log[i];
      byDate[e.forDate] = (byDate[e.forDate] || 0) + e.exp;
      totalExp += e.exp;
    }
    var best = null, activeDays = 0;
    for (var k in byDate) {
      if (!Object.prototype.hasOwnProperty.call(byDate, k)) continue;
      activeDays++;
      if (!best || byDate[k] > best.exp) best = { date: k, exp: byDate[k] };
    }

    return {
      last7: last7,
      prev7: prev7,
      delta: last7 - prev7,
      // Null rather than 0 or Infinity when there is no baseline: a first week
      // has no percentage change, and inventing one would read as a real figure.
      changePct: prev7 > 0 ? Math.round(((last7 - prev7) / prev7) * 100) : null,
      perDay: Math.round(last7 / 7),
      best: best,
      activeDays: activeDays,
      totalExp: totalExp,
      perActiveDay: activeDays ? Math.round(totalExp / activeDays) : 0
    };
  }

  function lastLogged(state, categoryId) {
    var latest = null;
    for (var i = 0; i < state.log.length; i++) {
      var e = state.log[i];
      if (e.categoryId !== categoryId) continue;
      if (!latest || Cal.compare(e.forDate, latest) > 0) latest = e.forDate;
    }
    return latest;
  }

  // Days since each attribute was last touched. Frozen ones are reported but
  // flagged, since silence there is deliberate rather than neglect.
  function idle(state, todayKey) {
    var today = todayKey || Cal.todayKey();
    var out = [];
    for (var i = 0; i < state.categories.length; i++) {
      var c = state.categories[i];
      var last = lastLogged(state, c.id);
      out.push({
        id: c.id, name: c.name, frozen: !!c.frozen, last: last,
        days: last ? Cal.daysBetween(last, today) : null
      });
    }
    return out;
  }

  // Attributes worth a nudge: never logged, or untouched for `after` days.
  // Frozen ones never qualify.
  function neglected(state, after, todayKey) {
    var limit = after === undefined ? 7 : after;
    return idle(state, todayKey).filter(function (x) {
      return !x.frozen && (x.days === null || x.days >= limit);
    });
  }

  // Newest first, sorted by the date the work happened rather than by position
  // in the array. Those differ: a backdated entry is appended last but belongs
  // weeks earlier, so trusting array order would float it to the top.
  // Entries sharing a date keep their insertion order.
  function filterLog(state, f) {
    f = f || {};
    var text = (f.text || '').toLowerCase();
    var out = [];
    for (var i = 0; i < state.log.length; i++) {
      var e = state.log[i];
      if (f.categoryId && e.categoryId !== f.categoryId) continue;
      if (f.from && Cal.compare(e.forDate, f.from) < 0) continue;
      if (f.to && Cal.compare(e.forDate, f.to) > 0) continue;
      if (text) {
        var hay = (e.activityName + ' ' + (e.note || '') + ' ' + e.forDate).toLowerCase();
        if (hay.indexOf(text) === -1) continue;
      }
      out.push({ entry: e, at: i });
    }
    out.sort(function (a, b) {
      var d = Cal.compare(b.entry.forDate, a.entry.forDate);
      return d !== 0 ? d : b.at - a.at;
    });
    return out.map(function (x) { return x.entry; });
  }

  function totals(entries) {
    var exp = 0, gold = 0, amount = 0;
    for (var i = 0; i < entries.length; i++) {
      exp += entries[i].exp;
      gold += entries[i].gold;
      amount += entries[i].amount;
    }
    return { count: entries.length, exp: exp, gold: gold, amount: amount };
  }

  return {
    daily: daily, weekly: weekly, summary: summary, rangeExp: rangeExp,
    lastLogged: lastLogged, idle: idle, neglected: neglected,
    filterLog: filterLog, totals: totals
  };
})();

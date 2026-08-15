var Quests = (function () {
  'use strict';

  // `how` answers "what actually counts?" so a quest is never ambiguous.
  // `weeklyTarget` / `weeklyExp` override the default 5x / 4x weekly scaling
  // for templates where a flat multiple would be absurd.
  var TEMPLATES = [
    { id: 'p-workout',  categoryId: 'physical', text: 'Complete a {t}-minute workout', mode: 'time',  unit: 'min',      baseTarget: 30, baseExp: 60,
      how: 'Any resistance or strength session. Count time actually working, not time in the gym.' },
    { id: 'p-pushups',  categoryId: 'physical', text: 'Do {t} push-ups', mode: 'count', unit: 'reps', baseTarget: 50, baseExp: 50,
      how: 'Total across the whole day. Split them into as many sets as you like.' },
    { id: 'p-cardio',   categoryId: 'physical', text: 'Get {t} minutes of cardio', mode: 'time', unit: 'min', baseTarget: 20, baseExp: 45,
      how: 'Running, cycling, swimming, rowing — anything holding your heart rate up for the full stretch.' },

    { id: 'a-study',    categoryId: 'academic', text: 'Study for {t} minutes', mode: 'time', unit: 'min', baseTarget: 45, baseExp: 70,
      how: 'Focused work on coursework, phone away. Breaks do not count toward the total.' },
    { id: 'a-problems', categoryId: 'academic', text: 'Solve {t} problems', mode: 'count', unit: 'problems', baseTarget: 10, baseExp: 60,
      how: 'Problems worked start to finish. One you got wrong still counts if you genuinely worked it.' },
    { id: 'a-review',   categoryId: 'academic', text: 'Review notes for {t} minutes', mode: 'time', unit: 'min', baseTarget: 20, baseExp: 40,
      how: 'Re-reading notes, running flashcards, or summarising a lecture you already sat through.' },

    // Upkeep. `always` means these are issued every single day rather than
    // entering the random draw — a habit you only sometimes get asked about
    // is not a habit. They are cheap on purpose.
    { id: 'x-teeth',    categoryId: 'personal', text: 'Brush your teeth {t} times', mode: 'count', unit: 'times', baseTarget: 2, baseExp: 20,
      how: 'Morning and night, two minutes each. A ten-second rinse does not count.',
      always: true, pools: ['daily'] },
    { id: 'x-shower',   categoryId: 'personal', text: 'Shower', mode: 'count', unit: 'times', baseTarget: 1, baseExp: 15,
      how: 'Once, properly. Counts whenever you take it.',
      always: true, pools: ['daily'] },
    { id: 'x-tidy',     categoryId: 'personal', text: 'Tidy your space for {t} minutes', mode: 'time', unit: 'min', baseTarget: 10, baseExp: 25,
      how: 'Desk, floor, dishes. Putting things where they live, not deep cleaning.' },

    { id: 'x-read',     categoryId: 'personal', text: 'Read {t} pages', mode: 'count', unit: 'pages', baseTarget: 20, baseExp: 50,
      how: 'Pages of an actual book. Articles and feeds do not count.' },
    { id: 'x-notes',    categoryId: 'personal', text: 'Take notes on {t} chapter', mode: 'count', unit: 'chapters', baseTarget: 1, baseExp: 45,
      how: 'Written notes in your own words — summary, argument, or takeaways. Highlighting is not notes.',
      weeklyTarget: 4, weeklyExp: 180 },

    { id: 'v-matches',  categoryId: 'mcpvp', text: 'Play {t} PvP matches', mode: 'count', unit: 'matches', baseTarget: 25, baseExp: 110,
      how: 'Matches played to completion. Wins and losses both count.',
      weeklyTarget: 100, weeklyExp: 400 },
    { id: 'v-wins',     categoryId: 'mcpvp', text: 'Win {t} PvP matches', mode: 'count', unit: 'wins', baseTarget: 8, baseExp: 120,
      how: 'Wins only. A draw, a disconnect, or an opponent who leaves does not count.',
      weeklyTarget: 35, weeklyExp: 450 },
    { id: 'v-train',    categoryId: 'mcpvp', text: 'Train for {t} minutes', mode: 'time', unit: 'min', baseTarget: 30, baseExp: 70,
      how: 'Deliberate practice — combos, movement, clutching, aim. Casual play is not training.' },
    { id: 'v-review',   categoryId: 'mcpvp', text: 'Review {t} minutes of your own gameplay', mode: 'time', unit: 'min', baseTarget: 15, baseExp: 60,
      how: 'Watching your own recorded fights and naming what went wrong. Watching other players does not count.' }
  ];

  var GATE_CHANCE = 0.12;
  var GATE_NAMES = ['Lesser Gate', 'Hollow Gate', 'Crimson Gate', 'Frozen Gate', 'Shadow Gate'];

  // Levels are 0-indexed, so a LV 0 category gets exactly the base target.
  function scaleTarget(base, level) {
    return Math.max(1, Math.round(base * (1 + 0.06 * level)));
  }

  function scaleExp(base, level, bonus) {
    return Math.round(base * (1 + 0.04 * level) * (1 + (bonus || 0)));
  }

  function levelOf(state, categoryId) {
    for (var i = 0; i < state.categories.length; i++) {
      if (state.categories[i].id === categoryId) return state.categories[i].level;
    }
    return 0;
  }

  function categoryById(state, id) {
    for (var i = 0; i < state.categories.length; i++) if (state.categories[i].id === id) return state.categories[i];
    return null;
  }

  function subById(state, categoryId, subId) {
    var c = categoryById(state, categoryId);
    if (!c || !subId) return null;
    for (var i = 0; i < (c.subs || []).length; i++) if (c.subs[i].id === subId) return c.subs[i];
    return null;
  }

  // A subcategory is frozen if it says so, or if its parent is.
  function isFrozen(state, categoryId, subId) {
    var c = categoryById(state, categoryId);
    if (!c) return false;
    if (c.frozen) return true;
    if (!subId) return false;
    var s = subById(state, categoryId, subId);
    return !!(s && s.frozen);
  }

  // Categories that currently generate quests and can be penalised.
  function activeCategories(state) {
    var out = [];
    for (var i = 0; i < state.categories.length; i++) {
      if (!state.categories[i].frozen) out.push(state.categories[i]);
    }
    return out;
  }

  // Built-ins plus the player's own templates, minus anything switched off,
  // aimed at a category or section that no longer exists, or frozen.
  function usable(state, tpl, pool, disabled) {
    if (disabled.indexOf(tpl.id) !== -1) return false;
    if (!categoryById(state, tpl.categoryId)) return false;
    if (pool && tpl.pools && tpl.pools.indexOf(pool) === -1) return false;
    if (tpl.subId && !subById(state, tpl.categoryId, tpl.subId)) return false;
    if (tpl.subId && isFrozen(state, tpl.categoryId, tpl.subId)) return false;
    return true;
  }

  function allTemplates(state, pool) {
    var disabled = (state && state.disabledTemplates) || [];
    var custom = (state && state.customTemplates) || [];
    var out = [], i;
    for (i = 0; i < TEMPLATES.length; i++) if (usable(state, TEMPLATES[i], pool, disabled)) out.push(TEMPLATES[i]);
    for (i = 0; i < custom.length; i++) if (usable(state, custom[i], pool, disabled)) out.push(custom[i]);
    return out;
  }

  // Habits issued unconditionally every day, outside the random draw.
  function alwaysTemplates(state) {
    var pool = allTemplates(state, 'daily'), out = [];
    for (var i = 0; i < pool.length; i++) {
      if (pool[i].always && !isFrozen(state, pool[i].categoryId, pool[i].subId)) out.push(pool[i]);
    }
    return out;
  }

  function buildQuest(tpl, level, bonus, dateKey, salt, weekly) {
    var baseTarget = weekly ? (tpl.weeklyTarget || tpl.baseTarget * 5) : tpl.baseTarget;
    var baseExp    = weekly ? (tpl.weeklyExp    || tpl.baseExp * 4)    : tpl.baseExp;
    var target = scaleTarget(baseTarget, level);
    // A one-off task reads as an instruction, not a count: "Shower", not
    // "Shower (1 times)".
    var text = tpl.text.indexOf('{t}') !== -1 ? tpl.text.replace('{t}', target)
             : target === 1 ? tpl.text
             : tpl.text + ' (' + target + ' ' + (tpl.unit || '') + ')';
    return {
      id: 'q_' + dateKey + '_' + tpl.id + '_' + (salt || 0),
      templateId: tpl.id,
      categoryId: tpl.categoryId,
      subId: tpl.subId || null,
      habit: !!tpl.always,
      text: text,
      how: tpl.how || '',
      target: target,
      progress: 0,
      mode: tpl.mode,
      unit: tpl.unit,
      exp: scaleExp(baseExp, level, bonus),
      done: false
    };
  }

  function pick(list, rng) { return list[Math.floor(rng() * list.length)]; }

  // `always` templates never enter the random draw — they are issued directly.
  function templatesFor(state, categoryId, exclude, pool) {
    var pool_ = allTemplates(state, pool), out = [];
    for (var i = 0; i < pool_.length; i++) {
      if (pool_[i].always) continue;
      if (pool_[i].categoryId === categoryId && exclude.indexOf(pool_[i].id) === -1) out.push(pool_[i]);
    }
    return out;
  }

  function unusedTemplates(state, exclude, pool) {
    var pool_ = allTemplates(state, pool), out = [];
    for (var i = 0; i < pool_.length; i++) {
      if (pool_[i].always) continue;
      if (exclude.indexOf(pool_[i].id) === -1 && !isFrozen(state, pool_[i].categoryId)) out.push(pool_[i]);
    }
    return out;
  }

  function rollDaily(state, dateKey, rng) {
    var r = rng || Math.random;
    var cats = activeCategories(state);
    if (!cats.length) return [];
    var want = Perks.dailyQuestCount(state);
    var used = [], out = [], i;

    var habits = alwaysTemplates(state);
    for (i = 0; i < habits.length; i++) {
      used.push(habits[i].id);
      out.push(buildQuest(habits[i], levelOf(state, habits[i].categoryId),
                          Perks.questRewardBonus(state, habits[i].categoryId), dateKey, out.length, false));
    }
    want += habits.length;
    for (i = 0; i < cats.length && out.length < want; i++) {
      var cid = cats[i].id;
      var tpls = templatesFor(state, cid, used, 'daily');
      if (!tpls.length) continue;
      var tpl = pick(tpls, r);
      used.push(tpl.id);
      out.push(buildQuest(tpl, levelOf(state, cid), Perks.questRewardBonus(state, cid), dateKey, out.length, false));
    }
    var guard = 0;
    while (out.length < want && guard++ < 50) {
      var cat = pick(cats, r);
      var wpool = templatesFor(state, cat.id, used, 'daily');
      if (!wpool.length) wpool = unusedTemplates(state, used, 'daily');
      if (!wpool.length) break;
      var wt = pick(wpool, r);
      used.push(wt.id);
      out.push(buildQuest(wt, levelOf(state, wt.categoryId), Perks.questRewardBonus(state, wt.categoryId), dateKey, out.length, false));
    }
    return out;
  }

  function rollWeekly(state, wk, rng) {
    var r = rng || Math.random;
    var cats = activeCategories(state);
    if (!cats.length) return [];
    var used = [], out = [], guard = 0;
    while (out.length < 3 && guard++ < 50) {
      var cat = pick(cats, r);
      var tpls = templatesFor(state, cat.id, used, 'weekly');
      if (!tpls.length) tpls = unusedTemplates(state, used, 'weekly');
      if (!tpls.length) break;
      var tpl = pick(tpls, r);
      used.push(tpl.id);
      var quest = buildQuest(tpl, levelOf(state, tpl.categoryId), Perks.questRewardBonus(state, tpl.categoryId), wk, out.length, true);
      quest.weekly = true;
      out.push(quest);
    }
    return out;
  }

  function addProgress(quest, amount) {
    quest.progress = Math.min(quest.target, quest.progress + amount);
    if (quest.progress >= quest.target) quest.done = true;
    return { completed: quest.done };
  }

  function autoAdvance(questList, categoryId, minutes) {
    var touched = [];
    for (var i = 0; i < questList.length; i++) {
      var quest = questList[i];
      if (quest.done || quest.mode !== 'time' || quest.categoryId !== categoryId) continue;
      addProgress(quest, minutes);
      touched.push(quest.id);
    }
    return touched;
  }

  function rerollQuest(state, questId, rng) {
    var r = rng || Math.random;
    var list = state.daily.quests, idx = -1;
    for (var i = 0; i < list.length; i++) if (list[i].id === questId) idx = i;
    if (idx === -1) return { ok: false, error: 'Quest not found.' };
    if (list[idx].done) return { ok: false, error: 'That quest is already complete.' };
    // Standing habits are issued every day rather than drawn, so there is
    // nothing to swap them for.
    if (list[idx].habit) return { ok: false, error: 'Habits are issued every day and cannot be re-rolled.' };
    var p = state.player.rerolls;
    if (p.free <= 0 && p.purchased <= 0) return { ok: false, error: 'No re-rolls left. Buy one in the shop for 150 Gold.' };
    var used = [];
    for (var j = 0; j < list.length; j++) used.push(list[j].templateId);
    var cid = list[idx].categoryId;
    var tpls = templatesFor(state, cid, used, 'daily');
    if (!tpls.length) return { ok: false, error: 'No other quests available in that category.' };
    var tpl = pick(tpls, r);
    if (p.free > 0) p.free -= 1; else p.purchased -= 1;
    list[idx] = buildQuest(tpl, levelOf(state, cid), Perks.questRewardBonus(state, cid), state.daily.date, idx, false);
    return { ok: true };
  }

  // Grouping and ordering ---------------------------------------------------

  var SORTS = [
    { id: 'custom',   label: 'My order' },
    { id: 'todo',     label: 'Unfinished first' },
    { id: 'exp-desc', label: 'Biggest reward first' },
    { id: 'exp-asc',  label: 'Smallest reward first' }
  ];

  // Stable: equal keys keep their existing relative order, so sorting never
  // scrambles a hand-made arrangement more than it has to.
  function sortQuests(list, mode) {
    var decorated = list.map(function (q, i) { return { q: q, i: i }; });
    var key;
    if (mode === 'todo')          key = function (d) { return d.q.done ? 1 : 0; };
    else if (mode === 'exp-desc') key = function (d) { return -d.q.exp; };
    else if (mode === 'exp-asc')  key = function (d) { return d.q.exp; };
    else return list.slice();
    decorated.sort(function (a, b) {
      var ka = key(a), kb = key(b);
      return ka === kb ? a.i - b.i : (ka < kb ? -1 : 1);
    });
    return decorated.map(function (d) { return d.q; });
  }

  // One group per category, in the category's own order. Categories with no
  // quests today are omitted; quests whose category is gone land in a trailing
  // group so they are never silently swallowed.
  function groupQuests(state, list, mode) {
    var groups = [], index = {}, i;
    for (i = 0; i < state.categories.length; i++) {
      var c = state.categories[i];
      var g = { id: c.id, name: c.name, quests: [], cleared: 0 };
      index[c.id] = g;
      groups.push(g);
    }
    for (i = 0; i < list.length; i++) {
      var q = list[i];
      var g2 = index[q.categoryId];
      if (!g2) {
        g2 = { id: q.categoryId, name: q.categoryId, quests: [], cleared: 0, orphan: true };
        index[q.categoryId] = g2;
        groups.push(g2);
      }
      g2.quests.push(q);
      if (q.done) g2.cleared++;
    }
    var out = [];
    for (i = 0; i < groups.length; i++) {
      if (!groups[i].quests.length) continue;
      groups[i].quests = sortQuests(groups[i].quests, mode);
      groups[i].total = groups[i].quests.length;
      out.push(groups[i]);
    }
    return out;
  }

  // Swap a quest with its neighbour inside its own category. Returns whether
  // anything moved so the caller can skip a needless repaint.
  function moveQuest(list, questId, delta) {
    var at = -1, i;
    for (i = 0; i < list.length; i++) if (list[i].id === questId) at = i;
    if (at === -1) return false;
    var cid = list[at].categoryId;
    var target = -1;
    for (i = at + delta; i >= 0 && i < list.length; i += delta) {
      if (list[i].categoryId === cid) { target = i; break; }
    }
    if (target === -1) return false;
    var tmp = list[at];
    list[at] = list[target];
    list[target] = tmp;
    return true;
  }

  function moveCategory(state, categoryId, delta) {
    var at = -1;
    for (var i = 0; i < state.categories.length; i++) if (state.categories[i].id === categoryId) at = i;
    if (at === -1) return false;
    var to = at + delta;
    if (to < 0 || to >= state.categories.length) return false;
    var tmp = state.categories[at];
    state.categories[at] = state.categories[to];
    state.categories[to] = tmp;
    return true;
  }

  // Penalties ---------------------------------------------------------------

  function penaltyFor(state, quest) {
    return Math.round(0.25 * quest.exp * Perks.penaltyMultiplier(state));
  }

  function resolveDay(state, dateKey) {
    var type = Cal.dayType(state, dateKey);
    if (type !== 'normal') {
      return { skipped: true, reason: type, losses: [], failed: [], penaltyQuest: state.daily.penaltyQuest,
               streakBroken: false, streakSaved: false, perfect: false };
    }
    var quests = state.daily.quests || [];
    var failed = [], losses = [], counted = 0;
    var streakBefore = state.player.streak;
    var habits = 0, habitsDone = 0;
    for (var h = 0; h < quests.length; h++) {
      if (!quests[h].habit) continue;
      habits++;
      if (quests[h].done) habitsDone++;
    }
    if (habits && habits === habitsDone) state.stats.upkeepDays = (state.stats.upkeepDays || 0) + 1;
    for (var i = 0; i < quests.length; i++) {
      // A category frozen since the roll no longer counts for or against you.
      if (isFrozen(state, quests[i].categoryId, quests[i].subId)) continue;
      counted++;
      if (quests[i].done) continue;
      failed.push(quests[i]);
      var cat = categoryById(state, quests[i].categoryId);
      if (!cat) continue;
      var cost = penaltyFor(state, quests[i]);
      var removed = Engine.deductExp(cat, cost);
      losses.push({ categoryId: cat.id, subId: null, amount: removed });
      // Sub-quests credit both tracks, so they cost both too.
      var sub = subById(state, quests[i].categoryId, quests[i].subId);
      if (sub) {
        losses.push({ categoryId: cat.id, subId: sub.id, amount: Engine.deductExp(sub, cost) });
      }
    }
    if (!failed.length) {
      if (counted) {
        state.player.streak += 1;
        if (state.player.streak > (state.player.bestStreak || 0)) state.player.bestStreak = state.player.streak;
        state.stats.daysPerfect = (state.stats.daysPerfect || 0) + 1;
      }
      return { skipped: false, reason: 'perfect', losses: [], failed: [], penaltyQuest: state.daily.penaltyQuest,
               streakBroken: false, streakSaved: false, perfect: true };
    }
    var saved = false;
    if (state.player.streakSaves && state.player.streakSaves.remaining > 0) {
      state.player.streakSaves.remaining -= 1;
      saved = true;
    } else {
      state.player.streak = 0;
    }
    var worst = failed[0];
    for (var j = 1; j < failed.length; j++) if (failed[j].exp > worst.exp) worst = failed[j];
    var newTarget = Math.max(1, Math.round(worst.target * 1.5));
    var pq = {
      id: 'pq_' + dateKey, templateId: worst.templateId, categoryId: worst.categoryId,
      text: worst.text.replace(/\d+/, String(newTarget)),
      how: worst.how || '',
      target: newTarget, progress: 0,
      mode: worst.mode, unit: worst.unit, exp: worst.exp, done: false, isPenalty: true
    };
    state.daily.penaltyQuest = pq;
    state.lastPenalty = { date: dateKey, losses: losses, streakBefore: streakBefore, streakSaved: saved };
    return { skipped: false, reason: 'failed', losses: losses, failed: failed, penaltyQuest: pq,
             streakBroken: !saved, streakSaved: saved, perfect: false };
  }

  // Hand back whatever the last penalty took. Awarded rather than added to the
  // exp field directly: by the time this runs you may have earned more since,
  // and a raw addition would push the bar past its threshold without levelling.
  function undoLastPenalty(state) {
    var lp = state.lastPenalty;
    if (!lp) return { refunded: 0, streakRestored: false };
    var refunded = 0;
    for (var i = 0; i < lp.losses.length; i++) {
      var target = lp.losses[i].subId
        ? subById(state, lp.losses[i].categoryId, lp.losses[i].subId)
        : categoryById(state, lp.losses[i].categoryId);
      if (!target) continue;
      Engine.awardExp(target, lp.losses[i].amount);
      refunded += lp.losses[i].amount;
    }
    state.player.streak = lp.streakBefore;
    if (lp.streakSaved && state.player.streakSaves) state.player.streakSaves.remaining += 1;
    state.lastPenalty = null;
    return { refunded: refunded, streakRestored: true };
  }

  function revertPenalty(state, dateKey) {
    var lp = state.lastPenalty;
    if (!lp || lp.date !== dateKey) return { ok: false, refunded: 0 };
    var res = undoLastPenalty(state);
    state.daily.penaltyQuest = null;
    return { ok: true, refunded: res.refunded };
  }

  // The dev switch: wipe the punishment whatever day it came from. Clears the
  // penalty quest even when there is no recorded penalty to reverse, so a
  // stranded quest from an older save can always be cleared.
  function clearPunishment(state) {
    var had = !!(state.daily && state.daily.penaltyQuest);
    var res = undoLastPenalty(state);
    if (state.daily) state.daily.penaltyQuest = null;
    return {
      hadPenaltyQuest: had,
      refunded: res.refunded,
      streakRestored: res.streakRestored,
      changed: had || res.refunded > 0 || res.streakRestored
    };
  }

  function resolveWeek(state, quests) {
    var losses = [];
    for (var i = 0; i < quests.length; i++) {
      if (quests[i].done) continue;
      if (isFrozen(state, quests[i].categoryId, quests[i].subId)) continue;
      var cat = categoryById(state, quests[i].categoryId);
      if (!cat) continue;
      var cost = penaltyFor(state, quests[i]);
      losses.push({ categoryId: cat.id, subId: null, amount: Engine.deductExp(cat, cost) });
      var sub = subById(state, quests[i].categoryId, quests[i].subId);
      if (sub) losses.push({ categoryId: cat.id, subId: sub.id, amount: Engine.deductExp(sub, cost) });
    }
    return { losses: losses };
  }

  // Gates -------------------------------------------------------------------

  function maybeOpenGate(state, dateKey, nowMs, rng) {
    if (state.gate) return null;
    if (Cal.dayType(state, dateKey) !== 'normal') return null;
    var cats = activeCategories(state);
    if (!cats.length) return null;
    var r = rng || Math.random;
    if (r() >= GATE_CHANCE) return null;
    var rank = Engine.rankFor(Engine.totalLevels(state));
    var mult = 1 + 0.35 * Engine.rankIndex(rank);
    var tasks = [], used = [];
    for (var i = 0; i < 3; i++) {
      var cat = pick(cats, r);
      var tpls = templatesFor(state, cat.id, used, 'daily');
      if (!tpls.length) tpls = unusedTemplates(state, used, 'daily');
      if (!tpls.length) break;
      var tpl = pick(tpls, r);
      used.push(tpl.id);
      var target = scaleTarget(tpl.baseTarget, levelOf(state, tpl.categoryId));
      var text = tpl.text.indexOf('{t}') === -1 ? tpl.text + ' (' + target + ')' : tpl.text.replace('{t}', target);
      tasks.push({ text: text, how: tpl.how || '', done: false });
    }
    if (tasks.length < 3) return null;
    return {
      id: 'gate_' + nowMs,
      name: pick(GATE_NAMES, r),
      rank: rank,
      tasks: tasks,
      expiresAt: nowMs + 86400000,
      exp: Math.round(3 * Perks.dailyQuestCount(state) * 55 * mult),
      gold: Math.round(3 * Perks.dailyQuestCount(state) * 11 * mult)
    };
  }

  function gateExpired(gate, nowMs) { return !gate || nowMs > gate.expiresAt; }

  // Main quests -------------------------------------------------------------

  function uid(prefix) {
    return prefix + '_' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
  }

  function newMainQuest(f) {
    var ms = [];
    for (var i = 0; i < (f.milestones || []).length; i++) {
      ms.push({ id: uid('ms') + i, text: f.milestones[i].text, exp: f.milestones[i].exp || 0, done: false });
    }
    return {
      id: uid('mq'), name: f.name, categoryId: f.categoryId, description: f.description || '',
      milestones: ms, deadline: f.deadline || null,
      exp: f.exp || 0, gold: f.gold || 0,
      boss: f.boss ? { name: f.boss.name, exp: f.boss.exp || 0, gold: f.boss.gold || 0, attempts: 0, defeated: false } : null,
      status: 'active'
    };
  }

  function findMain(state, id) {
    for (var i = 0; i < state.mainQuests.length; i++) if (state.mainQuests[i].id === id) return state.mainQuests[i];
    return null;
  }

  function completeMilestone(state, questId, milestoneId) {
    var quest = findMain(state, questId);
    if (!quest) return { exp: 0, gold: 0, categoryId: null, questComplete: false, bossUnlocked: false };
    var exp = 0, gold = 0, all = true;
    for (var i = 0; i < quest.milestones.length; i++) {
      if (quest.milestones[i].id === milestoneId && !quest.milestones[i].done) {
        quest.milestones[i].done = true;
        exp = quest.milestones[i].exp;
      }
      if (!quest.milestones[i].done) all = false;
    }
    var bossUnlocked = false, questComplete = false;
    if (all) {
      if (quest.boss) {
        bossUnlocked = true;
      } else {
        quest.status = 'completed';
        questComplete = true;
        exp += quest.exp;
        gold += quest.gold;
      }
    }
    return { exp: exp, gold: gold, categoryId: quest.categoryId, questComplete: questComplete, bossUnlocked: bossUnlocked };
  }

  function resolveBoss(state, questId, victory) {
    var quest = findMain(state, questId);
    if (!quest || !quest.boss) return { exp: 0, gold: 0, lost: 0, categoryId: null, retryReward: 0 };
    if (!victory) {
      quest.boss.attempts += 1;
      quest.boss.defeated = true;
      var lost = Math.round(0.25 * quest.boss.exp * Perks.penaltyMultiplier(state));
      var cat = categoryById(state, quest.categoryId);
      var removed = cat ? Engine.deductExp(cat, lost) : 0;
      return { exp: 0, gold: 0, lost: removed, categoryId: quest.categoryId,
               retryReward: Perks.bossRetryReward(state) };
    }
    var factor = quest.boss.defeated ? Perks.bossRetryReward(state) : 1;
    quest.status = 'completed';
    state.stats.bossesCleared = (state.stats.bossesCleared || 0) + 1;
    return {
      exp: Math.round(quest.boss.exp * factor) + quest.exp,
      gold: Math.round(quest.boss.gold * factor) + quest.gold,
      lost: 0, categoryId: quest.categoryId, retryReward: factor
    };
  }

  return {
    TEMPLATES: TEMPLATES, GATE_CHANCE: GATE_CHANCE, SORTS: SORTS,
    sortQuests: sortQuests, groupQuests: groupQuests,
    moveQuest: moveQuest, moveCategory: moveCategory,
    scaleTarget: scaleTarget, scaleExp: scaleExp, buildQuest: buildQuest,
    allTemplates: allTemplates, alwaysTemplates: alwaysTemplates,
    activeCategories: activeCategories, isFrozen: isFrozen,
    subById: subById,
    rollDaily: rollDaily, rollWeekly: rollWeekly, addProgress: addProgress,
    autoAdvance: autoAdvance, rerollQuest: rerollQuest,
    resolveDay: resolveDay, resolveWeek: resolveWeek, revertPenalty: revertPenalty,
    clearPunishment: clearPunishment,
    maybeOpenGate: maybeOpenGate, gateExpired: gateExpired,
    newMainQuest: newMainQuest, completeMilestone: completeMilestone, resolveBoss: resolveBoss,
    findMain: findMain, categoryById: categoryById
  };
})();

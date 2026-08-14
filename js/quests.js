var Quests = (function () {
  'use strict';

  var TEMPLATES = [
    { id: 'p-workout',  categoryId: 'physical', text: 'Complete a {t}-minute workout',  mode: 'time',  unit: 'min',      baseTarget: 30, baseExp: 60 },
    { id: 'p-pushups',  categoryId: 'physical', text: 'Do {t} push-ups',                mode: 'count', unit: 'reps',     baseTarget: 50, baseExp: 50 },
    { id: 'p-cardio',   categoryId: 'physical', text: 'Get {t} minutes of cardio',      mode: 'time',  unit: 'min',      baseTarget: 20, baseExp: 45 },
    { id: 'a-study',    categoryId: 'academic', text: 'Study for {t} minutes',          mode: 'time',  unit: 'min',      baseTarget: 45, baseExp: 70 },
    { id: 'a-problems', categoryId: 'academic', text: 'Solve {t} problems',             mode: 'count', unit: 'problems', baseTarget: 10, baseExp: 60 },
    { id: 'a-review',   categoryId: 'academic', text: 'Review notes for {t} minutes',   mode: 'time',  unit: 'min',      baseTarget: 20, baseExp: 40 },
    { id: 'm-meditate', categoryId: 'mind',     text: 'Meditate for {t} minutes',       mode: 'time',  unit: 'min',      baseTarget: 10, baseExp: 40 },
    { id: 'm-journal',  categoryId: 'mind',     text: 'Write {t} journal entry',        mode: 'count', unit: 'entries',  baseTarget: 1,  baseExp: 35 },
    { id: 'm-focus',    categoryId: 'mind',     text: 'Deep focus block of {t} minutes',mode: 'time',  unit: 'min',      baseTarget: 25, baseExp: 55 },
    { id: 'x-read',     categoryId: 'personal', text: 'Read {t} pages',                 mode: 'count', unit: 'pages',    baseTarget: 20, baseExp: 50 },
    { id: 'x-notes',    categoryId: 'personal', text: 'Take notes on {t} chapter',      mode: 'count', unit: 'chapters', baseTarget: 1,  baseExp: 45 },
    { id: 'x-pvp',      categoryId: 'personal', text: 'Play {t} PvP matches',           mode: 'count', unit: 'matches',  baseTarget: 5,  baseExp: 40 }
  ];

  var GATE_CHANCE = 0.12;
  var GATE_NAMES = ['Lesser Gate', 'Hollow Gate', 'Crimson Gate', 'Frozen Gate', 'Shadow Gate'];

  function scaleTarget(base, level) {
    return Math.max(1, Math.round(base * (1 + 0.06 * (level - 1))));
  }

  function scaleExp(base, level, bonus) {
    return Math.round(base * (1 + 0.04 * (level - 1)) * (1 + (bonus || 0)));
  }

  function levelOf(state, categoryId) {
    for (var i = 0; i < state.categories.length; i++) {
      if (state.categories[i].id === categoryId) return state.categories[i].level;
    }
    return 1;
  }

  function categoryById(state, id) {
    for (var i = 0; i < state.categories.length; i++) if (state.categories[i].id === id) return state.categories[i];
    return null;
  }

  function buildQuest(tpl, level, bonus, dateKey, salt) {
    var target = scaleTarget(tpl.baseTarget, level);
    return {
      id: 'q_' + dateKey + '_' + tpl.id + '_' + (salt || 0),
      templateId: tpl.id,
      categoryId: tpl.categoryId,
      text: tpl.text.replace('{t}', target),
      target: target,
      progress: 0,
      mode: tpl.mode,
      unit: tpl.unit,
      exp: scaleExp(tpl.baseExp, level, bonus),
      done: false
    };
  }

  function pick(list, rng) { return list[Math.floor(rng() * list.length)]; }

  function templatesFor(categoryId, exclude) {
    var out = [];
    for (var i = 0; i < TEMPLATES.length; i++) {
      if (TEMPLATES[i].categoryId === categoryId && exclude.indexOf(TEMPLATES[i].id) === -1) out.push(TEMPLATES[i]);
    }
    return out;
  }

  function unusedTemplates(exclude) {
    var out = [];
    for (var i = 0; i < TEMPLATES.length; i++) if (exclude.indexOf(TEMPLATES[i].id) === -1) out.push(TEMPLATES[i]);
    return out;
  }

  function rollDaily(state, dateKey, rng) {
    var r = rng || Math.random;
    var want = Perks.dailyQuestCount(state);
    var used = [], out = [];
    for (var i = 0; i < state.categories.length && out.length < want; i++) {
      var cid = state.categories[i].id;
      var pool = templatesFor(cid, used);
      if (!pool.length) continue;
      var tpl = pick(pool, r);
      used.push(tpl.id);
      out.push(buildQuest(tpl, levelOf(state, cid), Perks.questRewardBonus(state, cid), dateKey, out.length));
    }
    while (out.length < want) {
      var cat = pick(state.categories, r);
      var wpool = templatesFor(cat.id, used);
      if (!wpool.length) wpool = unusedTemplates(used);
      if (!wpool.length) break;
      var wt = pick(wpool, r);
      used.push(wt.id);
      out.push(buildQuest(wt, levelOf(state, wt.categoryId), Perks.questRewardBonus(state, wt.categoryId), dateKey, out.length));
    }
    return out;
  }

  function rollWeekly(state, wk, rng) {
    var r = rng || Math.random;
    var used = [], out = [];
    while (out.length < 3) {
      var cat = pick(state.categories, r);
      var pool = templatesFor(cat.id, used);
      if (!pool.length) pool = unusedTemplates(used);
      if (!pool.length) break;
      var tpl = pick(pool, r);
      used.push(tpl.id);
      var big = { id: tpl.id, categoryId: tpl.categoryId, text: tpl.text, mode: tpl.mode, unit: tpl.unit,
                  baseTarget: tpl.baseTarget * 5, baseExp: tpl.baseExp * 4 };
      var quest = buildQuest(big, levelOf(state, tpl.categoryId), Perks.questRewardBonus(state, tpl.categoryId), wk, out.length);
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
    var p = state.player.rerolls;
    if (p.free <= 0 && p.purchased <= 0) return { ok: false, error: 'No re-rolls left. Buy one in the shop for 150 Gold.' };
    var used = [];
    for (var j = 0; j < list.length; j++) used.push(list[j].templateId);
    var cid = list[idx].categoryId;
    var pool = templatesFor(cid, used);
    if (!pool.length) return { ok: false, error: 'No other quests available in that category.' };
    var tpl = pick(pool, r);
    if (p.free > 0) p.free -= 1; else p.purchased -= 1;
    list[idx] = buildQuest(tpl, levelOf(state, cid), Perks.questRewardBonus(state, cid), state.daily.date, idx);
    return { ok: true };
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
    var failed = [], losses = [];
    var streakBefore = state.player.streak;
    for (var i = 0; i < quests.length; i++) {
      if (quests[i].done) continue;
      failed.push(quests[i]);
      var cat = categoryById(state, quests[i].categoryId);
      if (!cat) continue;
      var removed = Engine.deductExp(cat, penaltyFor(state, quests[i]));
      losses.push({ categoryId: cat.id, amount: removed });
    }
    if (!failed.length) {
      if (quests.length) {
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
      target: newTarget, progress: 0,
      mode: worst.mode, unit: worst.unit, exp: worst.exp, done: false, isPenalty: true
    };
    state.daily.penaltyQuest = pq;
    // Recorded so a retroactive rest day can undo exactly this penalty.
    state.lastPenalty = { date: dateKey, losses: losses, streakBefore: streakBefore, streakSaved: saved };
    return { skipped: false, reason: 'failed', losses: losses, failed: failed, penaltyQuest: pq,
             streakBroken: !saved, streakSaved: saved, perfect: false };
  }

  // Undo the penalty recorded for dateKey. Used when a rest day is spent
  // retroactively on yesterday.
  function revertPenalty(state, dateKey) {
    var lp = state.lastPenalty;
    if (!lp || lp.date !== dateKey) return { ok: false, refunded: 0 };
    var refunded = 0;
    for (var i = 0; i < lp.losses.length; i++) {
      var cat = categoryById(state, lp.losses[i].categoryId);
      if (!cat) continue;
      cat.exp += lp.losses[i].amount;
      refunded += lp.losses[i].amount;
    }
    state.player.streak = lp.streakBefore;
    if (lp.streakSaved && state.player.streakSaves) state.player.streakSaves.remaining += 1;
    state.daily.penaltyQuest = null;
    state.lastPenalty = null;
    return { ok: true, refunded: refunded };
  }

  function resolveWeek(state, quests) {
    var losses = [];
    for (var i = 0; i < quests.length; i++) {
      if (quests[i].done) continue;
      var cat = categoryById(state, quests[i].categoryId);
      if (!cat) continue;
      var removed = Engine.deductExp(cat, penaltyFor(state, quests[i]));
      losses.push({ categoryId: cat.id, amount: removed });
    }
    return { losses: losses };
  }

  // Gates -------------------------------------------------------------------

  function maybeOpenGate(state, dateKey, nowMs, rng) {
    if (state.gate) return null;
    if (Cal.dayType(state, dateKey) !== 'normal') return null;
    var r = rng || Math.random;
    if (r() >= GATE_CHANCE) return null;
    var rank = Engine.rankFor(Engine.totalLevels(state));
    var mult = 1 + 0.35 * Engine.rankIndex(rank);
    var tasks = [], used = [];
    for (var i = 0; i < 3; i++) {
      var cat = pick(state.categories, r);
      var pool = templatesFor(cat.id, used);
      if (!pool.length) pool = unusedTemplates(used);
      if (!pool.length) pool = TEMPLATES;
      var tpl = pick(pool, r);
      used.push(tpl.id);
      var target = scaleTarget(tpl.baseTarget, levelOf(state, tpl.categoryId));
      tasks.push({ text: tpl.text.replace('{t}', target), done: false });
    }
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
      return { exp: 0, gold: 0, lost: removed, categoryId: quest.categoryId, retryReward: 0.6 };
    }
    var factor = quest.boss.defeated ? 0.6 : 1;
    quest.status = 'completed';
    state.stats.bossesCleared = (state.stats.bossesCleared || 0) + 1;
    return {
      exp: Math.round(quest.boss.exp * factor) + quest.exp,
      gold: Math.round(quest.boss.gold * factor) + quest.gold,
      lost: 0, categoryId: quest.categoryId, retryReward: factor
    };
  }

  return {
    TEMPLATES: TEMPLATES, GATE_CHANCE: GATE_CHANCE,
    scaleTarget: scaleTarget, scaleExp: scaleExp, buildQuest: buildQuest,
    rollDaily: rollDaily, rollWeekly: rollWeekly, addProgress: addProgress,
    autoAdvance: autoAdvance, rerollQuest: rerollQuest,
    resolveDay: resolveDay, resolveWeek: resolveWeek, revertPenalty: revertPenalty,
    maybeOpenGate: maybeOpenGate, gateExpired: gateExpired,
    newMainQuest: newMainQuest, completeMilestone: completeMilestone, resolveBoss: resolveBoss,
    findMain: findMain, categoryById: categoryById
  };
})();

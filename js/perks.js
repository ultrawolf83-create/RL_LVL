var Perks = (function () {
  'use strict';

  var DEFS = [
    { id: 'conditioning',  name: 'Conditioning',      desc: '+5% Physical EXP',                  req: { type: 'category', categoryId: 'physical', level: 10 } },
    { id: 'iron-will',     name: 'Iron Will',         desc: 'Penalty EXP loss reduced 25%',      req: { type: 'category', categoryId: 'physical', level: 20 } },
    { id: 'discipline',    name: 'Discipline',        desc: 'Streak bonus cap +50% to +65%',     req: { type: 'category', categoryId: 'physical', level: 25 } },
    { id: 'overdrive',     name: 'Overdrive',         desc: 'Hard intensity 1.4 to 1.55',        req: { type: 'category', categoryId: 'physical', level: 30 } },
    { id: 'retention',     name: 'Retention',         desc: '+5% Academic EXP',                  req: { type: 'category', categoryId: 'academic', level: 10 } },
    { id: 'insight',       name: "Scholar's Insight", desc: 'Daily Academic quest rewards +15%', req: { type: 'category', categoryId: 'academic', level: 20 } },
    { id: 'polymath',      name: 'Polymath',          desc: '+5% EXP to all categories',         req: { type: 'category', categoryId: 'academic', level: 30 } },
    { id: 'curiosity',     name: 'Curiosity',         desc: '+5% Personal EXP',                  req: { type: 'category', categoryId: 'personal', level: 10 } },
    { id: 'merchant',      name: 'Merchant',          desc: 'Gold rate 20% to 28%',              req: { type: 'category', categoryId: 'personal', level: 20 } },
    { id: 'unbreakable',   name: 'Unbreakable',       desc: '1 free streak save per month',      req: { type: 'category', categoryId: 'personal', level: 25 } },
    { id: 'second-wind',   name: 'Second Wind',       desc: '+1 daily quest slot',               req: { type: 'category', categoryId: 'personal', level: 30 } },
    { id: 'reflexes',      name: 'Reflexes',          desc: '+5% Minecraft PvP EXP',             req: { type: 'category', categoryId: 'mcpvp',    level: 10 } },
    { id: 'clutch',        name: 'Clutch',            desc: 'Boss re-challenge pays 75%, not 60%', req: { type: 'category', categoryId: 'mcpvp',  level: 25 } },
    { id: 'gatekeeper',    name: 'Gatekeeper',        desc: '+1 free re-roll per week',          req: { type: 'rank', rank: 'C' } },
    { id: 'sovereign',     name: 'Sovereign',         desc: 'Monthly rest days 3 to 4',          req: { type: 'rank', rank: 'A' } }
  ];

  var SELF_BONUS = { physical: 'conditioning', academic: 'retention', personal: 'curiosity', mcpvp: 'reflexes' };

  function hasCategory(state, categoryId) {
    for (var i = 0; i < state.categories.length; i++) if (state.categories[i].id === categoryId) return true;
    return false;
  }

  function levelOf(state, categoryId) {
    for (var i = 0; i < state.categories.length; i++) {
      if (state.categories[i].id === categoryId) return state.categories[i].level;
    }
    return 0;
  }

  function met(state, req) {
    if (req.type === 'category') return levelOf(state, req.categoryId) >= req.level;
    return Engine.rankIndex(Engine.rankFor(Engine.totalLevels(state))) >= Engine.rankIndex(req.rank);
  }

  // A perk whose category has been deleted is hidden rather than shown as
  // permanently locked. Deleting a category should not leave dead entries.
  function relevant(state, def) {
    return def.req.type !== 'category' || hasCategory(state, def.req.categoryId);
  }

  function visibleDefs(state) {
    var out = [];
    for (var i = 0; i < DEFS.length; i++) if (relevant(state, DEFS[i])) out.push(DEFS[i]);
    return out;
  }

  function activePerks(state) {
    var out = [];
    for (var i = 0; i < DEFS.length; i++) {
      if (relevant(state, DEFS[i]) && met(state, DEFS[i].req)) out.push(DEFS[i]);
    }
    return out;
  }

  function has(state, id) {
    for (var i = 0; i < DEFS.length; i++) {
      if (DEFS[i].id === id) return relevant(state, DEFS[i]) && met(state, DEFS[i].req);
    }
    return false;
  }

  function expBonusFor(state, categoryId) {
    var bonus = 0;
    if (SELF_BONUS[categoryId] && has(state, SELF_BONUS[categoryId])) bonus += 0.05;
    if (has(state, 'polymath')) bonus += 0.05;
    return Math.round(bonus * 100) / 100;
  }

  function questRewardBonus(state, categoryId) {
    return (categoryId === 'academic' && has(state, 'insight')) ? 0.15 : 0;
  }

  return {
    DEFS: DEFS,
    visibleDefs: visibleDefs,
    activePerks: activePerks,
    has: has,
    expBonusFor: expBonusFor,
    questRewardBonus: questRewardBonus,
    penaltyMultiplier:  function (s) { return has(s, 'iron-will') ? 0.75 : 1; },
    goldRate:           function (s) { return has(s, 'merchant') ? 0.28 : 0.20; },
    streakCap:          function (s) { return has(s, 'discipline') ? 0.65 : 0.50; },
    dailyQuestCount:    function (s) { return has(s, 'second-wind') ? 6 : 5; },
    hardIntensity:      function (s) { return has(s, 'overdrive') ? 1.55 : 1.4; },
    weeklyRerolls:      function (s) { return has(s, 'gatekeeper') ? 2 : 1; },
    monthlyRestDays:    function (s) { return has(s, 'sovereign') ? 4 : 3; },
    monthlyStreakSaves: function (s) { return has(s, 'unbreakable') ? 1 : 0; },
    bossRetryReward:    function (s) { return has(s, 'clutch') ? 0.75 : 0.6; }
  };
})();

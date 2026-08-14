var Engine = (function () {
  'use strict';

  var BASE = 100;
  var GROWTH = 1.12;
  var INTENSITY = { light: 0.75, normal: 1.0, hard: 1.4 };
  var RANKS = [
    { rank: 'S', min: 80 }, { rank: 'A', min: 55 }, { rank: 'B', min: 35 },
    { rank: 'C', min: 20 }, { rank: 'D', min: 10 }, { rank: 'E', min: 0 }
  ];
  var RANK_ORDER = ['E', 'D', 'C', 'B', 'A', 'S'];

  // Levels are 0-indexed: a fresh category sits at LV 0 and needs BASE exp to
  // reach LV 1.
  function expToNext(level) {
    return Math.round(BASE * Math.pow(GROWTH, level));
  }

  function awardExp(category, amount) {
    var gained = Math.max(0, Math.round(amount));
    var levelsGained = [];
    category.exp += gained;
    var need = expToNext(category.level);
    while (category.exp >= need) {
      category.exp -= need;
      category.level += 1;
      levelsGained.push(category.level);
      need = expToNext(category.level);
    }
    return { gained: gained, levelsGained: levelsGained, newLevel: category.level };
  }

  function deductExp(category, amount) {
    var want = Math.max(0, Math.round(amount));
    var removed = Math.min(want, category.exp);
    category.exp -= removed;
    return removed;
  }

  function streakBonus(streak, cap) {
    var c = (typeof cap === 'number') ? cap : 0.50;
    return 1 + Math.min(0.05 * (streak || 0), c);
  }

  function computeExp(o) {
    var intensity = INTENSITY[o.intensity || 'normal'];
    if (o.intensity === 'hard' && typeof o.hardMultiplier === 'number') {
      intensity = o.hardMultiplier;
    }
    var raw = o.baseRate * o.amount
            * intensity
            * (1 + (o.perkBonus || 0))
            * streakBonus(o.streak || 0, o.streakCap);
    return Math.round(raw);
  }

  function totalLevels(state) {
    var sum = 0;
    for (var i = 0; i < state.categories.length; i++) sum += state.categories[i].level;
    return sum;
  }

  function rankFor(total) {
    for (var i = 0; i < RANKS.length; i++) {
      if (total >= RANKS[i].min) return RANKS[i].rank;
    }
    return 'E';
  }

  function rankIndex(rank) {
    var i = RANK_ORDER.indexOf(rank);
    return i < 0 ? 0 : i;
  }

  function progressPct(category) {
    var need = expToNext(category.level);
    return need <= 0 ? 0 : Math.max(0, Math.min(100, (category.exp / need) * 100));
  }

  return {
    BASE: BASE,
    GROWTH: GROWTH,
    INTENSITY: INTENSITY,
    RANK_ORDER: RANK_ORDER,
    expToNext: expToNext,
    awardExp: awardExp,
    deductExp: deductExp,
    streakBonus: streakBonus,
    computeExp: computeExp,
    totalLevels: totalLevels,
    rankFor: rankFor,
    rankIndex: rankIndex,
    progressPct: progressPct
  };
})();

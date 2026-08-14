var Awards = (function () {
  'use strict';

  function maxLevel(s) {
    var m = 0;
    for (var i = 0; i < s.categories.length; i++) if (s.categories[i].level > m) m = s.categories[i].level;
    return m;
  }

  function lvl(s, id) {
    for (var i = 0; i < s.categories.length; i++) if (s.categories[i].id === id) return s.categories[i].level;
    return 0;
  }

  function hasCat(s, id) {
    for (var i = 0; i < s.categories.length; i++) if (s.categories[i].id === id) return true;
    return false;
  }

  var DEFS = [
    { id: 'awakened',    name: 'Awakened',    desc: 'Reach Lv5 in any category',  isTitle: true,  check: function (s) { return maxLevel(s) >= 5; } },
    { id: 'iron-body',   name: 'Iron Body',   desc: 'Physical Lv20',              isTitle: true,  needs: 'physical', check: function (s) { return lvl(s, 'physical') >= 20; } },
    { id: 'scholar',     name: 'Scholar',     desc: 'Academic Lv20',              isTitle: true,  needs: 'academic', check: function (s) { return lvl(s, 'academic') >= 20; } },
    { id: 'bookwyrm',    name: 'Bookwyrm',    desc: 'Personal Lv20',              isTitle: true,  needs: 'personal', check: function (s) { return lvl(s, 'personal') >= 20; } },
    { id: 'duelist',     name: 'Duelist',     desc: 'Minecraft PvP Lv20',         isTitle: true,  needs: 'mcpvp',    check: function (s) { return lvl(s, 'mcpvp') >= 20; } },
    { id: 'immaculate',  name: 'Immaculate',  desc: '30 perfect upkeep days',     isTitle: true,  check: function (s) { return (s.stats.upkeepDays || 0) >= 30; } },
    { id: 'consistent',  name: 'Consistent',  desc: '7-day streak',               isTitle: true,  check: function (s) { return s.player.streak >= 7; } },
    { id: 'relentless',  name: 'Relentless',  desc: '30-day streak',              isTitle: true,  check: function (s) { return s.player.streak >= 30; } },
    { id: 'flawless',    name: 'Flawless',    desc: '7 perfect days',             isTitle: false, check: function (s) { return (s.stats.daysPerfect || 0) >= 7; } },
    { id: 'boss-slayer', name: 'Boss Slayer', desc: 'Clear 3 boss fights',        isTitle: true,  check: function (s) { return (s.stats.bossesCleared || 0) >= 3; } },
    { id: 'gate-runner', name: 'Gate Runner', desc: 'Clear 5 gates',              isTitle: true,  check: function (s) { return (s.stats.gatesCleared || 0) >= 5; } },
    { id: 'monarch',     name: 'Monarch',     desc: 'Reach Rank S',               isTitle: true,  check: function (s) { return Engine.rankFor(Engine.totalLevels(s)) === 'S'; } },
    { id: 'century',     name: 'Centurion',   desc: 'Log 100 activities',         isTitle: false, check: function (s) { return (s.stats.sessionsLogged || 0) >= 100; } },
    { id: 'deep-work',   name: 'Deep Diver',  desc: 'A 90-minute focus session',  isTitle: true,  check: function (s) { return (s.stats.longestFocusMin || 0) >= 90; } }
  ];

  // An achievement tied to a deleted category is hidden, not left dangling.
  function visibleDefs(state) {
    var out = [];
    for (var i = 0; i < DEFS.length; i++) {
      if (DEFS[i].needs && !hasCat(state, DEFS[i].needs)) continue;
      out.push(DEFS[i]);
    }
    return out;
  }

  function evaluate(state) {
    var fresh = [], defs = visibleDefs(state);
    for (var i = 0; i < defs.length; i++) {
      if (state.unlocked.indexOf(defs[i].id) !== -1) continue;
      if (defs[i].check(state)) { state.unlocked.push(defs[i].id); fresh.push(defs[i].id); }
    }
    return fresh;
  }

  function byId(id) {
    for (var i = 0; i < DEFS.length; i++) if (DEFS[i].id === id) return DEFS[i];
    return null;
  }

  return { DEFS: DEFS, visibleDefs: visibleDefs, evaluate: evaluate, byId: byId };
})();

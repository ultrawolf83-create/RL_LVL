var Store = (function () {
  'use strict';

  var KEY = 'rl_lvl_save';
  var CORRUPT_KEY = 'rl_lvl_save_corrupt';
  var VERSION = 8;

  var available = (function () {
    try {
      localStorage.setItem('__rl_probe__', '1');
      var ok = localStorage.getItem('__rl_probe__') === '1';
      localStorage.removeItem('__rl_probe__');
      return ok;
    } catch (e) { return false; }
  })();

  function cat(id, name, icon, activities, frozen, scale) {
    return { id: id, name: name, icon: icon, level: 0, exp: 0, frozen: !!frozen,
             scale: scale || 'level', activities: activities, subs: [] };
  }

  function act(id, name, mode, rate, unit) {
    return { id: id, name: name, mode: mode, rate: rate, unit: unit };
  }

  function defaults() {
    return {
      version: VERSION,
      player: {
        name: 'Hunter',
        gold: 0,
        equippedTitle: null,
        streak: 0,
        bestStreak: 0,
        lastActiveDate: null,
        restDays:    { periodKey: '', remaining: 3 },
        rerolls:     { periodKey: '', free: 1, purchased: 0 },
        streakSaves: { periodKey: '', remaining: 0 }
      },
      categories: [
        cat('physical', 'Physical', 'PHY', [
          act('lifting',  'Lifting',        'time',  1.0, 'min'),
          act('cardio',   'Cardio',         'time',  0.9, 'min'),
          act('sports',   'Sports / play',  'time',  0.8, 'min'),
          act('mobility', 'Mobility',       'time',  0.7, 'min')
        ]),
        // Frozen out of the box: school has not started yet.
        cat('academic', 'Academic', 'ACA', [
          act('study',    'Studying',            'time', 1.0, 'min'),
          act('problems', 'Problem sets',        'time', 1.2, 'min'),
          act('lecture',  'Lecture / class',     'time', 0.6, 'min'),
          act('review',   'Review / flashcards', 'time', 0.9, 'min')
        ], true),
        cat('personal', 'Personal', 'PSN', [
          act('reading',  'Reading',         'time', 0.9, 'min'),
          act('booknotes','Book notes',      'time', 1.1, 'min'),
          act('upkeep',   'Upkeep / chores', 'time', 0.6, 'min')
        ]),
        // scale 'tier': its sections use the community tier ladder
        // (LT5 through HT1) instead of numeric levels.
        cat('mcpvp', 'Minecraft PvP', 'PVP', [
          act('pvp-match',  'Ranked match played', 'count', 12,  'matches'),
          act('pvp-win',    'Match won',           'count', 25,  'wins'),
          act('pvp-train',  'Practice / training', 'time',  0.9, 'min'),
          act('pvp-aim',    'Aim training',        'time',  1.0, 'min'),
          act('pvp-review', 'VOD review',          'time',  0.9, 'min')
        ], false, 'tier')
      ],
      calendar: { unableRanges: [], restDaysUsed: [] },
      daily: { date: null, quests: [], penaltyQuest: null },
      weekly: { weekKey: null, quests: [] },
      gate: null,
      mainQuests: [],
      log: [],
      shop: {
        items: [
          { id: 'shop_reroll', name: 'Quest re-roll token', cost: 150, note: 'Swap one daily quest', builtin: true },
          { id: 'shop_game',   name: 'Game night',          cost: 500, note: 'An evening off, guilt-free' }
        ],
        purchases: []
      },
      unlocked: [],
      dayResults: {},
      dev: { paused: false },
      customTemplates: [],
      disabledTemplates: [],
      lastPenalty: null,
      lore: { read: [] },
      ui: { collapsed: {}, questSort: 'custom' },
      settings: { sound: true, systemVoice: true },
      stats: { totalExp: 0, sessionsLogged: 0, bossesCleared: 0, gatesCleared: 0, daysPerfect: 0, longestFocusMin: 0, upkeepDays: 0 },
      timer: null
    };
  }

  // v1 counted levels from 1; v2 counts from 0. Subtracting one preserves the
  // player's actual progress rather than silently gifting a level.
  function migrate(obj) {
    if (!obj || typeof obj !== 'object') return obj;
    if (obj.version === 1) {
      for (var i = 0; i < (obj.categories || []).length; i++) {
        obj.categories[i].level = Math.max(0, (obj.categories[i].level || 1) - 1);
        if (obj.categories[i].frozen === undefined) obj.categories[i].frozen = false;
      }
      obj.dev = obj.dev || { paused: false };
      obj.customTemplates = obj.customTemplates || [];
      obj.disabledTemplates = obj.disabledTemplates || [];
      // Live quests were built from the old templates, so they carry stale
      // targets and no requirement text. Clearing the period keys makes the
      // next boot roll a fresh set.
      if (obj.daily) { obj.daily.date = null; obj.daily.quests = []; }
      if (obj.weekly) { obj.weekly.weekKey = null; obj.weekly.quests = []; }
      obj.version = 2;
    }
    if (obj.version === 2) {
      for (var j = 0; j < (obj.categories || []).length; j++) {
        if (!obj.categories[j].subs) obj.categories[j].subs = [];
      }
      obj.dayResults = obj.dayResults || {};
      obj.version = 3;
    }
    if (obj.version === 3) {
      // Mind was retired. Drop it only if it was never used — deleting a
      // category someone has levelled is their call, not a migration's.
      var mind = null, k;
      for (k = 0; k < (obj.categories || []).length; k++) if (obj.categories[k].id === 'mind') mind = obj.categories[k];
      if (mind && mind.level === 0 && mind.exp === 0 && !(mind.subs || []).length) {
        var used = false;
        for (k = 0; k < (obj.log || []).length; k++) if (obj.log[k].categoryId === 'mind') used = true;
        if (!used) {
          obj.categories = obj.categories.filter(function (c) { return c.id !== 'mind'; });
        }
      }
      obj.stats = obj.stats || {};
      if (obj.stats.upkeepDays === undefined) obj.stats.upkeepDays = 0;
      if (obj.daily) { obj.daily.date = null; obj.daily.quests = []; }
      obj.version = 4;
    }
    if (obj.version === 4) {
      // Minecraft PvP graduated from a pair of Personal activities into its
      // own attribute. Existing log entries keep their denormalized activity
      // name, so history still reads correctly and banked EXP stays put.
      var has = false, m;
      for (m = 0; m < (obj.categories || []).length; m++) if (obj.categories[m].id === 'mcpvp') has = true;
      if (!has) {
        var fresh = defaults();
        for (m = 0; m < fresh.categories.length; m++) {
          if (fresh.categories[m].id === 'mcpvp') obj.categories.push(fresh.categories[m]);
        }
      }
      for (m = 0; m < (obj.categories || []).length; m++) {
        if (obj.categories[m].id !== 'personal') continue;
        obj.categories[m].activities = (obj.categories[m].activities || []).filter(function (a) {
          return a.id !== 'pvp' && a.id !== 'pvpwin';
        });
      }
      if (obj.daily) { obj.daily.date = null; obj.daily.quests = []; }
      if (obj.weekly) { obj.weekly.weekKey = null; obj.weekly.quests = []; }
      obj.version = 5;
    }
    if (obj.version === 5) {
      for (var t = 0; t < (obj.categories || []).length; t++) {
        if (obj.categories[t].scale) continue;
        obj.categories[t].scale = obj.categories[t].id === 'mcpvp' ? 'tier' : 'level';
      }
      obj.lore = obj.lore || { read: [] };
      obj.version = 6;
    }
    if (obj.version === 6) {
      // Tiered sections stop carrying an EXP track. Read each one's tier out
      // of the EXP it had, keep its position in that tier as its opening TR,
      // and treat where it stands now as its starting tier so the change
      // hands out no back-pay.
      for (var q = 0; q < (obj.categories || []).length; q++) {
        var tc = obj.categories[q];
        if (tc.scale !== 'tier') continue;
        for (var r = 0; r < (tc.subs || []).length; r++) {
          var sb = tc.subs[r];
          if (sb.tierId) continue;
          var lifetime = Engine.totalExp(sb);
          var tier = Tiers.TIERS[0];
          for (var z = 0; z < Tiers.TIERS.length; z++) if (lifetime >= Tiers.TIERS[z].min) tier = Tiers.TIERS[z];
          var next = Tiers.TIERS[Tiers.rankOf(tier) + 1];
          var pct = next ? ((lifetime - tier.min) / (next.min - tier.min)) * 100 : 100;
          sb.tierId = tier.id;
          sb.startTierId = tier.id;
          sb.peakTierId = tier.id;
          sb.tr = Tiers.clampTr(Math.round(pct) || 1);
          sb.level = 0;
          sb.exp = 0;
        }
      }
      obj.version = 7;
    }
    if (obj.version === 7) {
      // Sections gain their own scale so one can opt out of its parent's.
      for (var sc = 0; sc < (obj.categories || []).length; sc++) {
        var scCat = obj.categories[sc];
        for (var sd = 0; sd < (scCat.subs || []).length; sd++) {
          var sdSub = scCat.subs[sd];
          if (!sdSub.scale) sdSub.scale = scCat.scale === 'tier' ? 'tier' : 'level';
        }
      }
      obj.version = 8;
    }
    return obj;
  }

  function validate(obj) {
    if (!obj || typeof obj !== 'object') return { ok: false, error: 'Save is not an object.' };
    if (obj.version !== VERSION) return { ok: false, error: 'Unsupported save version: ' + obj.version + '.' };
    if (!Array.isArray(obj.categories) || !obj.categories.length) return { ok: false, error: 'Save has no categories.' };
    if (!obj.player || typeof obj.player !== 'object') return { ok: false, error: 'Save has no player block.' };
    for (var i = 0; i < obj.categories.length; i++) {
      var c = obj.categories[i];
      if (typeof c.id !== 'string' || typeof c.level !== 'number' || typeof c.exp !== 'number') {
        return { ok: false, error: 'Category ' + i + ' is malformed.' };
      }
    }
    return { ok: true };
  }

  // Fill in any keys added since the save was written, without clobbering data.
  function hydrate(saved) {
    var base = defaults();
    for (var k in base) {
      if (!Object.prototype.hasOwnProperty.call(base, k)) continue;
      if (saved[k] === undefined || saved[k] === null && k !== 'gate' && k !== 'timer') {
        saved[k] = base[k];
      }
    }
    for (var pk in base.player) {
      if (saved.player[pk] === undefined) saved.player[pk] = base.player[pk];
    }
    for (var sk in base.stats) {
      if (saved.stats[sk] === undefined) saved.stats[sk] = base.stats[sk];
    }
    for (var gk in base.settings) {
      if (saved.settings[gk] === undefined) saved.settings[gk] = base.settings[gk];
    }
    for (var uk in base.ui) {
      if (saved.ui[uk] === undefined) saved.ui[uk] = base.ui[uk];
    }
    return saved;
  }

  function load() {
    if (!available) {
      return { state: defaults(), warning: 'Browser storage is unavailable, so progress will be lost when this tab closes. Export your save from Records before you leave.' };
    }
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { raw = null; }
    if (!raw) return { state: defaults(), warning: null };
    var parsed;
    try { parsed = migrate(JSON.parse(raw)); }
    catch (e) {
      try { localStorage.setItem(CORRUPT_KEY, raw); } catch (e2) {}
      return { state: defaults(), warning: 'Your save could not be read and a fresh one was started. The damaged copy is preserved under rl_lvl_save_corrupt.' };
    }
    var v = validate(parsed);
    if (!v.ok) {
      try { localStorage.setItem(CORRUPT_KEY, raw); } catch (e3) {}
      return { state: defaults(), warning: v.error + ' A fresh save was started; the old copy is preserved under rl_lvl_save_corrupt.' };
    }
    return { state: hydrate(parsed), warning: null };
  }

  function save(state) {
    if (!available) return false;
    try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
    catch (e) { return false; }
  }

  // Write an already-serialised payload, so the autosave loop can compare
  // against the last write without serialising twice.
  function saveRaw(json) {
    if (!available) return false;
    try { localStorage.setItem(KEY, json); return true; }
    catch (e) { return false; }
  }

  // Rolling backups ---------------------------------------------------------
  //
  // Browser storage can be wiped by a reset or a privacy sweep, and manual
  // export is the kind of thing you remember the day after you needed it. Once
  // a day the current save is rotated into slot 1 and the older slots shuffle
  // down, so there are always three days of ground to fall back to.

  var BACKUP_KEYS = ['rl_lvl_backup_1', 'rl_lvl_backup_2', 'rl_lvl_backup_3'];

  function readBackup(key) {
    if (!available) return null;
    var raw;
    try { raw = localStorage.getItem(key); } catch (e) { return null; }
    if (!raw) return null;
    try {
      var wrapped = JSON.parse(raw);
      if (!wrapped || !wrapped.payload) return null;
      return { key: key, savedAt: wrapped.savedAt || null, bytes: raw.length, payload: wrapped.payload };
    } catch (e) { return null; }
  }

  function listBackups() {
    var out = [];
    for (var i = 0; i < BACKUP_KEYS.length; i++) {
      var b = readBackup(BACKUP_KEYS[i]);
      if (b) out.push({ key: b.key, savedAt: b.savedAt, bytes: b.bytes, slot: i + 1 });
    }
    return out;
  }

  // Returns true when a rotation happened. Refuses to back up a save that
  // does not validate, so a corrupt state cannot displace a good backup.
  function rotateBackups(state, todayKey) {
    if (!available) return false;
    if (!validate(state).ok) return false;
    var newest = readBackup(BACKUP_KEYS[0]);
    if (newest && newest.savedAt === todayKey) return false;
    try {
      for (var i = BACKUP_KEYS.length - 1; i > 0; i--) {
        var older = localStorage.getItem(BACKUP_KEYS[i - 1]);
        if (older) localStorage.setItem(BACKUP_KEYS[i], older);
      }
      localStorage.setItem(BACKUP_KEYS[0], JSON.stringify({
        savedAt: todayKey, payload: JSON.stringify(state)
      }));
      return true;
    } catch (e) { return false; }
  }

  function restoreBackup(key) {
    var b = readBackup(key);
    if (!b) return { ok: false, error: 'That backup is missing or unreadable.' };
    return importJSON(b.payload);
  }

  function exportJSON(state) { return JSON.stringify(state, null, 2); }

  // Which of two saves is further along. Running the app on a laptop and a
  // phone gives you two characters, and the way that ends badly is pasting the
  // stale one over the live one. This is what lets the import warn first.
  //
  // Lifetime EXP is the primary signal because it only ever goes up: penalties
  // reduce your bar, never the gross total. Log length and last-active date
  // break ties and catch the case where a save was edited rather than earned.
  function compareSaves(current, incoming) {
    function facts(s) {
      return {
        exp: (s && s.stats && s.stats.totalExp) || 0,
        entries: (s && s.log && s.log.length) || 0,
        last: (s && s.player && s.player.lastActiveDate) || ''
      };
    }
    var a = facts(current), b = facts(incoming);
    var reasons = [];
    if (b.exp !== a.exp) {
      reasons.push(b.exp > a.exp
        ? 'lifetime EXP ' + a.exp + ' → ' + b.exp
        : 'lifetime EXP drops ' + a.exp + ' → ' + b.exp);
    }
    if (b.entries !== a.entries) {
      reasons.push(b.entries > a.entries
        ? 'log ' + a.entries + ' → ' + b.entries + ' entries'
        : 'log loses ' + (a.entries - b.entries) + ' entries');
    }
    if (b.last && a.last && b.last !== a.last) {
      reasons.push('last active ' + a.last + ' → ' + b.last);
    }

    var verdict;
    if (b.exp > a.exp || (b.exp === a.exp && b.entries > a.entries)) verdict = 'newer';
    else if (b.exp < a.exp || b.entries < a.entries) verdict = 'older';
    else verdict = 'same';

    return { verdict: verdict, reasons: reasons, current: a, incoming: b };
  }

  function csvCell(value) {
    var s = value === undefined || value === null ? '' : String(value);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function toCsv(state, entries) {
    function catName(id) {
      for (var i = 0; i < state.categories.length; i++) if (state.categories[i].id === id) return state.categories[i].name;
      return id;
    }
    function subName(catId, subId) {
      for (var i = 0; i < state.categories.length; i++) {
        if (state.categories[i].id !== catId) continue;
        var subs = state.categories[i].subs || [];
        for (var j = 0; j < subs.length; j++) if (subs[j].id === subId) return subs[j].name;
      }
      return '';
    }
    var rows = ['date,attribute,section,activity,amount,unit,intensity,exp,gold,note,backdated,edited'];
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      rows.push([
        csvCell(e.forDate), csvCell(catName(e.categoryId)), csvCell(subName(e.categoryId, e.subId)),
        csvCell(e.activityName), csvCell(e.amount), csvCell(e.unit), csvCell(e.intensity),
        csvCell(e.exp), csvCell(e.gold), csvCell(e.note),
        csvCell(e.backdated ? 'yes' : ''), csvCell(e.edited ? 'yes' : '')
      ].join(','));
    }
    return rows.join('\n');
  }

  function importJSON(text) {
    var parsed;
    try { parsed = migrate(JSON.parse(text)); }
    catch (e) { return { ok: false, error: 'That file is not valid JSON.' }; }
    var v = validate(parsed);
    if (!v.ok) return { ok: false, error: v.error };
    return { ok: true, state: hydrate(parsed) };
  }

  function reset() {
    if (available) { try { localStorage.removeItem(KEY); } catch (e) {} }
    return defaults();
  }

  return {
    KEY: KEY, VERSION: VERSION, available: available, BACKUP_KEYS: BACKUP_KEYS,
    listBackups: listBackups, rotateBackups: rotateBackups, restoreBackup: restoreBackup,
    defaults: defaults, validate: validate, migrate: migrate, load: load, save: save, saveRaw: saveRaw,
    exportJSON: exportJSON, importJSON: importJSON, reset: reset,
    compareSaves: compareSaves, toCsv: toCsv
  };
})();

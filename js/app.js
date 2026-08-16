var App = (function () {
  'use strict';

  // Bumped when the app changes. Shown on the Dev tab so "am I running the
  // current code, or is something serving me a stale copy" is a question you
  // can answer by looking, rather than by guessing.
  var BUILD = '2026-08-16a';

  var state = null;
  var screen = 'status';
  var now = new Date();
  var ctx = {
    warning: null, logCat: null,
    calYear: now.getFullYear(), calMonth: now.getMonth(), calSelected: null
  };
  var levelQueue = [];
  var tickHandle = null;

  // Sound --------------------------------------------------------------------

  var audio = null;
  function tone(freqs, duration) {
    if (!state || !state.settings.sound) return;
    try {
      if (!audio) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        audio = new AC();
      }
      for (var i = 0; i < freqs.length; i++) {
        var osc = audio.createOscillator(), gain = audio.createGain();
        var start = audio.currentTime + i * (duration * 0.55);
        osc.type = 'triangle';
        osc.frequency.value = freqs[i];
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        osc.connect(gain); gain.connect(audio.destination);
        osc.start(start); osc.stop(start + duration + 0.02);
      }
    } catch (e) { /* audio is optional */ }
  }
  var sfx = {
    levelUp: function () { tone([523.25, 783.99], 0.34); },
    complete: function () { tone([659.25], 0.13); },
    penalty:  function () { tone([220, 146.83], 0.32); }
  };

  // Voice --------------------------------------------------------------------

  function say(systemText, plainText, kind) {
    UI.toast(state.settings.systemVoice ? systemText : (plainText || systemText), kind);
  }

  // Helpers ------------------------------------------------------------------

  // Autosave. Every second the whole state is serialised and written if it
  // differs from what is already on disk. Comparing the serialised form rather
  // than trusting a dirty flag means a mutation that forgets to call save()
  // still gets persisted — progress cannot be lost to a missed call.
  var lastWritten = null;
  var autosaveHandle = null;
  var lastSavedAt = 0;

  function flush() {
    if (!state) return false;
    var json;
    try { json = JSON.stringify(state); } catch (e) { return false; }
    if (json === lastWritten) return false;
    if (Store.saveRaw(json)) {
      lastWritten = json;
      lastSavedAt = Date.now();
      return true;
    }
    return false;
  }

  // Kept for call sites that want an immediate write; the interval would catch
  // it within a second regardless.
  function save() { flush(); }

  function startAutosave() {
    if (autosaveHandle) return;
    autosaveHandle = setInterval(flush, 1000);
    window.addEventListener('beforeunload', flush);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') flush();
    });
  }

  function paint() { UI.render(state, screen, ctx); }

  function categoryById(id) { return Quests.categoryById(state, id); }

  function activityById(categoryId, activityId) {
    var cat = categoryById(categoryId);
    if (!cat) return null;
    for (var i = 0; i < cat.activities.length; i++) if (cat.activities[i].id === activityId) return cat.activities[i];
    return null;
  }

  function flushLevelUps() {
    if (!levelQueue.length) { paint(); return; }
    var next = levelQueue.shift();
    sfx.levelUp();
    if (next.kind === 'lore') UI.loreOverlay(next.entry, flushLevelUps);
    else if (next.kind === 'tier') UI.tierUpOverlay(next.name, next.tier, flushLevelUps);
    else UI.levelUpOverlay(next.name, next.level, flushLevelUps);
  }

  // Records unseal on total level, so a level-up anywhere can surface one.
  function queueLore(before, after) {
    if (after <= before) return;
    var fresh = Lore.newlyUnlocked(before, after);
    for (var i = 0; i < fresh.length; i++) levelQueue.push({ kind: 'lore', entry: fresh[i] });
  }

  // EXP credited to a section also credits its parent category, so a section
  // is a second track through the same work rather than a competing one.
  function grantExp(categoryId, amount, subId) {
    var cat = categoryById(categoryId);
    if (!cat || amount <= 0) return;
    var beforeTotal = Engine.totalLevels(state);
    var res = Engine.awardExp(cat, amount);
    state.stats.totalExp += res.gained;
    var i;
    for (i = 0; i < res.levelsGained.length; i++) {
      levelQueue.push({ kind: 'level', name: cat.name, level: res.levelsGained[i] });
    }
    // A tiered section holds no EXP track — its standing is declared, not
    // earned — so logged work credits only the attribute. A practice section
    // under the same attribute still levels normally.
    var sub = Quests.subById(state, categoryId, subId);
    if (sub && Tiers.isTierSection(cat, sub)) sub = null;
    if (sub) {
      var sres = Engine.awardExp(sub, amount);
      for (i = 0; i < sres.levelsGained.length; i++) {
        levelQueue.push({ kind: 'level', name: cat.name + ' / ' + sub.name, level: sres.levelsGained[i] });
      }
    }
    queueLore(beforeTotal, Engine.totalLevels(state));
  }

  function goldFor(exp) {
    if (state.daily.penaltyQuest && !state.daily.penaltyQuest.done) return 0;
    return Math.round(exp * Perks.goldRate(state));
  }

  function afterChange() {
    var fresh = Awards.evaluate(state);
    for (var i = 0; i < fresh.length; i++) {
      var def = Awards.byId(fresh[i]);
      say('Title acquired: ' + def.name + '.', 'Achievement unlocked: ' + def.name, 'good');
    }
    save();
    flushLevelUps();
  }

  // Rollover -----------------------------------------------------------------

  function rollover(today) {
    var last = state.player.lastActiveDate;

    if (last && Cal.compare(today, last) < 0) {
      // Clock moved backwards. Don't punish; just resync.
      state.player.lastActiveDate = today;
      return;
    }

    if (last && last !== today && state.daily.quests.length) {
      var res = Quests.resolveDay(state, last);
      Cal.recordDayResult(state, last, res);
      if (res.skipped && res.reason === 'paused') {
        // Deliberately silent: the pause banner already says so on every screen.
      } else if (res.skipped) {
        say('Absence recorded. No penalty applied.', 'Rest or unable day — no penalty.', 'info');
      } else if (res.perfect) {
        say('All quests cleared. Streak is now ' + state.player.streak + '.', 'Perfect day. Streak ' + state.player.streak + '.', 'good');
      } else if (res.failed.length) {
        var lost = 0;
        for (var i = 0; i < res.losses.length; i++) lost += res.losses[i].amount;
        sfx.penalty();
        say('Penalty applied. ' + lost + ' EXP lost. Gold income suspended.',
            'Missed ' + res.failed.length + ' quests. Lost ' + lost + ' EXP.', 'bad');
        if (res.streakSaved) say('Streak save consumed. Streak preserved.', 'Streak saved.', 'good');
      }
    }

    if (state.daily.date !== today) {
      state.daily.date = today;
      state.daily.quests = Quests.rollDaily(state, today);
      if (state.daily.quests.length) {
        say('You have received ' + state.daily.quests.length + ' daily quests.', state.daily.quests.length + ' new daily quests.', 'info');
      }
    }

    var wk = Cal.weekKey(today);
    if (state.weekly.weekKey !== wk) {
      if (state.weekly.weekKey && state.weekly.quests.length) {
        var wres = Quests.resolveWeek(state, state.weekly.quests);
        if (wres.losses.length) {
          var wlost = 0;
          for (var w = 0; w < wres.losses.length; w++) wlost += wres.losses[w].amount;
          say('Weekly quests expired. ' + wlost + ' EXP lost.', 'Weekly quests missed. Lost ' + wlost + ' EXP.', 'bad');
        }
      }
      state.weekly.weekKey = wk;
      state.weekly.quests = Quests.rollWeekly(state, wk);
    }

    if (state.gate && Quests.gateExpired(state.gate, Date.now())) {
      state.gate = null;
      say('The gate has closed.', 'Gate expired.', 'info');
    }
    if (!state.gate && last !== today) {
      var gate = Quests.maybeOpenGate(state, today, Date.now());
      if (gate) {
        state.gate = gate;
        say('A gate has opened. ' + gate.name + ', rank ' + gate.rank + '.', 'A gate opened: ' + gate.name, 'info');
      }
    }

    state.player.lastActiveDate = today;
  }

  // Logging ------------------------------------------------------------------

  function logActivity(f) {
    var act = activityById(f.categoryId, f.activityId);
    if (!act) { UI.toast('Pick an activity first.', 'bad'); return; }
    if (!(f.amount > 0)) { UI.toast('Enter an amount greater than zero.', 'bad'); return; }

    var today = Cal.todayKey();
    var forDate = f.forDate || today;
    var backdated = forDate !== today;

    var exp = Engine.computeExp({
      baseRate: act.rate,
      amount: f.amount,
      intensity: f.intensity,
      perkBonus: Perks.expBonusFor(state, f.categoryId),
      streak: backdated ? 0 : state.player.streak,
      streakCap: Perks.streakCap(state),
      hardMultiplier: Perks.hardIntensity(state)
    });
    var gold = goldFor(exp);

    grantExp(f.categoryId, exp, f.subId);
    state.player.gold += gold;
    state.stats.sessionsLogged += 1;

    state.log.push({
      id: 'lg_' + Date.now() + '_' + state.log.length,
      ts: Date.now(), forDate: forDate,
      categoryId: f.categoryId, subId: f.subId || null,
      activityId: act.id, activityName: act.name,
      amount: f.amount, unit: act.unit, intensity: f.intensity,
      note: f.note || '', exp: exp, gold: gold, backdated: backdated
    });

    var questExp = 0;
    if (!backdated && act.mode === 'time') {
      questExp += payoutForAdvance(state.daily.quests, f.categoryId, f.amount);
      questExp += payoutForAdvance(state.weekly.quests, f.categoryId, f.amount);
    }

    say('+' + exp + ' EXP recorded.' + (gold ? ' +' + gold + ' Gold.' : '') +
        (questExp ? ' Quest cleared: +' + questExp + ' EXP.' : ''),
        '+' + exp + ' EXP' + (gold ? ', +' + gold + ' Gold' : '') +
        (questExp ? ' (+' + questExp + ' from quests)' : ''), 'good');
    afterChange();
  }

  // Auto-advancing a quest by logging time must pay the same reward as
  // clearing it by hand, otherwise logging silently costs you the quest EXP.
  function payoutForAdvance(list, categoryId, minutes) {
    var wasDone = [];
    for (var i = 0; i < list.length; i++) wasDone.push(list[i].done);
    Quests.autoAdvance(list, categoryId, minutes);
    var total = 0;
    for (var j = 0; j < list.length; j++) {
      if (wasDone[j] || !list[j].done) continue;
      grantExp(list[j].categoryId, list[j].exp, list[j].subId);
      state.player.gold += goldFor(list[j].exp);
      total += list[j].exp;
    }
    if (total) sfx.complete();
    return total;
  }

  // Timer --------------------------------------------------------------------

  function startTimer(categoryId, activityId, intensity, subId) {
    var act = activityById(categoryId, activityId);
    if (!act) { UI.toast('Pick an activity first.', 'bad'); return; }
    if (act.mode !== 'time') { UI.toast('The timer only works on time-based activities.', 'bad'); return; }
    var sub = Quests.subById(state, categoryId, subId);
    state.timer = {
      categoryId: categoryId, activityId: activityId, intensity: intensity, subId: subId || null,
      label: act.name + (sub ? ' — ' + sub.name : ''), startedAt: Date.now()
    };
    save(); paint(); startTick();
  }

  function stopTimer(discard) {
    if (!state.timer) return;
    var t = state.timer, elapsedMs = Date.now() - t.startedAt;
    state.timer = null;
    stopTick();
    if (discard) { save(); paint(); UI.toast('Session discarded.', ''); return; }
    var minutes = Math.floor(elapsedMs / 60000);
    if (elapsedMs < 60000) { save(); paint(); UI.toast('Under a minute, so nothing was logged.', ''); return; }
    if (minutes > (state.stats.longestFocusMin || 0)) state.stats.longestFocusMin = minutes;
    logActivity({ categoryId: t.categoryId, subId: t.subId, activityId: t.activityId,
                  amount: minutes, intensity: t.intensity, note: 'focus session' });
  }

  function startTick() {
    stopTick();
    tickHandle = setInterval(function () { if (screen === 'log') paint(); }, 1000);
  }
  function stopTick() { if (tickHandle) { clearInterval(tickHandle); tickHandle = null; } }

  function restoreTimer() {
    if (!state.timer) return;
    var elapsed = Date.now() - state.timer.startedAt;
    if (elapsed > 6 * 3600000) {
      state.timer = null;
      say('A forgotten session was discarded.', 'Timer ran over 6 hours and was discarded.', 'bad');
      save();
    } else {
      startTick();
    }
  }

  // Actions ------------------------------------------------------------------

  function val(id) { var el = document.getElementById(id); return el ? el.value : ''; }
  function numVal(id) { return Number(val(id)) || 0; }

  function findQuest(scope, id) {
    var list = scope === 'weekly' ? state.weekly.quests
             : scope === 'penalty' ? [state.daily.penaltyQuest]
             : state.daily.quests;
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return list[i];
    return null;
  }

  function questProgress(scope, id, amount) {
    var quest = findQuest(scope, id);
    if (!quest) return;
    var was = quest.done;
    Quests.addProgress(quest, amount === 'all' ? quest.target : amount);
    if (!was && quest.done) {
      grantExp(quest.categoryId, quest.exp, quest.subId);
      var gold = goldFor(quest.exp);
      state.player.gold += gold;
      sfx.complete();
      if (quest.isPenalty) {
        state.daily.penaltyQuest = null;
        say('Penalty cleared. Gold income restored.', 'Penalty quest cleared.', 'good');
      } else {
        say('Quest complete. +' + quest.exp + ' EXP.' + (gold ? ' +' + gold + ' Gold.' : ''),
            'Quest complete: +' + quest.exp + ' EXP', 'good');
      }
    }
    afterChange();
  }

  // Every import route lands here, so the guard cannot be walked around by
  // using a different button. An import that would set you back has to be
  // confirmed, with the actual figures shown rather than a vague warning.
  function applyImport(text) {
    var res = Store.importJSON(String(text || '').trim());
    if (!res.ok) { UI.toast(res.error, 'bad'); return false; }

    var cmp = Store.compareSaves(state, res.state);
    if (cmp.verdict === 'older') {
      if (!window.confirm(
        'That save is behind the one on this device.\n\n' +
        cmp.reasons.join('\n') + '\n\n' +
        'Importing replaces what is here. Continue?')) {
        UI.toast('Import cancelled. Nothing changed.', '');
        return false;
      }
    } else if (cmp.verdict === 'same') {
      UI.toast('That save matches this one. Nothing to do.', '');
      return false;
    }

    History.push(state, 'that import');
    state = res.state;
    levelQueue = [];
    flush();
    boot(true);
    UI.toast('Save imported' + (cmp.verdict === 'older' ? ' — you moved back.' : '.'),
             cmp.verdict === 'older' ? '' : 'good');
    return true;
  }

  function markArchiveRead() {
    state.lore = state.lore || { read: [] };
    var open = Lore.unlocked(Engine.totalLevels(state));
    for (var i = 0; i < open.length; i++) {
      if (state.lore.read.indexOf(open[i].id) === -1) state.lore.read.push(open[i].id);
    }
    save();
  }

  function moveQuest(el, delta) {
    var scope = el.getAttribute('data-scope') || 'daily';
    var list = scope === 'weekly' ? state.weekly.quests : state.daily.quests;
    if (Quests.moveQuest(list, el.getAttribute('data-id'), delta)) { save(); paint(); }
  }

  function moveGroup(categoryId, delta) {
    if (Quests.moveCategory(state, categoryId, delta)) { save(); flush(); paint(); }
  }

  function findLogEntry(id) {
    for (var i = 0; i < state.log.length; i++) if (state.log[i].id === id) return state.log[i];
    return null;
  }

  // Move EXP and gold by a signed amount. Corrections use removeExp, not
  // deductExp: EXP from an entry that never happened comes off in full, levels
  // included. Penalties are the ones that stop at the floor of your level.
  function applyDelta(categoryId, subId, expDelta, goldDelta) {
    var cat = categoryById(categoryId);
    if (expDelta > 0) {
      grantExp(categoryId, expDelta, subId);
    } else if (expDelta < 0 && cat) {
      Engine.removeExp(cat, -expDelta);
      var sub = Quests.subById(state, categoryId, subId);
      if (sub && !Tiers.isTierSection(cat, sub)) Engine.removeExp(sub, -expDelta);
      state.stats.totalExp = Math.max(0, state.stats.totalExp + expDelta);
    }
    state.player.gold = Math.max(0, state.player.gold + goldDelta);
  }

  var ACTIONS = {
    'undo': function () {
      var res = History.undo();
      if (!res) { UI.toast('Nothing left to undo.', ''); return; }
      state = res.state;
      levelQueue = [];
      flush();
      paint();
      UI.toast('Undid ' + res.label + '.', '');
    },

    'log-amount': function (el) {
      var entry = findLogEntry(el.getAttribute('data-id'));
      if (!entry) return;
      var next = Number(el.value);
      if (!(next > 0) || !(entry.amount > 0) || next === entry.amount) { paint(); return; }
      // Scale by the ratio so whatever multipliers applied on the day survive.
      var exp = Math.round(entry.exp * next / entry.amount);
      var gold = Math.round(entry.gold * next / entry.amount);
      applyDelta(entry.categoryId, entry.subId, exp - entry.exp, gold - entry.gold);
      entry.amount = next;
      entry.exp = exp;
      entry.gold = gold;
      entry.edited = true;
      say('Entry corrected to ' + next + ' ' + entry.unit + '.', 'Entry updated.', '');
      afterChange();
      save(); flush();
    },

    'log-delete': function (el) {
      var entry = findLogEntry(el.getAttribute('data-id'));
      if (!entry) return;
      if (!window.confirm('Delete this entry? ' + entry.exp + ' EXP and ' + entry.gold +
                          ' Gold come back off, floored at your current level.')) return;
      applyDelta(entry.categoryId, entry.subId, -entry.exp, -entry.gold);
      state.log = state.log.filter(function (x) { return x.id !== entry.id; });
      state.stats.sessionsLogged = Math.max(0, state.stats.sessionsLogged - 1);
      say('Entry struck from the record.', 'Entry deleted.', '');
      save(); flush(); paint();
    },

    'restore-backup': function (el) {
      var key = el.getAttribute('data-key');
      var res = Store.restoreBackup(key);
      if (!res.ok) { UI.toast(res.error, 'bad'); return; }
      if (!window.confirm('Restore this backup? Everything since it was taken is replaced. ' +
                          'You can undo this immediately afterwards.')) return;
      state = res.state;
      levelQueue = [];
      flush();
      boot(true);
      UI.toast('Backup restored.', 'good');
    },

    'daily-inc':   function (el) { questProgress('daily', el.getAttribute('data-id'), 1); },
    'daily-done':  function (el) { questProgress('daily', el.getAttribute('data-id'), 'all'); },
    'weekly-inc':  function (el) { questProgress('weekly', el.getAttribute('data-id'), 1); },
    'weekly-done': function (el) { questProgress('weekly', el.getAttribute('data-id'), 'all'); },
    'penalty-inc': function (el) { questProgress('penalty', el.getAttribute('data-id'), 1); },
    'penalty-done':function (el) { questProgress('penalty', el.getAttribute('data-id'), 'all'); },

    // Grouping and ordering --------------------------------------------------

    'group-toggle': function (el) {
      var id = el.getAttribute('data-id');
      state.ui.collapsed = state.ui.collapsed || {};
      if (state.ui.collapsed[id]) delete state.ui.collapsed[id];
      else state.ui.collapsed[id] = true;
      save(); paint();
    },

    'groups-expand': function () { state.ui.collapsed = {}; save(); paint(); },

    'groups-collapse': function () {
      var map = {};
      for (var i = 0; i < state.categories.length; i++) {
        map['daily:' + state.categories[i].id] = true;
        map['weekly:' + state.categories[i].id] = true;
      }
      state.ui.collapsed = map;
      save(); paint();
    },

    'quest-sort': function (el) {
      state.ui.questSort = el.value;
      save(); paint();
    },

    'quest-up':   function (el) { moveQuest(el, -1); },
    'quest-down': function (el) { moveQuest(el, 1); },

    'group-up':   function (el) { moveGroup(el.getAttribute('data-id'), -1); },
    'group-down': function (el) { moveGroup(el.getAttribute('data-id'), 1); },

    'reroll': function (el) {
      var res = Quests.rerollQuest(state, el.getAttribute('data-id'));
      if (!res.ok) { UI.toast(res.error, 'bad'); return; }
      say('Quest re-rolled.', 'Quest swapped.', 'info');
      save(); paint();
    },

    'gate-task': function (el) {
      if (!state.gate) return;
      var idx = Number(el.getAttribute('data-idx'));
      state.gate.tasks[idx].done = el.checked;
      var all = true;
      for (var i = 0; i < state.gate.tasks.length; i++) if (!state.gate.tasks[i].done) all = false;
      if (all) {
        var g = state.gate;
        state.gate = null;
        state.stats.gatesCleared += 1;
        grantExp(state.categories[0].id, 0);
        var per = Math.round(g.exp / state.categories.length);
        for (var c = 0; c < state.categories.length; c++) grantExp(state.categories[c].id, per);
        state.player.gold += goldFor(g.exp) ? g.gold : 0;
        sfx.complete();
        say('Gate cleared. ' + g.exp + ' EXP distributed.', 'Gate cleared: +' + g.exp + ' EXP', 'good');
      }
      afterChange();
    },

    'mq-create': function () {
      var name = val('mq-name').trim();
      if (!name) { UI.toast('Give the quest a name.', 'bad'); return; }
      var lines = val('mq-milestones').split('\n'), ms = [];
      for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();
        if (!line) continue;
        var parts = line.split('|');
        ms.push({ text: parts[0].trim(), exp: parts[1] ? Number(parts[1].trim()) || 0 : 100 });
      }
      if (!ms.length) { UI.toast('Add at least one milestone.', 'bad'); return; }
      var bossName = val('mq-boss').trim();
      state.mainQuests.push(Quests.newMainQuest({
        name: name, categoryId: val('mq-cat'), milestones: ms,
        deadline: val('mq-deadline') || null,
        exp: numVal('mq-exp'), gold: numVal('mq-gold'),
        boss: bossName ? { name: bossName, exp: numVal('mq-boss-exp'), gold: numVal('mq-boss-gold') } : null
      }));
      say('Main quest accepted: ' + name + '.', 'Main quest created.', 'good');
      save(); paint();
    },

    'ms-toggle': function (el) {
      var res = Quests.completeMilestone(state, el.getAttribute('data-quest'), el.getAttribute('data-ms'));
      if (res.exp) grantExp(res.categoryId, res.exp);
      if (res.gold) state.player.gold += res.gold;
      if (res.questComplete) { sfx.levelUp(); say('Main quest complete.', 'Main quest complete.', 'good'); }
      else if (res.bossUnlocked) say('Boss fight unlocked.', 'Boss unlocked.', 'info');
      else if (res.exp) say('Milestone cleared. +' + res.exp + ' EXP.', '+' + res.exp + ' EXP', 'good');
      afterChange();
    },

    'boss-win': function (el) {
      var res = Quests.resolveBoss(state, el.getAttribute('data-quest'), true);
      grantExp(res.categoryId, res.exp);
      state.player.gold += res.gold;
      say('Boss defeated. +' + res.exp + ' EXP, +' + res.gold + ' Gold.',
          'Boss cleared: +' + res.exp + ' EXP', 'good');
      afterChange();
    },

    'boss-lose': function (el) {
      var res = Quests.resolveBoss(state, el.getAttribute('data-quest'), false);
      sfx.penalty();
      say('Defeat. ' + res.lost + ' EXP lost. Re-challenge pays 60%.',
          'Boss defeat: lost ' + res.lost + ' EXP', 'bad');
      afterChange();
    },

    'mq-abandon': function (el) {
      var quest = Quests.findMain(state, el.getAttribute('data-quest'));
      if (!quest) return;
      quest.status = 'abandoned';
      say('Quest abandoned.', 'Quest abandoned.', '');
      save(); paint();
    },

    'lore-read-all': function () {
      state.lore = state.lore || { read: [] };
      var open = Lore.unlocked(Engine.totalLevels(state));
      for (var i = 0; i < open.length; i++) {
        if (state.lore.read.indexOf(open[i].id) === -1) state.lore.read.push(open[i].id);
      }
      save(); flush(); paint();
    },

    'lg-cat': function (el) { ctx.logCat = el.value; paint(); },
    'tm-cat': function (el) { ctx.logCat = el.value; paint(); },

    'log-add': function () {
      logActivity({ categoryId: val('lg-cat'), subId: val('lg-sub'), activityId: val('lg-act'),
                    amount: numVal('lg-amt'), intensity: val('lg-int'),
                    forDate: val('lg-date'), note: val('lg-note') });
    },

    'timer-start':  function () { startTimer(val('tm-cat'), val('tm-act'), val('tm-int'), val('tm-sub')); },
    'timer-stop':   function () { stopTimer(false); },
    'timer-cancel': function () { stopTimer(true); },

    'buy': function (el) {
      var id = el.getAttribute('data-id'), item = null;
      for (var i = 0; i < state.shop.items.length; i++) if (state.shop.items[i].id === id) item = state.shop.items[i];
      if (!item) return;
      if (state.player.gold < item.cost) {
        UI.toast('Not enough Gold. You need ' + (item.cost - state.player.gold) + ' more.', 'bad');
        return;
      }
      state.player.gold -= item.cost;
      if (id === 'shop_reroll') {
        if (state.player.rerolls.purchased >= 3) {
          state.player.gold += item.cost;
          UI.toast('You can hold at most 3 re-roll tokens.', 'bad');
          return;
        }
        state.player.rerolls.purchased += 1;
      }
      state.shop.purchases.push({ id: 'pu_' + Date.now(), itemId: id, name: item.name,
                                  cost: item.cost, date: Cal.todayKey() });
      say('Purchased: ' + item.name + '.', 'Bought ' + item.name, 'good');
      save(); paint();
    },

    'shop-add': function () {
      var name = val('sh-name').trim();
      if (!name) { UI.toast('Name the reward.', 'bad'); return; }
      state.shop.items.push({ id: 'it_' + Date.now(), name: name, cost: Math.max(1, numVal('sh-cost')), note: val('sh-note').trim() });
      save(); paint();
    },

    'shop-remove': function (el) {
      var id = el.getAttribute('data-id');
      for (var i = 0; i < state.shop.items.length; i++) {
        if (state.shop.items[i].id === id) { state.shop.items.splice(i, 1); break; }
      }
      save(); paint();
    },

    'equip': function (el) {
      var id = el.getAttribute('data-id');
      state.player.equippedTitle = state.player.equippedTitle === id ? null : id;
      save(); paint();
    },

    'ur-add': function () {
      var res = Cal.addUnableRange(state, val('ur-start'), val('ur-end'), val('ur-note').trim(), Cal.todayKey());
      if (!res.ok) { UI.toast(res.error, 'bad'); return; }
      say('Unable days recorded. No penalties will apply.', 'Unable days saved.', 'good');
      save(); paint();
    },

    'ur-remove': function (el) {
      var res = Cal.removeUnableRange(state, el.getAttribute('data-id'), Cal.todayKey());
      if (!res.ok) { UI.toast(res.error, 'bad'); return; }
      save(); paint();
    },

    'rest-today':     function () { spendRest(Cal.todayKey()); },
    'rest-yesterday': function () { spendRest(Cal.addDays(Cal.todayKey(), -1)); },

    'save-name': function () {
      state.player.name = val('pl-name').trim() || 'Hunter';
      save(); paint();
    },

    // Calendar ---------------------------------------------------------------

    'cal-prev': function () {
      var s = Cal.shiftMonth(ctx.calYear, ctx.calMonth, -1);
      ctx.calYear = s.year; ctx.calMonth = s.month; paint();
    },
    'cal-next': function () {
      var s = Cal.shiftMonth(ctx.calYear, ctx.calMonth, 1);
      ctx.calYear = s.year; ctx.calMonth = s.month; paint();
    },
    'cal-today': function () {
      var d = new Date();
      ctx.calYear = d.getFullYear(); ctx.calMonth = d.getMonth();
      ctx.calSelected = Cal.todayKey(); paint();
    },
    'cal-pick': function (el) {
      var date = el.getAttribute('data-date');
      ctx.calSelected = (ctx.calSelected === date) ? null : date;
      paint();
    },
    'rest-on':    function (el) { spendRest(el.getAttribute('data-date')); },
    'unable-on':  function (el) {
      var date = el.getAttribute('data-date');
      var res = Cal.addUnableRange(state, date, date, '', Cal.todayKey());
      if (!res.ok) { UI.toast(res.error, 'bad'); return; }
      say('Unable day recorded for ' + date + '.', 'Marked unable.', 'good');
      save(); flush(); paint();
    },
    'unable-off': function (el) {
      var date = el.getAttribute('data-date');
      var ranges = state.calendar.unableRanges, hit = null;
      for (var i = 0; i < ranges.length; i++) {
        if (Cal.compare(date, ranges[i].start) >= 0 && Cal.compare(date, ranges[i].end) <= 0) hit = ranges[i];
      }
      if (!hit) { UI.toast('That day is not in an unable range.', 'bad'); return; }
      var res = Cal.removeUnableRange(state, hit.id, Cal.todayKey());
      if (!res.ok) { UI.toast(res.error, 'bad'); return; }
      say('Unable range cancelled.', 'Unable range removed.', '');
      save(); flush(); paint();
    },

    // Sections ---------------------------------------------------------------

    'sub-add': function () {
      var name = val('sb-name').trim();
      if (!name) { UI.toast('Name the section first.', 'bad'); return; }
      var cat = categoryById(val('sb-cat'));
      if (!cat) return;
      cat.subs = cat.subs || [];
      for (var i = 0; i < cat.subs.length; i++) {
        if (cat.subs[i].name.toLowerCase() === name.toLowerCase()) {
          UI.toast(cat.name + ' already has a section called ' + cat.subs[i].name + '.', 'bad');
          return;
        }
      }
      var subId = 'sb_' + Date.now().toString(36);
      var startedAt = '';
      if (Tiers.isTierScaled(cat) && (val('sb-kind') || 'tier') === 'tier') {
        var tier = Tiers.byId(val('sb-tier')) || Tiers.TIERS[0];
        cat.subs.push(Tiers.newSection(subId, name, tier.id, numVal('sb-tr') || 50));
        startedAt = ' at ' + tier.label;
      } else {
        cat.subs.push(Tiers.newLevelSection(subId, name));
      }
      say(name + ' registered under ' + cat.name + startedAt + '.', 'Added ' + name + startedAt + '.', 'good');
      save(); flush(); paint();
    },

    'sb-cat': function (el) { ctx.subCat = el.value; paint(); },
    'sb-kind': function (el) { ctx.subKind = el.value; paint(); },

    // Fills the name box from the preset list without a repaint, so a custom
    // name typed afterwards is not thrown away.
    'sb-mode': function (el) {
      var input = document.getElementById('sb-name');
      if (!input) return;
      if (el.value === '__custom') { input.value = ''; input.focus(); }
      else input.value = el.value;
    },

    'sub-scale': function (el) {
      var cat = categoryById(el.getAttribute('data-cat'));
      var sub = Quests.subById(state, el.getAttribute('data-cat'), el.getAttribute('data-id'));
      if (!cat || !sub) return;
      var toTier = !Tiers.isTierSection(cat, sub);
      if (!window.confirm('Convert ' + sub.name + ' to ' + (toTier ? 'a kit with a tier' : 'a practice track with levels') +
                          '? It starts the new track from scratch.')) return;
      Tiers.setScale(sub, toTier ? 'tier' : 'level');
      say(sub.name + ' is now ' + (toTier ? 'a kit, starting at LT5.' : 'a practice track, starting at LV0.'),
          sub.name + ' converted.', 'info');
      save(); flush(); paint();
    },

    // The tier you start at is free. Climbing past your peak pays the parent
    // attribute the difference between the rungs, so real improvement earns
    // and simply declaring where you already stand does not.
    'sub-tier': function (el) {
      var cat = categoryById(el.getAttribute('data-cat'));
      var sub = Quests.subById(state, el.getAttribute('data-cat'), el.getAttribute('data-id'));
      if (!cat || !sub) return;
      var target = Tiers.byId(el.value);
      var current = Tiers.tierOf(sub);
      if (!target || target.id === current.id) { paint(); return; }
      if (Tiers.rankOf(target) < Tiers.rankOf(current) &&
          !window.confirm('Move ' + sub.name + ' down from ' + current.label + ' to ' + target.label + '?')) {
        paint();
        return;
      }
      var res = Tiers.setTier(sub, target.id);
      if (!res.ok) { UI.toast(res.error, 'bad'); paint(); return; }
      if (res.award > 0) {
        levelQueue.push({ kind: 'tier', name: cat.name + ' / ' + sub.name, tier: res.tier });
        grantExp(cat.id, res.award);
        say('Rank up. ' + sub.name + ' is ' + res.tier.label + '. +' + res.award + ' EXP to ' + cat.name + '.',
            sub.name + ' -> ' + res.tier.label + ' (+' + res.award + ' EXP)', 'good');
      } else if (res.demoted) {
        say(sub.name + ' recorded at ' + res.tier.label + '. Peak stands at ' + Tiers.peakOf(sub).label + '.',
            sub.name + ' set to ' + res.tier.label, '');
      } else {
        say(sub.name + ' is back at ' + res.tier.label + '. Ground already paid for is not paid twice.',
            sub.name + ' set to ' + res.tier.label, '');
      }
      afterChange();
      save(); flush();
    },

    'sub-tr': function (el) {
      var sub = Quests.subById(state, el.getAttribute('data-cat'), el.getAttribute('data-id'));
      if (!sub) return;
      Tiers.setTr(sub, el.value);
      el.value = sub.tr;
      save(); flush(); paint();
    },

    'sub-freeze': function (el) {
      var sub = Quests.subById(state, el.getAttribute('data-cat'), el.getAttribute('data-id'));
      if (!sub) return;
      sub.frozen = !sub.frozen;
      say(sub.name + (sub.frozen ? ' frozen.' : ' unfrozen.'), sub.name + (sub.frozen ? ' frozen' : ' unfrozen'), 'info');
      save(); flush(); paint();
    },

    'sub-remove': function (el) {
      var cat = categoryById(el.getAttribute('data-cat'));
      var id = el.getAttribute('data-id');
      if (!cat) return;
      var sub = Quests.subById(state, cat.id, id);
      if (!sub) return;
      if (!window.confirm('Delete ' + sub.name + '? Its level and EXP are lost. Log history is kept.')) return;
      cat.subs = cat.subs.filter(function (s) { return s.id !== id; });
      state.customTemplates = (state.customTemplates || []).filter(function (t) { return t.subId !== id; });
      save(); flush(); paint();
    },

    // Categories and activities ----------------------------------------------

    'cat-add': function () {
      var name = val('ct-name').trim();
      if (!name) { UI.toast('Name the category first.', 'bad'); return; }
      var id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || ('cat' + Date.now().toString(36));
      for (var i = 0; i < state.categories.length; i++) {
        if (state.categories[i].id === id) { UI.toast('A category called ' + state.categories[i].name + ' already exists.', 'bad'); return; }
      }
      state.categories.push({
        id: id, name: name, icon: name.slice(0, 3).toUpperCase(), level: 0, exp: 0, frozen: false, subs: [],
        activities: [
          { id: 'practice', name: 'Practice', mode: 'time', rate: 1.0, unit: 'min' },
          { id: 'session',  name: 'Session',  mode: 'count', rate: 30, unit: 'sessions' }
        ]
      });
      say(name + ' registered as an attribute.', 'Added ' + name + '.', 'good');
      save(); flush(); paint();
    },

    'cat-remove': function (el) {
      var id = el.getAttribute('data-id');
      var cat = categoryById(id);
      if (!cat) return;
      if (state.categories.length <= 1) { UI.toast('You need at least one category.', 'bad'); return; }
      if (!window.confirm('Remove ' + cat.name + '? Its level (' + cat.level + '), EXP, and sections are lost. ' +
                          'Log history is kept. This cannot be undone.')) return;
      state.categories = state.categories.filter(function (c) { return c.id !== id; });
      state.daily.quests = state.daily.quests.filter(function (q) { return q.categoryId !== id; });
      state.weekly.quests = state.weekly.quests.filter(function (q) { return q.categoryId !== id; });
      state.customTemplates = (state.customTemplates || []).filter(function (t) { return t.categoryId !== id; });
      if (state.daily.penaltyQuest && state.daily.penaltyQuest.categoryId === id) state.daily.penaltyQuest = null;
      if (ctx.logCat === id) ctx.logCat = null;
      say(cat.name + ' removed from the System.', 'Removed ' + cat.name + '.', '');
      save(); flush(); paint();
    },

    'act-add': function (el) {
      var cid = el.getAttribute('data-cat');
      var cat = categoryById(cid);
      if (!cat) return;
      var name = val('ac-name-' + cid).trim();
      if (!name) { UI.toast('Name the activity first.', 'bad'); return; }
      var rate = Number(val('ac-rate-' + cid)) || 1;
      var mode = val('ac-mode-' + cid);
      cat.activities.push({
        id: 'ac_' + Date.now().toString(36), name: name, mode: mode,
        rate: rate, unit: val('ac-unit-' + cid).trim() || (mode === 'time' ? 'min' : 'x')
      });
      save(); flush(); paint();
    },

    'act-remove': function (el) {
      var cat = categoryById(el.getAttribute('data-cat'));
      if (!cat) return;
      if (cat.activities.length <= 1) { UI.toast('A category needs at least one activity.', 'bad'); return; }
      var id = el.getAttribute('data-id');
      cat.activities = cat.activities.filter(function (a) { return a.id !== id; });
      save(); flush(); paint();
    },

    'tp-cat': function (el) {
      var box = document.getElementById('tp-sub');
      if (box) box.innerHTML = Screens.subOptions(state, el.value);
    },

    'freeze': function (el) {
      var cat = Quests.categoryById(state, el.getAttribute('data-id'));
      if (!cat) return;
      cat.frozen = !cat.frozen;
      if (cat.frozen) {
        // Drop its live quests so a frozen category cannot be failed.
        state.daily.quests = state.daily.quests.filter(function (q) { return q.categoryId !== cat.id; });
        state.weekly.quests = state.weekly.quests.filter(function (q) { return q.categoryId !== cat.id; });
        if (state.daily.penaltyQuest && state.daily.penaltyQuest.categoryId === cat.id) state.daily.penaltyQuest = null;
        say(cat.name + ' frozen. It rolls no quests and takes no penalties.',
            cat.name + ' frozen.', 'info');
      } else {
        // Top the day back up now rather than making them wait for midnight.
        var fresh = Quests.rollDaily(state, state.daily.date);
        var have = {};
        for (var i = 0; i < state.daily.quests.length; i++) have[state.daily.quests[i].templateId] = true;
        for (var j = 0; j < fresh.length; j++) {
          if (fresh[j].categoryId === cat.id && !have[fresh[j].templateId]) { state.daily.quests.push(fresh[j]); break; }
        }
        say(cat.name + ' unfrozen. Quests resume today.', cat.name + ' unfrozen.', 'good');
      }
      save(); flush(); paint();
    },

    'toggle-pause': function () {
      state.dev = state.dev || { paused: false };
      state.dev.paused = !state.dev.paused;
      if (state.dev.paused) say('System paused. Nothing can be lost.', 'Paused — penalties off.', 'info');
      else say('System resumed. Penalties are live again.', 'Resumed — penalties on.', 'good');
      save(); flush(); paint();
    },

    'unpause': function () { ACTIONS['toggle-pause'](); },

    // Moves the save's idea of when it last saw you, then runs the real
    // rollover. Nothing is faked: penalties, the fresh roll, the week and the
    // gate check all go through the same code a genuine new day would.
    'dev-skip': function () {
      var days = Math.max(1, Math.min(30, numVal('dv-days') || 1));
      var back = Cal.addDays(Cal.todayKey(), -days);
      state.player.lastActiveDate = back;
      state.daily.date = back;
      say(days + (days === 1 ? ' day' : ' days') + ' skipped. The rollover ran for real.',
          'Skipped ' + days + 'd.', 'info');
      boot(true);
    },

    'dev-reroll': function () {
      var today = Cal.todayKey();
      state.daily.date = today;
      state.daily.quests = Quests.rollDaily(state, today);
      say('Today re-rolled. ' + state.daily.quests.length + ' quests.',
          'Re-rolled: ' + state.daily.quests.length + ' quests.', 'info');
      save(); flush(); paint();
    },

    'dev-gate': function () {
      var today = Cal.todayKey();
      if (Cal.dayType(state, today) !== 'normal') {
        UI.toast('Gates do not open on a ' + Cal.dayType(state, today) + ' day. Resume the System first.', 'bad');
        return;
      }
      // rng of 0 is always under GATE_CHANCE, so this forces the roll.
      var gate = Quests.maybeOpenGate(state, today, Date.now(), function () { return 0; });
      if (!gate) { UI.toast('No gate could be built. Every attribute may be frozen.', 'bad'); return; }
      state.gate = gate;
      say('A gate has opened. ' + gate.name + ', rank ' + gate.rank + '.', 'Gate opened: ' + gate.name, 'info');
      save(); flush(); paint();
    },

    'dev-grant': function () {
      var amount = Math.max(1, numVal('dv-exp'));
      var cat = categoryById(val('dv-cat'));
      if (!cat) return;
      grantExp(cat.id, amount);
      say(num(amount) + ' EXP granted to ' + cat.name + '.', '+' + amount + ' EXP to ' + cat.name, 'good');
      afterChange();
      save(); flush();
    },

    'dev-set': function () {
      state.player.streak = Math.max(0, numVal('dv-streak'));
      if (state.player.streak > (state.player.bestStreak || 0)) state.player.bestStreak = state.player.streak;
      state.player.gold = Math.max(0, numVal('dv-gold'));
      say('Streak ' + state.player.streak + ', gold ' + state.player.gold + '.',
          'Streak and gold set.', 'info');
      afterChange();
      save(); flush();
    },

    'clear-punishment': function () {
      var res = Quests.clearPunishment(state);
      if (!res.changed) { UI.toast('There is nothing to clear.', ''); return; }
      var bits = [];
      if (res.hadPenaltyQuest) bits.push('penalty quest dropped');
      if (res.refunded > 0) bits.push(res.refunded + ' EXP returned');
      if (res.streakRestored) bits.push('streak back to ' + state.player.streak);
      say('Punishment struck from the record: ' + bits.join(', ') + '.',
          'Punishment cleared: ' + bits.join(', ') + '.', 'good');
      afterChange();
      save(); flush();
    },

    'tpl-toggle': function (el) {
      var id = el.getAttribute('data-id');
      state.disabledTemplates = state.disabledTemplates || [];
      var at = state.disabledTemplates.indexOf(id);
      if (at === -1) state.disabledTemplates.push(id); else state.disabledTemplates.splice(at, 1);
      save(); flush(); paint();
    },

    'tpl-remove': function (el) {
      var id = el.getAttribute('data-id');
      state.customTemplates = (state.customTemplates || []).filter(function (t) { return t.id !== id; });
      save(); flush(); paint();
    },

    'tpl-add': function () {
      var text = val('tp-text').trim();
      if (!text) { UI.toast('Write the quest text first.', 'bad'); return; }
      var target = Math.max(1, numVal('tp-target'));
      var exp = Math.max(1, numVal('tp-exp'));
      var mode = val('tp-mode');
      state.customTemplates = state.customTemplates || [];
      state.customTemplates.push({
        id: 'ct_' + Date.now().toString(36),
        categoryId: val('tp-cat'),
        subId: val('tp-sub') || null,
        text: text,
        how: val('tp-how').trim(),
        mode: mode,
        unit: val('tp-unit').trim() || (mode === 'time' ? 'min' : 'x'),
        baseTarget: target,
        baseExp: exp,
        pools: val('tp-pools').split(',')
      });
      say('Template registered.', 'Template added.', 'good');
      save(); flush(); paint();
    },

    'toggle-sound': function (el) { state.settings.sound = el.checked; save(); },
    'toggle-voice': function (el) { state.settings.systemVoice = el.checked; save(); paint(); },

    // Drops the offline copy and every service worker, then reloads from
    // source. Touches no save data.
    'force-refresh': function () {
      flush();
      var jobs = [];
      if (window.caches && caches.keys) {
        jobs.push(caches.keys().then(function (ks) {
          return Promise.all(ks.map(function (k) { return caches.delete(k); }));
        }));
      }
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
        jobs.push(navigator.serviceWorker.getRegistrations().then(function (rs) {
          return Promise.all(rs.map(function (r) { return r.unregister(); }));
        }));
      }
      UI.toast('Clearing the offline copy and reloading…', '');
      Promise.all(jobs).catch(function () {}).then(function () {
        location.reload();
      });
    },

    'tr-weeks': function (el) { ctx.trendWeeks = Number(el.value) || 10; paint(); },

    'log-filter': function () {
      ctx.logFilter = {
        text: val('lf-text').trim(),
        categoryId: val('lf-cat'),
        from: val('lf-from'),
        to: val('lf-to')
      };
      paint();
    },

    'log-filter-clear': function () { ctx.logFilter = {}; paint(); },

    'log-csv': function () {
      var entries = Trends.filterLog(state, ctx.logFilter || {});
      if (!entries.length) { UI.toast('Nothing to export with that filter.', 'bad'); return; }
      var csv = Store.toCsv(state, entries);
      var name = 'rl_lvl_log_' + Cal.todayKey() + '.csv';
      try {
        var url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
        var a = document.createElement('a');
        a.href = url; a.download = name;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        UI.toast('Saved ' + name + ' — ' + entries.length + ' rows.', 'good');
      } catch (e) {
        // Some contexts refuse a scripted download. Fall back to the box.
        var box = document.getElementById('io-box');
        if (box) { box.value = csv; box.select(); }
        UI.toast('Download blocked, so the CSV is in the box on Records instead.', '');
      }
    },

    'copy-save': function () {
      var text = Store.exportJSON(state);
      function done() {
        UI.toast('Save copied. Paste it on the other device.', 'good');
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () {
          var box = document.getElementById('io-box');
          if (box) { box.value = text; box.select(); }
          UI.toast('Could not reach the clipboard. The save is selected in the box — copy it.', '');
        });
      } else {
        var box = document.getElementById('io-box');
        if (box) { box.value = text; box.select(); }
        UI.toast('The save is selected in the box — copy it.', '');
      }
    },

    'paste-save': function () {
      if (!navigator.clipboard || !navigator.clipboard.readText) {
        UI.toast('This browser will not hand over the clipboard. Paste into the box and press Import.', '');
        var box = document.getElementById('io-box');
        if (box) box.focus();
        return;
      }
      navigator.clipboard.readText().then(function (text) {
        applyImport(text);
      }, function () {
        UI.toast('Clipboard access refused. Paste into the box and press Import.', '');
        var b = document.getElementById('io-box');
        if (b) b.focus();
      });
    },

    'export': function () {
      var box = document.getElementById('io-box');
      box.value = Store.exportJSON(state);
      box.select();
      UI.toast('Save exported below. Copy it somewhere safe.', 'good');
    },

    'import': function () {
      var text = val('io-box').trim();
      if (!text) { UI.toast('Paste a save into the box first.', 'bad'); return; }
      applyImport(text);
    },

    'wipe': function () {
      if (!window.confirm('Erase all progress? This cannot be undone. Export first if you are unsure.')) return;
      state = Store.reset();
      boot(true);
      UI.toast('Everything erased.', '');
    }
  };

  function spendRest(dateKey) {
    var res = Cal.spendRestDay(state, dateKey, Cal.todayKey());
    if (!res.ok) { UI.toast(res.error, 'bad'); return; }
    var undo = Quests.revertPenalty(state, dateKey);
    if (undo.ok) {
      say('Rest day applied retroactively. ' + undo.refunded + ' EXP refunded, streak restored to ' + state.player.streak + '.',
          'Penalty reversed: ' + undo.refunded + ' EXP refunded.', 'good');
    } else {
      say('Rest day claimed. Streak frozen at ' + state.player.streak + '.',
          'Rest day used. ' + state.player.restDays.remaining + ' left.', 'good');
    }
    save(); paint();
  }

  // Boot ---------------------------------------------------------------------

  // Actions that only move the view around. Everything else is snapshotted so
  // it can be undone; missing one here costs a redundant snapshot, missing one
  // the other way costs an action you cannot take back.
  var VIEW_ONLY = {
    'lg-cat': 1, 'tm-cat': 1, 'sb-cat': 1, 'sb-kind': 1, 'tp-cat': 1,
    'group-toggle': 1, 'groups-expand': 1, 'groups-collapse': 1, 'quest-sort': 1, 'sb-mode': 1,
    'cal-prev': 1, 'cal-next': 1, 'cal-today': 1, 'cal-pick': 1,
    'export': 1, 'lore-read-all': 1, 'undo': 1, 'force-refresh': 1,
    'tr-weeks': 1, 'log-filter': 1, 'log-filter-clear': 1, 'log-csv': 1, 'copy-save': 1
  };

  var LABELS = {
    'log-add': 'logging that activity', 'timer-stop': 'that focus session',
    'daily-done': 'clearing that quest', 'daily-inc': 'that quest tick',
    'weekly-done': 'clearing that quest', 'weekly-inc': 'that quest tick',
    'penalty-done': 'clearing the penalty', 'penalty-inc': 'that penalty tick',
    'reroll': 'that re-roll', 'gate-task': 'that gate task',
    'ms-toggle': 'that milestone', 'boss-win': 'that boss victory',
    'boss-lose': 'that boss defeat', 'mq-create': 'creating that quest',
    'mq-abandon': 'abandoning that quest', 'buy': 'that purchase',
    'sub-add': 'adding that section', 'sub-remove': 'deleting that section',
    'sub-tier': 'that tier change', 'sub-tr': 'that TR change',
    'sub-scale': 'that conversion', 'cat-add': 'adding that attribute',
    'cat-remove': 'removing that attribute', 'log-amount': 'that edit',
    'log-delete': 'deleting that entry', 'rest-on': 'that rest day',
    'rest-today': 'that rest day', 'rest-yesterday': 'that rest day',
    'unable-on': 'that unable day', 'unable-off': 'that change',
    'wipe': 'the wipe', 'import': 'that import', 'restore-backup': 'that restore',
    'toggle-pause': 'that pause', 'unpause': 'that resume',
    'clear-punishment': 'clearing the punishment',
    'dev-skip': 'skipping those days', 'dev-reroll': 'that re-roll',
    'dev-gate': 'forcing that gate', 'dev-grant': 'that grant', 'dev-set': 'that change'
  };

  function isFormControl(el) {
    var tag = el.tagName;
    return tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA';
  }

  function dispatch(el) {
    var name = el.getAttribute('data-action');
    var fn = ACTIONS[name];
    if (!fn) return false;
    if (!VIEW_ONLY[name]) History.push(state, LABELS[name] || 'that');
    fn(el);
    return true;
  }

  function wire() {
    document.addEventListener('click', function (e) {
      var nav = e.target.closest ? e.target.closest('[data-nav]') : null;
      if (nav) {
        // Leaving the Archive clears the unread markers, so a record stays
        // flagged for exactly as long as it takes to look at it.
        if (screen === 'archive' && nav.getAttribute('data-nav') !== 'archive') markArchiveRead();
        screen = nav.getAttribute('data-nav');
        paint();
        return;
      }
      var el = e.target.closest ? e.target.closest('[data-action]') : null;
      // Form controls are driven by 'change', never by 'click'. Splitting on
      // tag rather than on type means a new input kind cannot fall between the
      // two handlers and silently do nothing.
      if (!el || isFormControl(el)) return;
      if (dispatch(el)) e.preventDefault();
    });
    document.addEventListener('change', function (e) {
      var el = e.target.closest ? e.target.closest('[data-action]') : null;
      if (!el || !isFormControl(el)) return;
      dispatch(el);
    });
    document.addEventListener('keydown', function (e) {
      if (!(e.ctrlKey || e.metaKey) || e.key !== 'z' || e.shiftKey) return;
      var tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      e.preventDefault();
      ACTIONS.undo();
    });
  }

  function boot(reboot) {
    if (!reboot) {
      var loaded = Store.load();
      state = loaded.state;
      ctx.warning = loaded.warning;
    }
    var today = Cal.todayKey();
    // Snapshot yesterday's save before the rollover touches it, so a bad day
    // of penalties is always one restore away.
    Store.rotateBackups(state, today);
    Cal.ensureReserves(state, today);
    rollover(today);
    Awards.evaluate(state);
    save();
    flush();
    restoreTimer();
    paint();
    if (!reboot) { wire(); startAutosave(); }
  }

  if (typeof document !== 'undefined' && document.getElementById('rail')) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { boot(false); });
    else boot(false);
  }

  return {
    BUILD: BUILD,
    boot: boot,
    logActivity: function (f) { logActivity(f); },
    getState: function () { return state; },
    save: save,
    flush: flush,
    lastSavedAt: function () { return lastSavedAt; }
  };
})();

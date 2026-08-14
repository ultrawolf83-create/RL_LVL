var UI = (function () {
  'use strict';

  var SCREENS = [
    { id: 'status',  label: 'Status'  },
    { id: 'quests',  label: 'Quests'  },
    { id: 'journey', label: 'Main Quests' },
    { id: 'log',     label: 'Log'     },
    { id: 'shop',    label: 'Shop'    },
    { id: 'records', label: 'Records' }
  ];

  // The single injection boundary. Everything the player types goes through here.
  function escape(text) {
    return String(text === undefined || text === null ? '' : text)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function num(n) { return Math.round(n).toLocaleString(); }

  function catName(state, id) {
    for (var i = 0; i < state.categories.length; i++) if (state.categories[i].id === id) return state.categories[i].name;
    return id;
  }

  function panel(title, sub, body, cls) {
    return '<section class="panel ' + (cls || '') + '">' +
      '<div class="panel-head"><span>[ ' + title + ' ]</span>' +
      (sub ? '<span class="sub">' + sub + '</span>' : '') + '</div>' + body + '</section>';
  }

  // Rail ---------------------------------------------------------------------

  function renderRail(state, current) {
    var pending = 0, quests = (state.daily && state.daily.quests) || [];
    for (var i = 0; i < quests.length; i++) if (!quests[i].done) pending++;
    if (state.daily && state.daily.penaltyQuest && !state.daily.penaltyQuest.done) pending++;

    var html = '<div class="brand">RL_LVL<small>real life leveling</small></div>';
    for (var s = 0; s < SCREENS.length; s++) {
      var sc = SCREENS[s], badge = '';
      if (sc.id === 'quests' && pending) {
        var penalty = state.daily && state.daily.penaltyQuest && !state.daily.penaltyQuest.done;
        badge = '<span class="rail-badge' + (penalty ? '' : ' dim') + '">' + pending + '</span>';
      }
      if (sc.id === 'journey') {
        var active = 0;
        for (var m = 0; m < state.mainQuests.length; m++) if (state.mainQuests[m].status === 'active') active++;
        if (active) badge = '<span class="rail-badge dim">' + active + '</span>';
      }
      html += '<button class="rail-item' + (sc.id === current ? ' active' : '') + '" data-nav="' + sc.id + '">' +
              '<span>' + sc.label + '</span>' + badge + '</button>';
    }
    document.getElementById('rail').innerHTML = html;
  }

  // Status -------------------------------------------------------------------

  function categoryBars(state) {
    var html = '';
    for (var i = 0; i < state.categories.length; i++) {
      var c = state.categories[i];
      var need = Engine.expToNext(c.level);
      html += '<div class="cat' + (c.frozen ? ' frozen' : '') + '">' +
        '<div class="cat-top"><span class="cat-name">' + escape(c.name) + ' <span class="cat-lv">LV ' + c.level + '</span>' +
        (c.frozen ? ' <span class="chip frost">FROZEN</span>' : '') + '</span>' +
        '<span class="cat-exp">' + num(c.exp) + ' / ' + num(need) + ' EXP ' +
        '<button class="btn btn-sm" data-action="freeze" data-id="' + escape(c.id) + '">' +
        (c.frozen ? 'Unfreeze' : 'Freeze') + '</button></span></div>' +
        '<div class="bar"><div class="bar-fill" style="width:' + Engine.progressPct(c).toFixed(1) + '%"></div></div>' +
      '</div>';
    }
    return html;
  }

  function statusScreen(state) {
    var rank = Engine.rankFor(Engine.totalLevels(state));
    var title = state.player.equippedTitle ? Awards.byId(state.player.equippedTitle) : null;
    var bonus = Math.round((Engine.streakBonus(state.player.streak, Perks.streakCap(state)) - 1) * 100);
    var penalty = state.daily.penaltyQuest && !state.daily.penaltyQuest.done;

    var hero = '<div class="hero">' +
      '<div class="rank-badge">' + rank + '</div>' +
      '<div><div class="hero-name">' + escape(state.player.name) + '</div>' +
      (title ? '<div class="hero-title">&laquo; ' + escape(title.name) + ' &raquo;</div>' : '<div class="hero-title muted">no title equipped</div>') +
      '<div class="hero-meta">TOTAL LEVEL ' + Engine.totalLevels(state) + ' &middot; ' + num(state.stats.totalExp) + ' LIFETIME EXP</div></div>' +
      '<div class="stat-row">' +
        '<div class="stat"><div class="k">Streak</div><div class="v">' + state.player.streak + 'd</div></div>' +
        '<div class="stat"><div class="k">EXP bonus</div><div class="v">+' + bonus + '%</div></div>' +
        '<div class="stat"><div class="k">Gold</div><div class="v gold">' + num(state.player.gold) + '</div></div>' +
      '</div></div>';

    var out = '';
    if (penalty) {
      out += '<div class="banner">PENALTY QUEST ACTIVE &mdash; Gold income is suspended until it is cleared.</div>';
    }
    out += panel('Status', 'Rank ' + rank, hero);
    out += panel('Attributes', 'frozen = no quests, no penalties', categoryBars(state));

    var perks = Perks.activePerks(state), pHtml = '';
    for (var p = 0; p < Perks.DEFS.length; p++) {
      var def = Perks.DEFS[p], on = false;
      for (var k = 0; k < perks.length; k++) if (perks[k].id === def.id) on = true;
      pHtml += '<span class="chip' + (on ? '' : ' locked') + '" title="' + escape(def.desc) + '">' + escape(def.name) + '</span>';
    }
    out += panel('Passive perks', perks.length + ' / ' + Perks.DEFS.length + ' unlocked', pHtml);

    var upcoming = '';
    var today = Cal.todayKey();
    for (var u = 0; u < state.calendar.unableRanges.length; u++) {
      var rg = state.calendar.unableRanges[u];
      if (Cal.compare(rg.end, today) < 0) continue;
      upcoming += '<div class="small">' + escape(rg.start) + ' &rarr; ' + escape(rg.end) +
                  (rg.note ? ' <span class="muted">' + escape(rg.note) + '</span>' : '') + '</div>';
    }
    out += panel('Availability',
      state.player.restDays.remaining + ' rest days left this month',
      (upcoming || '<div class="empty">No unable days scheduled. Declare them in Records before you travel.</div>'));

    return out;
  }

  // Quests -------------------------------------------------------------------

  function questRow(state, quest, opts) {
    opts = opts || {};
    var pctDone = quest.done;
    var cls = 'quest' + (pctDone ? ' done' : '') + (quest.isPenalty ? ' penalty' : '');
    var actions = '';
    if (!pctDone) {
      if (quest.mode === 'count' || quest.target > 1) {
        actions += '<button class="btn btn-sm" data-action="' + (opts.scope || 'daily') + '-inc" data-id="' + escape(quest.id) + '">+1</button>';
      }
      actions += '<button class="btn btn-sm btn-primary" data-action="' + (opts.scope || 'daily') + '-done" data-id="' + escape(quest.id) + '">Clear</button>';
      if (opts.reroll) {
        actions += '<button class="btn btn-sm" data-action="reroll" data-id="' + escape(quest.id) + '" title="Swap this quest">&#8635;</button>';
      }
    }
    return '<div class="' + cls + '">' +
      '<div class="quest-body"><div class="quest-text">' + escape(quest.text) + '</div>' +
      (quest.how ? '<div class="quest-how">' + escape(quest.how) + '</div>' : '') +
      '<div class="quest-meta"><span class="quest-cat">' + escape(catName(state, quest.categoryId)) + '</span> &middot; ' +
      num(quest.exp) + ' EXP &middot; needs ' + num(quest.target) + ' ' + escape(quest.unit || '') +
      (quest.isPenalty ? ' &middot; <span class="danger">PENALTY</span>' : '') + '</div></div>' +
      '<div class="quest-prog">' + num(quest.progress) + ' / ' + num(quest.target) + ' ' + escape(quest.unit || '') + '</div>' +
      '<div class="quest-actions">' + actions + '</div></div>';
  }

  function questsScreen(state) {
    var out = '';
    var pq = state.daily.penaltyQuest;
    if (pq && !pq.done) {
      out += panel('Penalty quest', 'gold income suspended',
        '<p class="small muted" style="margin-top:0">You left quests unfinished. Clear this to restore Gold income.</p>' +
        questRow(state, pq, { scope: 'penalty' }), 'alert');
    }

    var dq = state.daily.quests, dhtml = '';
    var cleared = 0;
    for (var i = 0; i < dq.length; i++) { dhtml += questRow(state, dq[i], { reroll: true }); if (dq[i].done) cleared++; }
    var rerolls = state.player.rerolls.free + state.player.rerolls.purchased;
    out += panel('Daily quests',
      cleared + ' / ' + dq.length + ' cleared &middot; ' + rerolls + ' re-roll' + (rerolls === 1 ? '' : 's'),
      dhtml || '<div class="empty">No quests today.</div>');

    if (state.gate) {
      var g = state.gate, ghtml = '';
      for (var t = 0; t < g.tasks.length; t++) {
        ghtml += '<div class="ms' + (g.tasks[t].done ? ' done' : '') + '">' +
          '<input type="checkbox" data-action="gate-task" data-idx="' + t + '"' + (g.tasks[t].done ? ' checked' : '') + '> ' +
          escape(g.tasks[t].text) + '</div>';
      }
      var mins = Math.max(0, Math.round((g.expiresAt - Date.now()) / 60000));
      ghtml += '<div class="small gold" style="margin-top:10px">Reward ' + num(g.exp) + ' EXP &middot; ' + num(g.gold) + ' Gold</div>';
      ghtml += '<div class="small muted">Closes in ' + Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm. Letting it expire costs nothing.</div>';
      out += panel(escape(g.name) + ' &middot; rank ' + g.rank, 'gate open', ghtml, 'gate');
    }

    var wq = state.weekly.quests, whtml = '';
    var wcleared = 0;
    for (var w = 0; w < wq.length; w++) { whtml += questRow(state, wq[w], { scope: 'weekly' }); if (wq[w].done) wcleared++; }
    out += panel('Weekly quests', wcleared + ' / ' + wq.length + ' cleared &middot; resets Monday',
      whtml || '<div class="empty">No weekly quests.</div>');

    return out;
  }

  // Journey ------------------------------------------------------------------

  function journeyScreen(state) {
    var today = Cal.todayKey();
    var out = panel('New main quest', 'a long goal you set yourself',
      '<div class="row">' +
        '<label class="field"><span>Name</span><input id="mq-name" placeholder="Get a six-pack"></label>' +
        '<label class="field"><span>Category</span><select id="mq-cat">' + categoryOptions(state) + '</select></label>' +
        '<label class="field narrow"><span>Deadline</span><input id="mq-deadline" type="date"></label>' +
      '</div>' +
      '<label class="field"><span>Milestones &mdash; one per line, optional "| EXP" suffix</span>' +
      '<textarea id="mq-milestones" rows="3" placeholder="Cut to 15% body fat | 200&#10;Cut to 12% body fat | 300"></textarea></label>' +
      '<div class="row">' +
        '<label class="field narrow"><span>Completion EXP</span><input id="mq-exp" type="number" min="0" value="500"></label>' +
        '<label class="field narrow"><span>Completion Gold</span><input id="mq-gold" type="number" min="0" value="200"></label>' +
        '<label class="field"><span>Boss fight (optional)</span><input id="mq-boss" placeholder="Beach day"></label>' +
        '<label class="field narrow"><span>Boss EXP</span><input id="mq-boss-exp" type="number" min="0" value="400"></label>' +
        '<label class="field narrow"><span>Boss Gold</span><input id="mq-boss-gold" type="number" min="0" value="150"></label>' +
        '<div class="actions"><button class="btn btn-primary" data-action="mq-create">Accept quest</button></div>' +
      '</div>');

    var body = '';
    for (var i = 0; i < state.mainQuests.length; i++) {
      var q = state.mainQuests[i];
      if (q.status !== 'active') continue;
      var overdue = q.deadline && Cal.compare(q.deadline, today) < 0;
      var allDone = true, ms = '';
      for (var m = 0; m < q.milestones.length; m++) {
        var mi = q.milestones[m];
        if (!mi.done) allDone = false;
        ms += '<div class="ms' + (mi.done ? ' done' : '') + '">' +
          '<input type="checkbox" data-action="ms-toggle" data-quest="' + escape(q.id) + '" data-ms="' + escape(mi.id) + '"' +
          (mi.done ? ' checked disabled' : '') + '> ' + escape(mi.text) +
          ' <span class="muted small">' + num(mi.exp) + ' EXP</span></div>';
      }
      var boss = '';
      if (q.boss) {
        if (allDone) {
          boss = '<div style="margin-top:12px;border-top:1px solid #1d4c80;padding-top:10px">' +
            '<div class="gold">BOSS &mdash; ' + escape(q.boss.name) + '</div>' +
            '<div class="small muted">' + num(q.boss.exp) + ' EXP &middot; ' + num(q.boss.gold) + ' Gold' +
            (q.boss.defeated ? ' &middot; <span class="danger">retry pays 60%</span>' : '') + '</div>' +
            '<div class="row" style="margin-top:8px"><div class="actions">' +
            '<button class="btn btn-primary btn-sm" data-action="boss-win" data-quest="' + escape(q.id) + '">Victory</button> ' +
            '<button class="btn btn-danger btn-sm" data-action="boss-lose" data-quest="' + escape(q.id) + '">Defeat</button>' +
            '</div></div></div>';
        } else {
          boss = '<div class="small muted" style="margin-top:10px">Boss locked: ' + escape(q.boss.name) + '</div>';
        }
      }
      body += '<div class="card' + (overdue ? ' overdue' : '') + '" style="margin-bottom:10px">' +
        '<div class="cat-top"><span class="cat-name">' + escape(q.name) + '</span>' +
        '<span class="cat-exp">' + escape(catName(state, q.categoryId)) +
        (q.deadline ? ' &middot; <span class="' + (overdue ? 'danger' : 'muted') + '">' + escape(q.deadline) + (overdue ? ' OVERDUE' : '') + '</span>' : '') +
        '</span></div>' + ms + boss +
        '<div style="margin-top:10px"><button class="btn btn-sm btn-danger" data-action="mq-abandon" data-quest="' + escape(q.id) + '">Abandon</button></div>' +
      '</div>';
    }
    out += panel('Active quests', '', body || '<div class="empty">No active main quests. Set one above.</div>');

    var done = '';
    for (var d = 0; d < state.mainQuests.length; d++) {
      var cq = state.mainQuests[d];
      if (cq.status === 'active') continue;
      done += '<div class="small ' + (cq.status === 'completed' ? 'good' : 'muted') + '">' +
        (cq.status === 'completed' ? '&#10003; ' : '&times; ') + escape(cq.name) + '</div>';
    }
    if (done) out += panel('Records of the past', '', done);
    return out;
  }

  function categoryOptions(state, selected) {
    var html = '';
    for (var i = 0; i < state.categories.length; i++) {
      var c = state.categories[i];
      html += '<option value="' + escape(c.id) + '"' + (c.id === selected ? ' selected' : '') + '>' + escape(c.name) + '</option>';
    }
    return html;
  }

  function activityOptions(state, categoryId) {
    for (var i = 0; i < state.categories.length; i++) {
      if (state.categories[i].id !== categoryId) continue;
      var html = '', acts = state.categories[i].activities;
      for (var a = 0; a < acts.length; a++) {
        html += '<option value="' + escape(acts[a].id) + '">' + escape(acts[a].name) +
                ' (' + acts[a].rate + '/' + escape(acts[a].unit) + ')</option>';
      }
      return html;
    }
    return '';
  }

  // Log ----------------------------------------------------------------------

  function logScreen(state, ctx) {
    var today = Cal.todayKey();
    var selCat = ctx.logCat || state.categories[0].id;

    var timerBody;
    if (state.timer) {
      var elapsed = Math.floor((Date.now() - state.timer.startedAt) / 1000);
      var mm = Math.floor(elapsed / 60), ss = elapsed % 60;
      timerBody = '<div class="timer-display">' + (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss + '</div>' +
        '<div class="center small muted" style="margin-bottom:12px">' + escape(state.timer.label) + '</div>' +
        '<div class="center"><button class="btn btn-primary" data-action="timer-stop">Stop and log</button> ' +
        '<button class="btn btn-danger" data-action="timer-cancel">Discard</button></div>';
    } else {
      timerBody = '<div class="row">' +
        '<label class="field"><span>Category</span><select id="tm-cat" data-action="tm-cat">' + categoryOptions(state, selCat) + '</select></label>' +
        '<label class="field"><span>Activity</span><select id="tm-act">' + activityOptions(state, selCat) + '</select></label>' +
        '<label class="field narrow"><span>Intensity</span><select id="tm-int">' +
          '<option value="light">Light</option><option value="normal" selected>Normal</option><option value="hard">Hard</option>' +
        '</select></label>' +
        '<div class="actions"><button class="btn btn-primary" data-action="timer-start">Start</button></div></div>';
    }

    var out = panel('Focus timer', state.timer ? 'running' : 'idle', timerBody);

    out += panel('Log an activity', '',
      '<div class="row">' +
        '<label class="field"><span>Category</span><select id="lg-cat" data-action="lg-cat">' + categoryOptions(state, selCat) + '</select></label>' +
        '<label class="field"><span>Activity</span><select id="lg-act">' + activityOptions(state, selCat) + '</select></label>' +
        '<label class="field narrow"><span>Amount</span><input id="lg-amt" type="number" min="1" value="30"></label>' +
        '<label class="field narrow"><span>Intensity</span><select id="lg-int">' +
          '<option value="light">Light</option><option value="normal" selected>Normal</option><option value="hard">Hard</option>' +
        '</select></label>' +
        '<label class="field narrow"><span>Date</span><input id="lg-date" type="date" value="' + today + '" min="' + Cal.addDays(today, -7) + '" max="' + today + '"></label>' +
      '</div>' +
      '<div class="row"><label class="field"><span>Note</span><input id="lg-note" placeholder="optional"></label>' +
      '<div class="actions"><button class="btn btn-primary" data-action="log-add">Log it</button></div></div>' +
      '<div class="small muted">Backdated entries award EXP but never advance a past quest or undo a penalty.</div>');

    var rows = '';
    for (var i = state.log.length - 1; i >= 0 && rows.split('<tr').length <= 40; i--) {
      var e = state.log[i];
      rows += '<tr><td class="muted">' + escape(e.forDate) + (e.backdated ? ' <span class="small">&#8617;</span>' : '') + '</td>' +
        '<td><span class="quest-cat">' + escape(catName(state, e.categoryId)) + '</span> ' + escape(e.activityName) + '</td>' +
        '<td class="muted">' + num(e.amount) + ' ' + escape(e.unit) + '</td>' +
        '<td class="num good">+' + num(e.exp) + ' EXP</td>' +
        '<td class="num gold">' + (e.gold ? '+' + num(e.gold) : '&mdash;') + '</td></tr>';
    }
    out += panel('History', state.log.length + ' entries', rows ? '<table class="log">' + rows + '</table>' : '<div class="empty">Nothing logged yet.</div>');
    return out;
  }

  // Shop ---------------------------------------------------------------------

  function shopScreen(state) {
    var items = '';
    for (var i = 0; i < state.shop.items.length; i++) {
      var it = state.shop.items[i];
      var afford = state.player.gold >= it.cost;
      items += '<div class="card"><div class="cat-top"><span class="cat-name">' + escape(it.name) + '</span>' +
        '<span class="gold">' + num(it.cost) + 'g</span></div>' +
        (it.note ? '<div class="small muted">' + escape(it.note) + '</div>' : '') +
        '<div style="margin-top:10px"><button class="btn btn-sm ' + (afford ? 'btn-gold' : '') + '" data-action="buy" data-id="' + escape(it.id) + '">Buy</button> ' +
        (it.builtin ? '' : '<button class="btn btn-sm btn-danger" data-action="shop-remove" data-id="' + escape(it.id) + '">Remove</button>') +
        '</div></div>';
    }

    var out = panel('Shop', num(state.player.gold) + ' Gold', '<div class="grid">' + items + '</div>');

    out += panel('Add a reward', 'price your own',
      '<div class="row">' +
        '<label class="field"><span>Name</span><input id="sh-name" placeholder="Game night"></label>' +
        '<label class="field narrow"><span>Cost</span><input id="sh-cost" type="number" min="1" value="500"></label>' +
        '<label class="field"><span>Note</span><input id="sh-note" placeholder="optional"></label>' +
        '<div class="actions"><button class="btn btn-primary" data-action="shop-add">Add</button></div>' +
      '</div>');

    var hist = '';
    for (var p = state.shop.purchases.length - 1; p >= 0 && p > state.shop.purchases.length - 21; p--) {
      var pu = state.shop.purchases[p];
      hist += '<div class="small"><span class="muted">' + escape(pu.date) + '</span> ' + escape(pu.name) +
              ' <span class="gold">-' + num(pu.cost) + 'g</span></div>';
    }
    out += panel('Cash-outs', state.shop.purchases.length + ' total', hist || '<div class="empty">Nothing bought yet.</div>');
    return out;
  }

  // Records ------------------------------------------------------------------

  function recordsScreen(state) {
    var today = Cal.todayKey();

    var ach = '';
    for (var i = 0; i < Awards.DEFS.length; i++) {
      var a = Awards.DEFS[i], got = state.unlocked.indexOf(a.id) !== -1;
      ach += '<div class="card" style="' + (got ? '' : 'opacity:.5') + '">' +
        '<div class="cat-name">' + (got ? '' : '<span class="muted">? </span>') + escape(a.name) + '</div>' +
        '<div class="small muted">' + escape(a.desc) + '</div>' +
        (got && a.isTitle ? '<div style="margin-top:8px"><button class="btn btn-sm" data-action="equip" data-id="' + escape(a.id) + '">' +
          (state.player.equippedTitle === a.id ? 'Equipped' : 'Equip title') + '</button></div>' : '') +
      '</div>';
    }
    var out = panel('Achievements', state.unlocked.length + ' / ' + Awards.DEFS.length, '<div class="grid">' + ach + '</div>');

    var ranges = '';
    for (var r = 0; r < state.calendar.unableRanges.length; r++) {
      var rg = state.calendar.unableRanges[r];
      var started = Cal.compare(rg.start, today) <= 0;
      ranges += '<div class="small" style="padding:3px 0">' + escape(rg.start) + ' &rarr; ' + escape(rg.end) +
        (rg.note ? ' <span class="muted">' + escape(rg.note) + '</span>' : '') +
        (started ? ' <span class="muted">(locked)</span>' :
          ' <button class="btn btn-sm btn-danger" data-action="ur-remove" data-id="' + escape(rg.id) + '">Cancel</button>') + '</div>';
    }

    out += panel('Availability', state.player.restDays.remaining + ' rest days left this month',
      '<p class="small muted" style="margin-top:0">Unable days are planned ahead and unlimited. Rest days are for the flu &mdash; ' +
      'three a month, usable on today or yesterday. Both freeze your streak instead of resetting it.</p>' +
      '<div class="row">' +
        '<label class="field"><span>Unable from</span><input id="ur-start" type="date" min="' + Cal.addDays(today, 1) + '"></label>' +
        '<label class="field"><span>Until</span><input id="ur-end" type="date" min="' + Cal.addDays(today, 1) + '"></label>' +
        '<label class="field"><span>Note</span><input id="ur-note" placeholder="vacation"></label>' +
        '<div class="actions"><button class="btn btn-primary" data-action="ur-add">Declare</button></div>' +
      '</div>' + (ranges || '<div class="empty">No unable days scheduled.</div>') +
      '<div class="row" style="margin-top:14px"><div class="actions">' +
        '<button class="btn" data-action="rest-today">Spend a rest day on today</button> ' +
        '<button class="btn" data-action="rest-yesterday">&hellip; on yesterday</button>' +
      '</div></div>');

    out += panel('Player', '',
      '<div class="row"><label class="field"><span>Name</span><input id="pl-name" value="' + escape(state.player.name) + '"></label>' +
      '<div class="actions"><button class="btn" data-action="save-name">Save</button></div></div>' +
      '<label class="field"><span>Options</span>' +
      '<div class="small"><label><input type="checkbox" data-action="toggle-sound"' + (state.settings.sound ? ' checked' : '') + '> Sound</label> &nbsp; ' +
      '<label><input type="checkbox" data-action="toggle-voice"' + (state.settings.systemVoice ? ' checked' : '') + '> System voice</label></div></label>');

    // Quest template editor -------------------------------------------------
    var disabled = state.disabledTemplates || [];
    var rows = '', builtins = Quests.TEMPLATES, customs = state.customTemplates || [], i;
    function tplRow(tpl, isCustom) {
      var off = disabled.indexOf(tpl.id) !== -1;
      var pools = isCustom ? (tpl.pools || ['daily', 'weekly']) : ['daily', 'weekly'];
      return '<div class="card" style="margin-bottom:8px;' + (off ? 'opacity:.45' : '') + '">' +
        '<div class="cat-top"><span class="cat-name">' + escape(tpl.text.replace('{t}', tpl.baseTarget)) + '</span>' +
        '<span class="cat-exp">' + escape(catName(state, tpl.categoryId)) + ' &middot; ' + num(tpl.baseExp) + ' EXP</span></div>' +
        (tpl.how ? '<div class="small muted">' + escape(tpl.how) + '</div>' : '') +
        '<div class="small muted" style="margin-top:4px">' + pools.join(' + ') +
        (isCustom ? ' &middot; yours' : ' &middot; built-in') + '</div>' +
        '<div style="margin-top:8px">' +
        '<button class="btn btn-sm" data-action="tpl-toggle" data-id="' + escape(tpl.id) + '">' + (off ? 'Enable' : 'Disable') + '</button> ' +
        (isCustom ? '<button class="btn btn-sm btn-danger" data-action="tpl-remove" data-id="' + escape(tpl.id) + '">Delete</button>' : '') +
        '</div></div>';
    }
    for (i = 0; i < customs.length; i++) rows += tplRow(customs[i], true);
    for (i = 0; i < builtins.length; i++) rows += tplRow(builtins[i], false);

    out += panel('Quest templates', customs.length + ' custom &middot; ' + builtins.length + ' built-in',
      '<p class="small muted" style="margin-top:0">Daily and weekly quests are rolled from these. Write your own, ' +
      'or switch off any you never want to see. Weekly versions use 5&times; the target and 4&times; the reward ' +
      'unless you set them yourself.</p>' +
      '<div class="row">' +
        '<label class="field"><span>Quest text &mdash; use {t} where the number goes</span>' +
        '<input id="tp-text" placeholder="Do {t} pull-ups"></label>' +
        '<label class="field"><span>Category</span><select id="tp-cat">' + categoryOptions(state) + '</select></label>' +
      '</div>' +
      '<label class="field"><span>What counts?</span><input id="tp-how" placeholder="Total across the day, any grip."></label>' +
      '<div class="row">' +
        '<label class="field narrow"><span>Target</span><input id="tp-target" type="number" min="1" value="20"></label>' +
        '<label class="field narrow"><span>Unit</span><input id="tp-unit" placeholder="reps"></label>' +
        '<label class="field narrow"><span>EXP</span><input id="tp-exp" type="number" min="1" value="50"></label>' +
        '<label class="field narrow"><span>Type</span><select id="tp-mode">' +
          '<option value="count">Count</option><option value="time">Time (minutes)</option></select></label>' +
        '<label class="field narrow"><span>Appears in</span><select id="tp-pools">' +
          '<option value="daily,weekly">Daily + weekly</option>' +
          '<option value="daily">Daily only</option>' +
          '<option value="weekly">Weekly only</option></select></label>' +
        '<div class="actions"><button class="btn btn-primary" data-action="tpl-add">Add template</button></div>' +
      '</div>' +
      '<div style="margin-top:14px">' + rows + '</div>');

    out += panel('Developer', state.dev && state.dev.paused ? 'paused' : 'running',
      '<p class="small muted" style="margin-top:0">Pausing suspends penalties, streak changes, and gates entirely. ' +
      'Quests still roll and still pay out &mdash; you simply cannot lose anything. Use it while the app is being tuned.</p>' +
      '<button class="btn ' + (state.dev && state.dev.paused ? 'btn-primary' : 'btn-danger') + '" data-action="toggle-pause">' +
      (state.dev && state.dev.paused ? 'Resume the System' : 'Pause the System') + '</button>');

    out += panel('Save data', Store.available ? 'stored in this browser' : 'in memory only',
      '<div class="row"><div class="actions">' +
        '<button class="btn btn-primary" data-action="export">Export save</button> ' +
        '<button class="btn" data-action="import">Import save</button> ' +
        '<button class="btn btn-danger" data-action="wipe">Erase everything</button>' +
      '</div></div>' +
      '<textarea id="io-box" rows="4" placeholder="Paste a save here, then press Import." style="margin-top:10px"></textarea>' +
      '<div class="small muted">Browser storage can be cleared by accident. Export now and then.</div>');

    return out;
  }

  // Dispatch -----------------------------------------------------------------

  function render(state, screen, ctx) {
    var html;
    if (screen === 'quests') html = questsScreen(state);
    else if (screen === 'journey') html = journeyScreen(state);
    else if (screen === 'log') html = logScreen(state, ctx || {});
    else if (screen === 'shop') html = shopScreen(state);
    else if (screen === 'records') html = recordsScreen(state);
    else html = statusScreen(state);

    if (state.dev && state.dev.paused) {
      html = '<div class="banner paused">SYSTEM PAUSED &mdash; no penalties, no streak changes, no gates. ' +
             '<button class="btn btn-sm" data-action="unpause">Resume</button></div>' + html;
    }
    if (ctx && ctx.warning) html = '<div class="banner">' + escape(ctx.warning) + '</div>' + html;
    document.getElementById('screen').innerHTML = html;
    renderRail(state, screen);
  }

  function toast(message, kind) {
    var wrap = document.getElementById('toasts');
    var el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    el.textContent = message;
    wrap.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 5200);
  }

  function levelUpOverlay(categoryName, level, onDone) {
    var ov = document.getElementById('overlay');
    ov.innerHTML = '<div class="levelup"><div class="lu-title">LEVEL UP</div>' +
      '<div class="lu-sub">' + escape(categoryName) + ' reached LV ' + level + '</div>' +
      '<div class="lu-hint">click to continue</div></div>';
    ov.hidden = false;
    var closed = false;
    function close() {
      if (closed) return;
      closed = true;
      ov.hidden = true;
      ov.onclick = null;
      if (onDone) onDone();
    }
    ov.onclick = close;
    setTimeout(close, 2500);
  }

  return {
    SCREENS: SCREENS, escape: escape, render: render, renderRail: renderRail,
    toast: toast, levelUpOverlay: levelUpOverlay,
    activityOptions: activityOptions, categoryOptions: categoryOptions
  };
})();

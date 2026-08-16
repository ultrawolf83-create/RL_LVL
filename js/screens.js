// Screen renderers. Every function returns an HTML string; none of them touch
// the DOM directly. UI.render picks one and assigns the result.
var Screens = (function () {
  'use strict';

  var esc, num, panel, catName;

  function bind(helpers) {
    esc = helpers.escape; num = helpers.num; panel = helpers.panel; catName = helpers.catName;
  }

  function subName(state, categoryId, subId) {
    var s = Quests.subById(state, categoryId, subId);
    return s ? s.name : '';
  }

  function categoryOptions(state, selected) {
    var html = '';
    for (var i = 0; i < state.categories.length; i++) {
      var c = state.categories[i];
      html += '<option value="' + esc(c.id) + '"' + (c.id === selected ? ' selected' : '') + '>' + esc(c.name) + '</option>';
    }
    return html;
  }

  function modeOptions() {
    var html = '';
    for (var i = 0; i < Tiers.GAMEMODES.length; i++) {
      html += '<option value="' + esc(Tiers.GAMEMODES[i]) + '">' + esc(Tiers.GAMEMODES[i]) + '</option>';
    }
    return html + '<option value="__custom">Custom&hellip;</option>';
  }

  function tierOptions(selectedId) {
    var html = '';
    for (var i = 0; i < Tiers.TIERS.length; i++) {
      var t = Tiers.TIERS[i];
      html += '<option value="' + t.id + '"' + (t.id === selectedId ? ' selected' : '') + '>' +
              t.label + '</option>';
    }
    return html;
  }

  function subOptions(state, categoryId) {
    var c = Quests.categoryById(state, categoryId);
    var html = '<option value="">— whole category —</option>';
    if (!c) return html;
    for (var i = 0; i < (c.subs || []).length; i++) {
      html += '<option value="' + esc(c.subs[i].id) + '">' + esc(c.subs[i].name) + '</option>';
    }
    return html;
  }

  function activityOptions(state, categoryId) {
    var c = Quests.categoryById(state, categoryId);
    if (!c) return '';
    var html = '';
    for (var a = 0; a < c.activities.length; a++) {
      html += '<option value="' + esc(c.activities[a].id) + '">' + esc(c.activities[a].name) +
              ' (' + c.activities[a].rate + '/' + esc(c.activities[a].unit) + ')</option>';
    }
    return html;
  }

  // Status -------------------------------------------------------------------

  function bars(state) {
    var html = '';
    for (var i = 0; i < state.categories.length; i++) {
      var c = state.categories[i];
      html += '<div class="cat' + (c.frozen ? ' frozen' : '') + '">' +
        '<div class="cat-top"><span class="cat-name">' + esc(c.name) +
          '<span class="cat-lv">LV ' + c.level + '</span>' +
          (c.frozen ? ' <span class="chip frost">Frozen</span>' : '') + '</span>' +
        '<span class="cat-exp">' + num(c.exp) + ' / ' + num(Engine.expToNext(c.level)) + ' EXP' +
          '<button class="btn btn-sm" data-action="freeze" data-id="' + esc(c.id) + '">' +
          (c.frozen ? 'Unfreeze' : 'Freeze') + '</button></span></div>' +
        '<div class="bar"><div class="bar-fill" style="width:' + Engine.progressPct(c).toFixed(1) + '%"></div></div>' +
        (Tiers.isTierScaled(c)
          ? '<div class="cat-note">the practice track &mdash; hours put in, plus every rung climbed past where you started</div>'
          : '');

      var subs = c.subs || [];
      var tiered = Tiers.isTierScaled(c);
      if (subs.length) {
        // Tiered sections hold no EXP, so only level-tracked ones can be split.
        var levelSubs = [];
        for (var ls = 0; ls < subs.length; ls++) {
          if (!Tiers.isTierSection(c, subs[ls])) levelSubs.push(subs[ls]);
        }
        var bal = levelSubs.length
          ? Engine.balance({ level: c.level, exp: c.exp, subs: levelSubs })
          : { total: 0, parts: [], other: { pct: 0 } };
        if (bal.total > 0) {
          var seg = '', key = '', k;
          for (k = 0; k < bal.parts.length; k++) {
            seg += '<i class="s' + (k % 5) + '" style="width:' + bal.parts[k].pct.toFixed(2) + '%" title="' +
                   esc(bal.parts[k].name) + ' ' + num(bal.parts[k].exp) + ' EXP"></i>';
            key += '<span class="bk s' + (k % 5) + '">' + esc(bal.parts[k].name) + ' ' +
                   Math.round(bal.parts[k].pct) + '%</span>';
          }
          if (bal.other.pct > 0.5) {
            seg += '<i class="rest" style="width:' + bal.other.pct.toFixed(2) + '%" title="No section ' + num(bal.other.exp) + ' EXP"></i>';
            key += '<span class="bk rest">no section ' + Math.round(bal.other.pct) + '%</span>';
          }
          html += '<div class="balance" aria-hidden="true">' + seg + '</div><div class="balance-key">' + key + '</div>';
        }
        html += '<div class="subs">';
        for (var s = 0; s < subs.length; s++) {
          var sb = subs[s], sfroz = sb.frozen || c.frozen;
          var isTier = Tiers.isTierSection(c, sb);
          var badge, meter, right, controls = '';
          if (isTier) {
            var tier = Tiers.tierOf(sb);
            var peak = Tiers.peakOf(sb);
            badge = '<span class="tier-badge t' + Tiers.rankOf(tier) + '">' + tier.label + '</span>';
            meter = Tiers.clampTr(sb.tr);
            right = '<span class="tr-read">TR ' + Tiers.clampTr(sb.tr) + '</span>' +
                    (Tiers.rankOf(peak) > Tiers.rankOf(tier)
                      ? ' <span class="muted small">peak ' + peak.label + '</span>' : '') +
                    (Tiers.rungsAhead(Tiers.startOf(sb)) > 0
                      ? ' <span class="rung-worth">+' + num(Tiers.perRung(Tiers.startOf(sb))) + '/rung</span>'
                      : ' <span class="muted small">ladder complete</span>');
            var rung = Tiers.perRung(Tiers.startOf(sb));
            controls =
              '<select class="tier-pick" data-action="sub-tier" data-cat="' + esc(c.id) + '" data-id="' + esc(sb.id) + '" ' +
              'title="Started at ' + esc(Tiers.startOf(sb).label) + '. Each rung above your peak pays ' +
              num(rung) + ' EXP to ' + esc(c.name) + '.">' + tierOptions(tier.id) + '</select>' +
              '<input class="tr-input" type="number" min="' + Tiers.TR_MIN + '" max="' + Tiers.TR_MAX + '" ' +
              'value="' + Tiers.clampTr(sb.tr) + '" data-action="sub-tr" data-cat="' + esc(c.id) + '" ' +
              'data-id="' + esc(sb.id) + '" title="Your TR in this kit, 1 to 100">';
          } else {
            badge = '<span class="sub-lv">LV ' + sb.level + '</span>';
            meter = Engine.progressPct(sb);
            right = num(sb.exp) + ' / ' + num(Engine.expToNext(sb.level));
          }
          if (tiered) {
            // Under a tiered attribute, let a section flip between the two
            // tracks. Practice is training time, not a rank.
            controls += '<button class="btn btn-sm btn-icon" data-action="sub-scale" data-cat="' + esc(c.id) +
              '" data-id="' + esc(sb.id) + '" title="' +
              (isTier ? 'Convert to a practice track with levels' : 'Convert to a kit with a tier') + '">' +
              (isTier ? '&#8644;LV' : '&#8644;TR') + '</button>';
          }
          html += '<div class="sub' + (sfroz ? ' frozen' : '') + (isTier ? ' tiered' : '') + '">' +
            '<div class="sub-top"><span class="sub-name">' + esc(sb.name) + badge +
              (sb.frozen ? ' <span class="chip frost">Frozen</span>' : '') + '</span>' +
            '<span class="sub-exp">' + right + controls +
              '<button class="btn btn-sm btn-icon" data-action="sub-freeze" data-cat="' + esc(c.id) + '" data-id="' + esc(sb.id) + '" title="' +
              (sb.frozen ? 'Unfreeze' : 'Freeze') + '">' + (sb.frozen ? '&#9832;' : '&#10052;') + '</button>' +
              '<button class="btn btn-sm btn-icon btn-danger" data-action="sub-remove" data-cat="' + esc(c.id) + '" data-id="' + esc(sb.id) + '" title="Delete">&times;</button>' +
            '</span></div>' +
            '<div class="bar mini"><div class="bar-fill" style="width:' + meter.toFixed(1) + '%"></div></div>' +
          '</div>';
        }
        html += '</div>';
      }
      html += '</div>';
    }
    return html;
  }

  // What the app should answer the moment it opens: where am I today, what is
  // left, and what have I stopped touching.
  function todayPanel(state) {
    var today = Cal.todayKey();
    var day = Cal.daySummary(state, today);
    var quests = state.daily.date === today ? state.daily.quests : [];
    var i, done = 0, habitsDone = 0, habits = 0, left = [];
    for (i = 0; i < quests.length; i++) {
      if (quests[i].habit) habits++;
      if (quests[i].done) { done++; if (quests[i].habit) habitsDone++; }
      else left.push(quests[i]);
    }

    var body = '<div class="dev-stats">' +
      '<div class="dev-stat"><div class="k">Earned today</div><div class="v">' + num(day.exp) + ' EXP' +
        (day.gold ? ' <span class="muted gold">+' + num(day.gold) + 'g</span>' : '') + '</div></div>' +
      '<div class="dev-stat"><div class="k">Quests</div><div class="v">' + done + ' / ' + quests.length +
        (quests.length && done === quests.length ? ' <span class="good">clear</span>' : '') + '</div></div>' +
      (habits
        ? '<div class="dev-stat"><div class="k">Upkeep</div><div class="v">' + habitsDone + ' / ' + habits +
          (habitsDone === habits ? ' <span class="good">done</span>' : '') + '</div></div>'
        : '') +
      '<div class="dev-stat"><div class="k">Entries</div><div class="v">' + day.entries + '</div></div>' +
    '</div>';

    if (left.length) {
      var names = '';
      for (i = 0; i < left.length && i < 4; i++) {
        names += '<div class="ms">' + esc(left[i].text) +
          ' <span class="muted small">' + num(left[i].exp) + ' EXP</span></div>';
      }
      if (left.length > 4) names += '<div class="small muted">and ' + (left.length - 4) + ' more</div>';
      body += '<div style="margin-top:14px"><div class="label small muted" style="letter-spacing:1.6px;' +
        'text-transform:uppercase;margin-bottom:6px">Still open</div>' + names + '</div>';
    } else if (quests.length) {
      body += '<div class="small good" style="margin-top:14px">Everything cleared. Nothing owed today.</div>';
    }

    // Silence is the thing a tracker is worst at surfacing, so name it.
    var cold = Trends.neglected(state, 7, today);
    if (cold.length) {
      var warn = '';
      for (i = 0; i < cold.length; i++) {
        warn += '<span class="chip locked" style="color:var(--danger);border-color:#4a1c1e">' +
          esc(cold[i].name) + ' &middot; ' +
          (cold[i].days === null ? 'never' : cold[i].days + 'd') + '</span>';
      }
      body += '<div style="margin-top:14px"><div class="label small muted" style="letter-spacing:1.6px;' +
        'text-transform:uppercase;margin-bottom:6px">Gone quiet</div>' + warn + '</div>';
    }

    return panel('Today', esc(today), body);
  }

  function status(state, ctx) {
    ctx = ctx || {};
    var rank = Engine.rankFor(Engine.totalLevels(state));
    var title = state.player.equippedTitle ? Awards.byId(state.player.equippedTitle) : null;
    var bonus = Math.round((Engine.streakBonus(state.player.streak, Perks.streakCap(state)) - 1) * 100);
    var penalty = state.daily.penaltyQuest && !state.daily.penaltyQuest.done;

    var hero = '<div class="hero">' +
      '<div class="rank-badge">' + rank + '</div>' +
      '<div><div class="hero-name">' + esc(state.player.name) + '</div>' +
      (title ? '<div class="hero-title">&laquo; ' + esc(title.name) + ' &raquo;</div>'
             : '<div class="hero-title muted">no title equipped</div>') +
      '<div class="hero-meta">Total level ' + Engine.totalLevels(state) + ' &middot; ' + num(state.stats.totalExp) + ' lifetime exp</div></div>' +
      '<div class="stat-row">' +
        '<div class="stat"><div class="k">Streak</div><div class="v">' + state.player.streak + 'd</div></div>' +
        '<div class="stat"><div class="k">Exp bonus</div><div class="v">+' + bonus + '%</div></div>' +
        '<div class="stat"><div class="k">Gold</div><div class="v gold">' + num(state.player.gold) + '</div></div>' +
      '</div></div>';

    var out = '';
    if (penalty) out += '<div class="banner">Penalty quest active &mdash; gold income is suspended until it is cleared.</div>';
    out += panel('Status', 'Rank ' + rank, hero);
    out += todayPanel(state);
    out += panel('Attributes', 'frozen = no quests, no penalties', bars(state));

    var subParent = ctx.subCat || state.categories[0].id;
    var parentTiered = Tiers.isTierScaled(Quests.categoryById(state, subParent));
    var subKind = ctx.subKind || 'tier';
    var wantTier = parentTiered && subKind === 'tier';
    out += panel('Sections', 'break an attribute into the things you actually work on',
      (parentTiered
        ? '<p class="hint">A <strong>kit</strong> holds no EXP: it is a tier you declare and a TR from 1 to 100 ' +
          'that you set. A <strong>practice</strong> section is an ordinary level track, for training that is not ' +
          'a rank. Start a kit at the tier you actually hold &mdash; that much is ' +
          'free &mdash; and every rung you climb <em>past</em> it pays EXP into the attribute itself. ' +
          'The climb ahead of you is worth ' + num(Tiers.PROMOTION_BUDGET) + ' EXP wherever you join it, split ' +
          'across the rungs you have left, so starting high does not hand you a fortune for one promotion.</p>'
        : '<p class="hint">Add Math and Science under Academic, or Lifting and Running under Physical. ' +
          'A section keeps its own level, and time logged to it credits both the section and its parent.</p>') +
      '<div class="row">' +
        '<label class="field"><span>Parent attribute</span><select id="sb-cat" data-action="sb-cat">' +
          categoryOptions(state, subParent) + '</select></label>' +
        (wantTier
          ? '<label class="field"><span>Gamemode</span><select id="sb-mode" data-action="sb-mode">' +
              modeOptions() + '</select></label>'
          : '') +
        '<label class="field"><span>' + (wantTier ? 'Name' : 'Section name') + '</span><input id="sb-name" value="' +
          (wantTier ? esc(Tiers.GAMEMODES[0]) : '') + '" placeholder="' +
          (wantTier ? 'Crystal' : parentTiered ? 'Practice' : 'Math') + '"></label>' +
        (parentTiered
          ? '<label class="field narrow"><span>Type</span><select id="sb-kind" data-action="sb-kind">' +
              '<option value="tier"' + (subKind === 'tier' ? ' selected' : '') + '>Kit &mdash; tier + TR</option>' +
              '<option value="level"' + (subKind === 'level' ? ' selected' : '') + '>Practice &mdash; levels</option>' +
            '</select></label>'
          : '') +
        (wantTier
          ? '<label class="field narrow"><span>Starting tier</span><select id="sb-tier">' + tierOptions('lt5') + '</select></label>' +
            '<label class="field narrow"><span>TR</span><input id="sb-tr" type="number" min="' +
              Tiers.TR_MIN + '" max="' + Tiers.TR_MAX + '" value="50"></label>'
          : '') +
        '<div class="actions"><button class="btn btn-primary" data-action="sub-add">Add section</button></div>' +
      '</div>');

    var perks = Perks.activePerks(state), visible = Perks.visibleDefs(state), pHtml = '';
    for (var p = 0; p < visible.length; p++) {
      var def = visible[p], on = false;
      for (var k = 0; k < perks.length; k++) if (perks[k].id === def.id) on = true;
      pHtml += '<span class="chip' + (on ? '' : ' locked') + '" title="' + esc(def.desc) + '">' + esc(def.name) + '</span>';
    }
    out += panel('Passive perks', perks.length + ' / ' + visible.length + ' unlocked', pHtml);
    return out;
  }

  // Quests -------------------------------------------------------------------

  function questRow(state, quest, opts) {
    opts = opts || {};
    var cls = 'quest' + (quest.done ? ' done' : '') + (quest.isPenalty ? ' penalty' : '');
    var actions = '';
    if (!quest.done) {
      if (quest.target > 1) actions += '<button class="btn btn-sm" data-action="' + (opts.scope || 'daily') + '-inc" data-id="' + esc(quest.id) + '">+1</button>';
      actions += '<button class="btn btn-sm btn-primary" data-action="' + (opts.scope || 'daily') + '-done" data-id="' + esc(quest.id) + '">Clear</button>';
      // Habits are standing, not drawn, so there is nothing to swap them for.
      if (opts.reroll && !quest.habit) actions += '<button class="btn btn-sm btn-icon" data-action="reroll" data-id="' + esc(quest.id) + '" title="Swap this quest">&#8635;</button>';
    }
    var move = '';
    if (opts.move) {
      var sc = opts.scope || 'daily';
      move = '<div class="quest-move">' +
        '<button class="btn btn-sm btn-icon" data-action="quest-up" data-scope="' + sc + '" data-id="' + esc(quest.id) + '"' +
          (opts.first ? ' disabled' : '') + ' title="Move up">&#9650;</button>' +
        '<button class="btn btn-sm btn-icon" data-action="quest-down" data-scope="' + sc + '" data-id="' + esc(quest.id) + '"' +
          (opts.last ? ' disabled' : '') + ' title="Move down">&#9660;</button></div>';
    }
    var sub = quest.subId ? subName(state, quest.categoryId, quest.subId) : '';
    var needs = quest.target > 1 ? ' &middot; needs ' + num(quest.target) + ' ' + esc(quest.unit || '') : '';
    return '<div class="' + cls + '">' + move +
      '<div class="quest-body"><div class="quest-text">' + esc(quest.text) + '</div>' +
      (quest.how ? '<div class="quest-how">' + esc(quest.how) + '</div>' : '') +
      '<div class="quest-meta">' + (quest.habit ? '<span class="frost">habit</span> &middot; ' : '') +
      '<span class="quest-cat">' + esc(catName(state, quest.categoryId)) + '</span>' +
      (sub ? ' <span class="quest-sub">/ ' + esc(sub) + '</span>' : '') +
      ' &middot; ' + num(quest.exp) + ' exp' + needs +
      (quest.isPenalty ? ' &middot; <span class="danger">penalty</span>' : '') + '</div></div>' +
      '<div class="quest-prog">' + num(quest.progress) + ' / ' + num(quest.target) + '</div>' +
      '<div class="quest-actions">' + actions + '</div></div>';
  }

  function questGroups(state, list, opts) {
    var ui = state.ui || {};
    var mode = ui.questSort || 'custom';
    var collapsed = ui.collapsed || {};
    var groups = Quests.groupQuests(state, list, mode);
    var html = '', i, j;

    for (i = 0; i < groups.length; i++) {
      var g = groups[i];
      // Namespaced so collapsing Personal in the daily panel does not also
      // collapse it in the weekly one.
      var key = (opts.scope || 'daily') + ':' + g.id;
      var shut = !!collapsed[key];
      var pct = g.total ? (g.cleared / g.total) * 100 : 0;
      var allDone = g.cleared === g.total;

      var body = '';
      for (j = 0; j < g.quests.length; j++) {
        body += questRow(state, g.quests[j], {
          reroll: opts.reroll,
          scope: opts.scope,
          move: mode === 'custom' && g.quests.length > 1,
          first: j === 0,
          last: j === g.quests.length - 1
        });
      }

      html += '<div class="qgroup' + (shut ? ' shut' : '') + (allDone ? ' cleared' : '') + '">' +
        '<div class="qgroup-head">' +
          '<button class="qgroup-toggle" data-action="group-toggle" data-id="' + esc(key) + '" ' +
            'aria-expanded="' + (shut ? 'false' : 'true') + '">' +
            '<span class="caret">' + (shut ? '&#9656;' : '&#9662;') + '</span>' +
            '<span class="qgroup-name">' + esc(g.name) + '</span>' +
            '<span class="qgroup-count">' + g.cleared + ' / ' + g.total + '</span>' +
          '</button>' +
          '<span class="qgroup-bar"><i style="width:' + pct.toFixed(0) + '%"></i></span>' +
          (opts.reorderGroups !== false ?
            '<span class="qgroup-actions">' +
              '<button class="btn btn-sm btn-icon" data-action="group-up" data-id="' + esc(g.id) + '" title="Move this category up">&#9650;</button>' +
              '<button class="btn btn-sm btn-icon" data-action="group-down" data-id="' + esc(g.id) + '" title="Move this category down">&#9660;</button>' +
            '</span>' : '') +
        '</div>' +
        (shut ? '' : '<div class="qgroup-body">' + body + '</div>') +
      '</div>';
    }
    return html;
  }

  function quests(state) {
    var out = '', i;
    var pq = state.daily.penaltyQuest;
    if (pq && !pq.done) {
      out += panel('Penalty quest', 'gold income suspended',
        '<p class="hint">You left quests unfinished. Clear this to restore Gold income.</p>' +
        questRow(state, pq, { scope: 'penalty' }), 'alert');
    }

    var dq = state.daily.quests, cleared = 0;
    for (i = 0; i < dq.length; i++) if (dq[i].done) cleared++;
    var rr = state.player.rerolls.free + state.player.rerolls.purchased;
    var mode = (state.ui && state.ui.questSort) || 'custom';

    var sortOpts = '';
    for (i = 0; i < Quests.SORTS.length; i++) {
      sortOpts += '<option value="' + Quests.SORTS[i].id + '"' + (Quests.SORTS[i].id === mode ? ' selected' : '') + '>' +
                  esc(Quests.SORTS[i].label) + '</option>';
    }

    var controls = '<div class="qtools">' +
      '<label class="qtools-sort"><span>Order</span><select id="q-sort" data-action="quest-sort">' + sortOpts + '</select></label>' +
      '<button class="btn btn-sm" data-action="groups-expand">Expand all</button>' +
      '<button class="btn btn-sm" data-action="groups-collapse">Collapse all</button>' +
      '</div>' +
      (mode === 'custom'
        ? '<p class="hint">Use the arrows on a quest to reorder it inside its category, and the arrows on a category header to move the whole group. Category order sticks; quest order lasts the day.</p>'
        : '<p class="hint">Switch back to <em>My order</em> to arrange quests by hand.</p>');

    out += panel('Daily quests', cleared + ' / ' + dq.length + ' cleared &middot; ' + rr + ' re-roll' + (rr === 1 ? '' : 's'),
      controls + (dq.length
        ? questGroups(state, dq, { reroll: true, scope: 'daily' })
        : '<div class="empty">No quests today. Every category may be frozen.</div>'));

    if (state.gate) {
      var g = state.gate, ghtml = '';
      for (i = 0; i < g.tasks.length; i++) {
        ghtml += '<div class="ms' + (g.tasks[i].done ? ' done' : '') + '">' +
          '<input type="checkbox" data-action="gate-task" data-idx="' + i + '"' + (g.tasks[i].done ? ' checked' : '') + '> ' +
          esc(g.tasks[i].text) + '</div>' +
          (g.tasks[i].how ? '<div class="quest-how" style="margin:0 0 8px 26px">' + esc(g.tasks[i].how) + '</div>' : '');
      }
      var mins = Math.max(0, Math.round((g.expiresAt - Date.now()) / 60000));
      ghtml += '<div class="small gold" style="margin-top:12px">Reward ' + num(g.exp) + ' EXP &middot; ' + num(g.gold) + ' Gold</div>' +
        '<div class="small muted">Closes in ' + Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm. Letting it expire costs nothing.</div>';
      out += panel(esc(g.name) + ' &middot; rank ' + g.rank, 'gate open', ghtml, 'gate');
    }

    var wq = state.weekly.quests, wc = 0;
    for (i = 0; i < wq.length; i++) if (wq[i].done) wc++;
    out += panel('Weekly quests', wc + ' / ' + wq.length + ' cleared &middot; resets Monday',
      wq.length
        ? questGroups(state, wq, { scope: 'weekly', reroll: false, reorderGroups: false })
        : '<div class="empty">No weekly quests.</div>');
    return out;
  }

  // Calendar -----------------------------------------------------------------

  function calendar(state, ctx) {
    var today = Cal.todayKey();
    var y = ctx.calYear, m = ctx.calMonth;
    var cells = Cal.monthGrid(y, m);
    var dows = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    var grid = '';
    for (var d = 0; d < dows.length; d++) grid += '<div class="cal-dow">' + dows[d] + '</div>';
    for (var i = 0; i < cells.length; i++) {
      if (!cells[i]) { grid += '<div class="cal-day blank"></div>'; continue; }
      var s = Cal.daySummary(state, cells[i]);
      var cls = 'cal-day', mark = '';
      if (s.type === 'rest') { cls += ' rest'; mark = '<span class="mark rest">R</span>'; }
      else if (s.type === 'unable') { cls += ' unable'; mark = '<span class="mark unable">U</span>'; }
      else if (s.type === 'paused') { cls += ' paused'; }
      else if (s.result) {
        if (s.result.failed) { cls += ' failed'; mark = '<span class="mark failed">&times;</span>'; }
        else if (s.result.total && s.result.cleared >= s.result.total) { cls += ' perfect'; mark = '<span class="mark perfect">&#10003;</span>'; }
        else if (s.result.cleared) cls += ' partial';
      }
      if (s.isToday) cls += ' today';
      if (s.isFuture) cls += ' future';
      if (ctx.calSelected === cells[i]) cls += ' sel';
      grid += '<button class="' + cls + '" data-action="cal-pick" data-date="' + esc(cells[i]) + '">' +
        mark + '<span class="d">' + Number(cells[i].slice(8)) + '</span>' +
        (s.exp ? '<span class="e">' + num(s.exp) + '</span>' : '') + '</button>';
    }

    var nav = '<div class="cal-nav">' +
      '<button class="btn btn-sm" data-action="cal-prev">&larr;</button>' +
      '<span class="cal-title">' + Cal.monthLabel(y, m) + '</span>' +
      '<button class="btn btn-sm" data-action="cal-next">&rarr;</button>' +
      '<button class="btn btn-sm" data-action="cal-today">Today</button></div>';

    var legend = '<div class="cal-legend">' +
      '<span><i class="lg-perfect"></i>All cleared</span>' +
      '<span><i class="lg-partial"></i>Partly cleared</span>' +
      '<span><i class="lg-failed"></i>Missed</span>' +
      '<span><i class="lg-rest"></i>Rest day</span>' +
      '<span><i class="lg-unable"></i>Unable day</span></div>';

    var out = panel('Calendar', num(state.log.length) + ' entries logged',
      nav + '<div class="cal-grid">' + grid + '</div>' + legend);

    // Selected day detail
    var sel = ctx.calSelected;
    if (sel) {
      var info = Cal.daySummary(state, sel);
      var body = '';
      if (info.result) {
        body += '<div class="small" style="margin-bottom:10px">Quests ' + info.result.cleared + ' / ' + info.result.total +
          (info.result.failed ? ' &middot; <span class="danger">missed, ' + num(info.result.lost || 0) + ' EXP lost</span>' : '') +
          (info.result.live ? ' <span class="muted">(in progress)</span>' : '') + '</div>';
      }
      if (info.type !== 'normal') {
        body += '<div class="small ' + (info.type === 'unable' ? 'frost' : 'gold') + '" style="margin-bottom:10px">' +
          (info.type === 'unable' ? 'Unable day — declared in advance.' :
           info.type === 'rest' ? 'Rest day — taken from your monthly reserve.' :
           'System was paused.') + '</div>';
      }
      var rows = '';
      for (var L = state.log.length - 1; L >= 0; L--) {
        var e = state.log[L];
        if (e.forDate !== sel) continue;
        rows += '<tr><td><span class="quest-cat">' + esc(catName(state, e.categoryId)) + '</span>' +
          (e.subId ? ' <span class="quest-sub">/ ' + esc(subName(state, e.categoryId, e.subId)) + '</span>' : '') +
          ' ' + esc(e.activityName) + '</td>' +
          '<td class="muted">' + num(e.amount) + ' ' + esc(e.unit) + '</td>' +
          '<td class="num good">+' + num(e.exp) + '</td></tr>';
      }
      body += rows ? '<table class="log">' + rows + '</table>'
                   : '<div class="empty">Nothing logged on this day.</div>';

      var actions = '';
      if (sel === today || sel === Cal.addDays(today, -1)) {
        actions += '<button class="btn btn-gold" data-action="rest-on" data-date="' + esc(sel) + '">Spend a rest day here</button> ';
      }
      if (Cal.compare(sel, today) > 0) {
        actions += '<button class="btn" data-action="unable-on" data-date="' + esc(sel) + '">Mark unable</button> ';
      }
      if (info.type === 'unable') {
        actions += '<button class="btn btn-danger" data-action="unable-off" data-date="' + esc(sel) + '">Cancel unable</button>';
      }
      if (actions) body += '<div style="margin-top:14px">' + actions + '</div>';

      out += panel(esc(sel), num(info.exp) + ' EXP &middot; ' + info.entries + ' entr' + (info.entries === 1 ? 'y' : 'ies'), body);
    } else {
      out += panel('Availability', state.player.restDays.remaining + ' rest days left this month',
        '<p class="hint">Click any day above for its detail. Future days can be marked unable in advance &mdash; ' +
        'unlimited and free. Today and yesterday can take a rest day from your monthly reserve of ' +
        Perks.monthlyRestDays(state) + '. Both freeze your streak rather than resetting it.</p>');
    }
    return out;
  }

  // Archive ------------------------------------------------------------------

  function archive(state) {
    var total = Engine.totalLevels(state);
    var read = (state.lore && state.lore.read) || [];
    var open = Lore.unlocked(total);
    var next = Lore.nextSealed(total);

    // Recovered records first, newest at the top. Sealed ones are listed
    // compactly underneath so they read as a horizon, not as clutter.
    var body = '', i, e;
    for (i = open.length - 1; i >= 0; i--) {
      e = open[i];
      var unread = read.indexOf(e.id) === -1;
      body += '<div class="rec' + (unread ? ' unread' : '') + '">' +
        '<div class="rec-head"><span class="rec-no">RECORD ' + Lore.pad(e.id) + '</span>' +
        '<span class="rec-kind">' + esc(e.kind) + (unread ? ' &middot; <span class="danger">new</span>' : '') + '</span></div>' +
        '<div class="rec-title">' + esc(e.title) + '</div>' +
        '<pre class="rec-body">' + esc(e.body) + '</pre></div>';
    }
    if (!open.length) {
      body = '<div class="empty">Nothing recovered yet. The first record unseals on your first level-up.</div>';
    }

    var sealedRows = '';
    for (i = 0; i < Lore.ENTRIES.length; i++) {
      e = Lore.ENTRIES[i];
      if (total >= e.at) continue;
      sealedRows += '<div class="rec-sealed-row"><span class="rec-no">RECORD ' + Lore.pad(e.id) + '</span>' +
        '<span class="rec-redact">&#9608;&#9608;&#9608;&#9608;&#9608;&#9608;&#9608;&#9608;&#9608;</span>' +
        '<span class="rec-seal">total level ' + e.at + '</span></div>';
    }

    var out = panel('The Threshold Program', open.length + ' of ' + Lore.ENTRIES.length + ' recovered',
      '<p class="hint">Fragments recovered from the instrument. They unseal as your total level rises &mdash; ' +
      'currently <span class="frost">' + total + '</span>.' +
      (next ? ' The next is sealed until <span class="frost">' + next.at + '</span>.' : ' Nothing remains sealed.') +
      '</p>' +
      (read.length < open.length
        ? '<button class="btn btn-sm" data-action="lore-read-all">Mark all read</button>'
        : '') +
      '<div class="records">' + body + '</div>');

    if (sealedRows) {
      out += panel('Sealed', (Lore.ENTRIES.length - open.length) + ' remaining', sealedRows);
    }
    return out;
  }

  // Create -------------------------------------------------------------------

  function create(state) {
    var out = panel('How much is it worth?', 'read this once and the numbers stop being guesses',
      '<div class="guide">' +
      '<p>Most time-based activities in this app pay about <strong>1 EXP a minute</strong>. That gives you the ' +
      'only anchor you need:</p>' +
      '<p class="guide-rule">A quest is worth roughly the <strong>minutes of focused effort</strong> it costs you.</p>' +
      '<table class="guide-table">' +
        '<tr><th>The task takes</th><th>Pay about</th><th>Example</th></tr>' +
        '<tr><td>2&ndash;5 min</td><td>15&ndash;25</td><td>brushing your teeth, making the bed</td></tr>' +
        '<tr><td>10&ndash;15 min</td><td>40&ndash;60</td><td>a short review, tidying up</td></tr>' +
        '<tr><td>30 min</td><td>60&ndash;90</td><td>a workout, a reading session</td></tr>' +
        '<tr><td>1 hour</td><td>100&ndash;150</td><td>a real study block, a training session</td></tr>' +
        '<tr><td>2&ndash;3 hours</td><td>200&ndash;350</td><td>a full problem set, a long grind</td></tr>' +
      '</table>' +
      '<p>Then adjust for how you feel about it, not for how important it sounds:</p>' +
      '<ul>' +
        '<li><strong>&times;1.5 if you dread it.</strong> The number is not a description of the task. It is a ' +
        'bribe. Pay more for the thing you avoid or you will keep avoiding it.</li>' +
        '<li><strong>&times;0.5 if you would do it anyway.</strong> Paying full price for something you enjoy ' +
        'quietly steers your whole day toward it.</li>' +
        '<li><strong>Never pay for an outcome you do not control.</strong> "Win 8 matches" is fair because you ' +
        'can play more. "Get an A" is a main quest milestone, not a daily.</li>' +
      '</ul>' +
      '<p class="guide-rule">Sanity check: a full day of quests pays <strong>250&ndash;400 EXP</strong>. If one ' +
      'quest is worth more than an entire day, it is a main quest milestone, not a daily.</p>' +
      '<h4>Weekly quests</h4>' +
      '<p>They default to 5&times; the daily target for 4&times; the reward. That gap is deliberate: a week of ' +
      'work done in one sitting should pay slightly less per unit than doing it daily, because the daily version ' +
      'is the harder discipline. Override both if a template needs it &mdash; brushing your teeth 70 times is not ' +
      'a weekly quest.</p>' +
      '<h4>Main quests</h4>' +
      '<ul>' +
        '<li><strong>Milestones: 100&ndash;300 each.</strong> A milestone should be a week or two of work. If you ' +
        'can clear one in an evening, it is a daily quest wearing a costume.</li>' +
        '<li><strong>Completion payout: 300&ndash;800.</strong> Roughly the sum of the milestones again, so ' +
        'finishing is worth as much as the whole climb.</li>' +
        '<li><strong>Boss: 300&ndash;600.</strong> A boss is one decisive event, not accumulated work. Losing ' +
        'costs 25% of that, so do not set it so high that a bad day is devastating.</li>' +
        '<li><strong>Gold: 20&ndash;40% of the EXP.</strong> That matches the rate you earn it at naturally.</li>' +
      '</ul>' +
      '<p class="muted small">Everything here is a starting point. The one rule worth keeping is that the numbers ' +
      'steer you: whatever you overpay for is what you will end up doing.</p>' +
      '</div>');

    out += mainQuestForm(state);
    out += templatePanel(state);
    return out;
  }

  // Main quests --------------------------------------------------------------

  function mainQuestForm(state) {
    return panel('New main quest', 'a long goal you set yourself',
      '<div class="row">' +
        '<label class="field"><span>Name</span><input id="mq-name" placeholder="Get a six-pack"></label>' +
        '<label class="field"><span>Attribute</span><select id="mq-cat">' + categoryOptions(state) + '</select></label>' +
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
  }

  function journey(state) {
    var today = Cal.todayKey();
    var out = '';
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
          '<input type="checkbox" data-action="ms-toggle" data-quest="' + esc(q.id) + '" data-ms="' + esc(mi.id) + '"' +
          (mi.done ? ' checked disabled' : '') + '> ' + esc(mi.text) +
          ' <span class="muted small">' + num(mi.exp) + ' EXP</span></div>';
      }
      var boss = '';
      if (q.boss) {
        if (allDone) {
          boss = '<div style="margin-top:14px;border-top:1px solid var(--line-soft);padding-top:12px">' +
            '<div class="gold">BOSS &mdash; ' + esc(q.boss.name) + '</div>' +
            '<div class="small muted">' + num(q.boss.exp) + ' EXP &middot; ' + num(q.boss.gold) + ' Gold' +
            (q.boss.defeated ? ' &middot; <span class="danger">retry pays 60%</span>' : '') + '</div>' +
            '<div style="margin-top:10px">' +
            '<button class="btn btn-primary btn-sm" data-action="boss-win" data-quest="' + esc(q.id) + '">Victory</button> ' +
            '<button class="btn btn-danger btn-sm" data-action="boss-lose" data-quest="' + esc(q.id) + '">Defeat</button>' +
            '</div></div>';
        } else {
          boss = '<div class="small muted" style="margin-top:12px">Boss locked: ' + esc(q.boss.name) + '</div>';
        }
      }
      body += '<div class="card' + (overdue ? ' overdue' : '') + '" style="margin-bottom:11px">' +
        '<div class="cat-top"><span class="cat-name">' + esc(q.name) + '</span>' +
        '<span class="cat-exp">' + esc(catName(state, q.categoryId)) +
        (q.deadline ? ' &middot; <span class="' + (overdue ? 'danger' : 'muted') + '">' + esc(q.deadline) + (overdue ? ' OVERDUE' : '') + '</span>' : '') +
        '</span></div>' + ms + boss +
        '<div style="margin-top:12px"><button class="btn btn-sm btn-danger" data-action="mq-abandon" data-quest="' + esc(q.id) + '">Abandon</button></div>' +
      '</div>';
    }
    out += panel('Active quests', '', body ||
      '<div class="empty">No active main quests. Write one on the Create screen.</div>');

    var done = '';
    for (var d = 0; d < state.mainQuests.length; d++) {
      var cq = state.mainQuests[d];
      if (cq.status === 'active') continue;
      done += '<div class="small ' + (cq.status === 'completed' ? 'good' : 'muted') + '">' +
        (cq.status === 'completed' ? '&#10003; ' : '&times; ') + esc(cq.name) + '</div>';
    }
    if (done) out += panel('Records of the past', '', done);
    return out;
  }

  // Log ----------------------------------------------------------------------

  function log(state, ctx) {
    var today = Cal.todayKey();
    var selCat = ctx.logCat || state.categories[0].id;

    var timerBody;
    if (state.timer) {
      var elapsed = Math.floor((Date.now() - state.timer.startedAt) / 1000);
      var mm = Math.floor(elapsed / 60), ss = elapsed % 60;
      timerBody = '<div class="timer-display">' + (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss + '</div>' +
        '<div class="center small muted" style="margin-bottom:14px">' + esc(state.timer.label) + '</div>' +
        '<div class="center"><button class="btn btn-primary" data-action="timer-stop">Stop and log</button> ' +
        '<button class="btn btn-danger" data-action="timer-cancel">Discard</button></div>';
    } else {
      timerBody = '<div class="row">' +
        '<label class="field"><span>Category</span><select id="tm-cat" data-action="tm-cat">' + categoryOptions(state, selCat) + '</select></label>' +
        '<label class="field"><span>Section</span><select id="tm-sub">' + subOptions(state, selCat) + '</select></label>' +
        '<label class="field"><span>Activity</span><select id="tm-act">' + activityOptions(state, selCat) + '</select></label>' +
        '<label class="field narrow"><span>Intensity</span><select id="tm-int">' +
          '<option value="light">Light</option><option value="normal" selected>Normal</option><option value="hard">Hard</option></select></label>' +
        '<div class="actions"><button class="btn btn-primary" data-action="timer-start">Start</button></div></div>';
    }

    var out = panel('Focus timer', state.timer ? 'running' : 'idle', timerBody);

    out += panel('Log an activity', '',
      '<div class="row">' +
        '<label class="field"><span>Category</span><select id="lg-cat" data-action="lg-cat">' + categoryOptions(state, selCat) + '</select></label>' +
        '<label class="field"><span>Section</span><select id="lg-sub">' + subOptions(state, selCat) + '</select></label>' +
        '<label class="field"><span>Activity</span><select id="lg-act">' + activityOptions(state, selCat) + '</select></label>' +
        '<label class="field narrow"><span>Amount</span><input id="lg-amt" type="number" min="1" value="30"></label>' +
        '<label class="field narrow"><span>Intensity</span><select id="lg-int">' +
          '<option value="light">Light</option><option value="normal" selected>Normal</option><option value="hard">Hard</option></select></label>' +
        '<label class="field narrow"><span>Date</span><input id="lg-date" type="date" value="' + today + '" min="' + Cal.addDays(today, -7) + '" max="' + today + '"></label>' +
      '</div>' +
      '<div class="row"><label class="field"><span>Note</span><input id="lg-note" placeholder="optional"></label>' +
      '<div class="actions"><button class="btn btn-primary" data-action="log-add">Log it</button></div></div>' +
      '<div class="small muted">Backdated entries award EXP but never advance a past quest or undo a penalty.</div>');

    var filter = ctx.logFilter || {};
    var entries = Trends.filterLog(state, filter);
    var sums = Trends.totals(entries);
    var filtering = !!(filter.text || filter.categoryId || filter.from || filter.to);
    var CAP = 200;

    var controls = '<div class="row">' +
      '<label class="field"><span>Search</span><input id="lf-text" value="' + esc(filter.text || '') +
        '" placeholder="activity or note" data-action="log-filter"></label>' +
      '<label class="field"><span>Attribute</span><select id="lf-cat" data-action="log-filter">' +
        '<option value="">All</option>' + categoryOptions(state, filter.categoryId) + '</select></label>' +
      '<label class="field narrow"><span>From</span><input id="lf-from" type="date" value="' +
        esc(filter.from || '') + '" data-action="log-filter"></label>' +
      '<label class="field narrow"><span>To</span><input id="lf-to" type="date" value="' +
        esc(filter.to || '') + '" data-action="log-filter"></label>' +
      '<div class="actions">' +
        (filtering ? '<button class="btn btn-sm" data-action="log-filter-clear">Clear</button>' : '') +
        '<button class="btn btn-sm" data-action="log-csv">Export CSV</button>' +
      '</div></div>' +
      '<div class="small" style="margin-bottom:12px">' +
        '<span class="muted">' + (filtering ? 'Matching' : 'All') + '</span> ' +
        num(sums.count) + ' entries &middot; <span class="good">' + num(sums.exp) + ' EXP</span> &middot; ' +
        '<span class="gold">' + num(sums.gold) + ' gold</span>' +
        (entries.length > CAP ? ' <span class="muted">&mdash; showing the newest ' + CAP + '</span>' : '') +
      '</div>';

    var rows = '';
    for (var i = 0; i < entries.length && i < CAP; i++) {
      var e = entries[i];
      rows += '<tr><td class="muted">' + esc(e.forDate) + (e.backdated ? ' &#8617;' : '') +
        (e.edited ? ' <span class="muted" title="edited">&#9998;</span>' : '') + '</td>' +
        '<td><span class="quest-cat">' + esc(catName(state, e.categoryId)) + '</span>' +
        (e.subId ? ' <span class="quest-sub">/ ' + esc(subName(state, e.categoryId, e.subId)) + '</span>' : '') +
        ' ' + esc(e.activityName) + '</td>' +
        '<td class="num"><input class="amt-input" type="number" min="1" value="' + num(e.amount) + '" ' +
          'data-action="log-amount" data-id="' + esc(e.id) + '" title="Correct this amount"> ' +
          '<span class="muted">' + esc(e.unit) + '</span></td>' +
        '<td class="num good">+' + num(e.exp) + '</td>' +
        '<td class="num gold">' + (e.gold ? '+' + num(e.gold) : '&mdash;') + '</td>' +
        '<td class="num"><button class="btn btn-sm btn-icon btn-danger" data-action="log-delete" ' +
          'data-id="' + esc(e.id) + '" title="Delete this entry">&times;</button></td></tr>';
    }
    out += panel('History', num(state.log.length) + ' entries total',
      '<p class="hint">Correct an amount in place, or strike an entry out. EXP and Gold move with it, in full ' +
      '&mdash; a correction can take a level back, because that level was never earned. Every change here is ' +
      'undoable.</p>' + controls +
      (rows ? '<table class="log">' + rows + '</table>'
            : '<div class="empty">' + (filtering ? 'Nothing matches that filter.' : 'Nothing logged yet.') + '</div>'));
    return out;
  }

  // Shop ---------------------------------------------------------------------

  function shop(state) {
    var items = '';
    for (var i = 0; i < state.shop.items.length; i++) {
      var it = state.shop.items[i];
      var afford = state.player.gold >= it.cost;
      items += '<div class="card"><div class="cat-top"><span class="cat-name">' + esc(it.name) + '</span>' +
        '<span class="gold">' + num(it.cost) + 'g</span></div>' +
        (it.note ? '<div class="small muted">' + esc(it.note) + '</div>' : '') +
        '<div style="margin-top:12px"><button class="btn btn-sm ' + (afford ? 'btn-gold' : '') + '" data-action="buy" data-id="' + esc(it.id) + '">Buy</button> ' +
        (it.builtin ? '' : '<button class="btn btn-sm btn-danger" data-action="shop-remove" data-id="' + esc(it.id) + '">Remove</button>') +
        '</div></div>';
    }
    var out = panel('Shop', num(state.player.gold) + ' Gold', '<div class="grid">' + items + '</div>');

    out += panel('Add a reward', 'price your own',
      '<div class="row">' +
        '<label class="field"><span>Name</span><input id="sh-name" placeholder="Game night"></label>' +
        '<label class="field narrow"><span>Cost</span><input id="sh-cost" type="number" min="1" value="500"></label>' +
        '<label class="field"><span>Note</span><input id="sh-note" placeholder="optional"></label>' +
        '<div class="actions"><button class="btn btn-primary" data-action="shop-add">Add</button></div></div>');

    var hist = '';
    for (var p = state.shop.purchases.length - 1; p >= 0 && p > state.shop.purchases.length - 21; p--) {
      var pu = state.shop.purchases[p];
      hist += '<div class="small"><span class="muted">' + esc(pu.date) + '</span> ' + esc(pu.name) +
              ' <span class="gold">-' + num(pu.cost) + 'g</span></div>';
    }
    out += panel('Cash-outs', state.shop.purchases.length + ' total', hist || '<div class="empty">Nothing bought yet.</div>');
    return out;
  }

  // Records ------------------------------------------------------------------

  function records(state) {
    var i, ach = '', defs = Awards.visibleDefs(state);
    for (i = 0; i < defs.length; i++) {
      var a = defs[i], got = state.unlocked.indexOf(a.id) !== -1;
      ach += '<div class="card" style="' + (got ? '' : 'opacity:.45') + '">' +
        '<div class="cat-name">' + (got ? '' : '<span class="muted">? </span>') + esc(a.name) + '</div>' +
        '<div class="small muted">' + esc(a.desc) + '</div>' +
        (got && a.isTitle ? '<div style="margin-top:10px"><button class="btn btn-sm" data-action="equip" data-id="' + esc(a.id) + '">' +
          (state.player.equippedTitle === a.id ? 'Equipped' : 'Equip title') + '</button></div>' : '') + '</div>';
    }
    var out = panel('Achievements', state.unlocked.length + ' / ' + defs.length, '<div class="grid">' + ach + '</div>');

    // Category and activity management ---------------------------------------
    var cats = '';
    for (i = 0; i < state.categories.length; i++) {
      var c = state.categories[i], acts = '';
      for (var a2 = 0; a2 < c.activities.length; a2++) {
        var ac = c.activities[a2];
        acts += '<div class="ms"><span style="flex:1">' + esc(ac.name) +
          ' <span class="muted small">' + ac.rate + ' EXP / ' + esc(ac.unit) +
          (ac.mode === 'time' ? '' : ' &middot; count') + '</span></span>' +
          '<button class="btn btn-sm btn-icon btn-danger" data-action="act-remove" data-cat="' + esc(c.id) + '" data-id="' + esc(ac.id) + '">&times;</button></div>';
      }
      cats += '<div class="card" style="margin-bottom:10px">' +
        '<div class="cat-top"><span class="cat-name">' + esc(c.name) + ' <span class="cat-lv">LV ' + c.level + '</span></span>' +
        '<span class="cat-exp">' + (c.subs || []).length + ' section' + ((c.subs || []).length === 1 ? '' : 's') +
        '<button class="btn btn-sm btn-danger" data-action="cat-remove" data-id="' + esc(c.id) + '">Remove</button></span></div>' +
        acts +
        '<div class="row" style="margin-top:10px">' +
          '<label class="field"><span>New activity</span><input id="ac-name-' + esc(c.id) + '" placeholder="Meditation"></label>' +
          '<label class="field narrow"><span>EXP rate</span><input id="ac-rate-' + esc(c.id) + '" type="number" step="0.1" min="0.1" value="1"></label>' +
          '<label class="field narrow"><span>Unit</span><input id="ac-unit-' + esc(c.id) + '" placeholder="min"></label>' +
          '<label class="field narrow"><span>Type</span><select id="ac-mode-' + esc(c.id) + '">' +
            '<option value="time">Per minute</option><option value="count">Per unit</option></select></label>' +
          '<div class="actions"><button class="btn btn-sm" data-action="act-add" data-cat="' + esc(c.id) + '">Add</button></div>' +
        '</div></div>';
    }

    out += panel('Categories', state.categories.length + ' active',
      '<p class="hint">Categories are the top-level attributes. Removing one deletes its level, EXP, and ' +
      'sections &mdash; your log history is kept. Perks and achievements tied to a removed category disappear ' +
      'rather than sitting locked forever. Hunter Rank is the sum of category levels, so fewer categories ' +
      'means a slower climb.</p>' +
      '<div class="row">' +
        '<label class="field"><span>New category</span><input id="ct-name" placeholder="Craft"></label>' +
        '<div class="actions"><button class="btn btn-primary" data-action="cat-add">Add category</button></div>' +
      '</div>' + cats);

    return out + recordsTail(state);
  }

  // Trends -------------------------------------------------------------------

  function catColourIndex(state, categoryId) {
    for (var i = 0; i < state.categories.length; i++) if (state.categories[i].id === categoryId) return i % 5;
    return 4;
  }

  function trends(state, ctx) {
    var today = Cal.todayKey();
    var weeks = ctx.trendWeeks || 10;
    var sum = Trends.summary(state, today);
    var i;

    if (!state.log.length) {
      return panel('Trends', 'nothing to read yet',
        '<div class="empty">Log something and this fills in. It reads your history back &mdash; there is nothing ' +
        'to set up.</div>');
    }

    function tile(k, v, note) {
      return '<div class="dev-stat"><div class="k">' + k + '</div><div class="v">' + v +
        (note ? ' <span class="muted">' + note + '</span>' : '') + '</div></div>';
    }

    var deltaText = sum.changePct === null
      ? '<span class="muted">no baseline</span>'
      : (sum.delta >= 0 ? '<span class="good">+' + num(sum.delta) + '</span>'
                        : '<span class="danger">' + num(sum.delta) + '</span>') +
        ' <span class="muted">' + (sum.changePct >= 0 ? '+' : '') + sum.changePct + '%</span>';

    var out = panel('Trends', 'read back from ' + num(state.log.length) + ' log entries',
      '<div class="dev-stats">' +
        tile('Last 7 days', num(sum.last7) + ' EXP', num(sum.perDay) + '/day') +
        tile('Vs week before', deltaText, 'was ' + num(sum.prev7)) +
        tile('Best day', sum.best ? num(sum.best.exp) + ' EXP' : '&mdash;', sum.best ? sum.best.date : '') +
        tile('Active days', num(sum.activeDays), num(sum.perActiveDay) + '/day') +
      '</div>');

    // Weekly bars, stacked by attribute.
    var wk = Trends.weekly(state, weeks, today);
    var peak = 0;
    for (i = 0; i < wk.length; i++) if (wk[i].total > peak) peak = wk[i].total;

    var rows = '';
    for (i = 0; i < wk.length; i++) {
      var w = wk[i];
      var segs = '';
      for (var c = 0; c < state.categories.length; c++) {
        var cid = state.categories[c].id;
        var got = w.byCat[cid] || 0;
        if (!got) continue;
        segs += '<i class="s' + catColourIndex(state, cid) + '" style="width:' +
          (peak ? (got / peak) * 100 : 0).toFixed(2) + '%" title="' +
          esc(state.categories[c].name) + ' ' + num(got) + ' EXP"></i>';
      }
      rows += '<div class="wk-row">' +
        '<span class="wk-label">' + esc(w.start.slice(5)) + '</span>' +
        '<span class="wk-bar">' + segs + '</span>' +
        '<span class="wk-total">' + (w.total ? num(w.total) : '&mdash;') + '</span></div>';
    }

    var legend = '';
    for (i = 0; i < state.categories.length; i++) {
      legend += '<span class="bk s' + (i % 5) + '">' + esc(state.categories[i].name) + '</span>';
    }

    out += panel('By week', 'newest first &middot; widest bar is ' + num(peak) + ' EXP',
      '<div class="row" style="margin-bottom:12px">' +
        '<label class="field narrow"><span>Weeks</span><select id="tr-weeks" data-action="tr-weeks">' +
          [4, 8, 10, 16, 26, 52].map(function (n) {
            return '<option value="' + n + '"' + (n === weeks ? ' selected' : '') + '>' + n + '</option>';
          }).join('') +
        '</select></label>' +
      '</div>' +
      rows + '<div class="balance-key" style="margin-left:0">' + legend + '</div>');

    // Per-attribute standing and silence.
    var idle = Trends.idle(state, today);
    var byCatTotal = {};
    for (i = 0; i < state.log.length; i++) {
      byCatTotal[state.log[i].categoryId] = (byCatTotal[state.log[i].categoryId] || 0) + state.log[i].exp;
    }
    var attrRows = '';
    for (i = 0; i < idle.length; i++) {
      var it = idle[i];
      var got2 = byCatTotal[it.id] || 0;
      var share = sum.totalExp ? Math.round((got2 / sum.totalExp) * 100) : 0;
      var silence = it.days === null
        ? '<span class="muted">never logged</span>'
        : it.days === 0 ? '<span class="good">today</span>'
        : it.days >= 7 ? '<span class="danger">' + it.days + ' days ago</span>'
        : '<span class="muted">' + it.days + ' day' + (it.days === 1 ? '' : 's') + ' ago</span>';
      attrRows += '<div class="wk-row">' +
        '<span class="wk-label" style="width:96px">' + esc(it.name) + (it.frozen ? ' <span class="chip frost">F</span>' : '') + '</span>' +
        '<span class="wk-bar"><i class="s' + (i % 5) + '" style="width:' + share + '%"></i></span>' +
        '<span class="wk-total" style="width:auto">' + share + '% &middot; ' + silence + '</span></div>';
    }
    out += panel('By attribute', 'share of all EXP logged, and when you last touched it', attrRows);

    return out;
  }

  // Dev ----------------------------------------------------------------------

  function dev(state) {
    var i;
    var today = Cal.todayKey();
    var paused = state.dev && state.dev.paused;
    var pq = state.daily && state.daily.penaltyQuest;
    var lp = state.lastPenalty;
    var owed = 0;
    if (lp) for (i = 0; i < lp.losses.length; i++) owed += lp.losses[i].amount;
    var punished = !!pq || !!lp;

    var total = Engine.totalLevels(state);
    var open = Lore.unlocked(total).length;
    var nextRec = Lore.nextSealed(total);
    var cleared = 0;
    for (i = 0; i < state.daily.quests.length; i++) if (state.daily.quests[i].done) cleared++;
    var saveBytes = 0;
    try { saveBytes = JSON.stringify(state).length; } catch (e) { saveBytes = -1; }

    function stat(k, v) {
      return '<div class="dev-stat"><div class="k">' + k + '</div><div class="v">' + v + '</div></div>';
    }

    var out = panel('Dev', 'calibration tools &mdash; everything here is undoable',
      '<p class="hint"><span class="danger">These are cheats.</span> They exist so the numbers can be tuned ' +
      'without waiting days for a rollover. Granting EXP raises your total level, which unseals lore records &mdash; ' +
      'so anything you hand yourself here spends part of the story.</p>' +
      '<div class="dev-stats">' +
        stat('Rank', Engine.rankFor(total)) +
        stat('Total level', total) +
        stat('Lifetime EXP', num(state.stats.totalExp)) +
        stat('Streak', state.player.streak + 'd  <span class="muted">best ' + (state.player.bestStreak || 0) + '</span>') +
        stat('EXP bonus', '+' + Math.round((Engine.streakBonus(state.player.streak, Perks.streakCap(state)) - 1) * 100) + '%') +
        stat('Gold', num(state.player.gold)) +
        stat('Perks', Perks.activePerks(state).length + ' / ' + Perks.visibleDefs(state).length) +
        stat('Records', open + ' / ' + Lore.ENTRIES.length + (nextRec ? '  <span class="muted">next at ' + nextRec.at + '</span>' : '')) +
        stat('Today', cleared + ' / ' + state.daily.quests.length + ' cleared' +
             '  <span class="muted">' + Cal.dayType(state, today) + '</span>') +
        stat('Undo depth', History.depth() + ' / ' + History.LIMIT) +
        stat('Save', (saveBytes < 0 ? '?' : Math.round(saveBytes / 1024) + ' KB') +
             '  <span class="muted">schema v' + state.version + '</span>') +
        stat('Log', num(state.log.length) + ' entries') +
        stat('Build', (window.App && App.BUILD) ? esc(App.BUILD) : 'unknown') +
      '</div>' +
      '<p class="small muted" style="margin-top:12px">If Build is not what you expect, something is serving you a ' +
      'cached copy. Hard-refresh with Ctrl+Shift+R, or use Records &rarr; Save data &rarr; Force refresh.</p>');

    out += panel('Pause the System', paused ? 'paused' : 'running',
      '<p class="hint">While paused: no penalties, no streak changes, no gates. Quests still roll and still pay ' +
      'out &mdash; you simply cannot lose anything.</p>' +
      '<button class="btn ' + (paused ? 'btn-primary' : 'btn-danger') + '" data-action="toggle-pause">' +
      (paused ? 'Resume the System' : 'Pause the System') + '</button>');

    out += panel('Punishment', punished ? 'something is owed' : 'nothing owed',
      '<p class="hint">Drops the penalty quest, hands back the EXP the last penalty took, and puts your streak ' +
      'back where it was. For when a penalty landed because the app was wrong, not because you were.</p>' +
      (punished
        ? '<div class="small" style="margin-bottom:12px">' +
            (pq ? '<span class="danger">Penalty quest active</span> &mdash; ' + esc(pq.text) + '. Gold income is stopped.<br>' : '') +
            (lp ? '<span class="muted">From ' + esc(lp.date) + ': ' + num(owed) + ' EXP taken, streak was ' +
                  lp.streakBefore + '.</span>' : '') +
          '</div>'
        : '<div class="small muted" style="margin-bottom:12px">No penalty quest, no EXP to hand back.</div>') +
      '<button class="btn' + (punished ? ' btn-primary' : '') + '" data-action="clear-punishment"' +
      (punished ? '' : ' disabled') + '>Clear punishment</button>');

    out += panel('Time', 'last active ' + esc(state.player.lastActiveDate || 'never'),
      '<p class="hint">Skipping a day runs the real rollover: yesterday resolves, penalties land, today rolls ' +
      'fresh, and the week and any gate are checked. It does not change your computer\'s clock &mdash; it moves the ' +
      'save\'s idea of when it last saw you.</p>' +
      '<div class="row">' +
        '<label class="field narrow"><span>Days</span><input id="dv-days" type="number" min="1" max="30" value="1"></label>' +
        '<div class="actions">' +
          '<button class="btn btn-danger" data-action="dev-skip">Skip that many days</button>' +
          '<button class="btn" data-action="dev-reroll">Re-roll today</button>' +
          '<button class="btn" data-action="dev-gate"' + (state.gate ? ' disabled' : '') + '>' +
            (state.gate ? 'Gate already open' : 'Open a gate') + '</button>' +
        '</div>' +
      '</div>');

    out += panel('Grant', 'straight into an attribute',
      '<div class="row">' +
        '<label class="field"><span>Attribute</span><select id="dv-cat">' + categoryOptions(state) + '</select></label>' +
        '<label class="field narrow"><span>EXP</span><input id="dv-exp" type="number" min="1" value="500"></label>' +
        '<div class="actions"><button class="btn btn-primary" data-action="dev-grant">Grant EXP</button></div>' +
      '</div>' +
      '<div class="row" style="margin-top:6px">' +
        '<label class="field narrow"><span>Streak</span><input id="dv-streak" type="number" min="0" max="400" value="' +
          state.player.streak + '"></label>' +
        '<label class="field narrow"><span>Gold</span><input id="dv-gold" type="number" min="0" value="' +
          state.player.gold + '"></label>' +
        '<div class="actions"><button class="btn" data-action="dev-set">Set those</button></div>' +
      '</div>');

    return out;
  }

  // Daily and weekly quest templates. Lives on the Create screen.
  function templatePanel(state) {
    var i;
    var disabled = state.disabledTemplates || [];
    // Only list templates whose category still exists, so removing a category
    // never leaves dead rows behind.
    var customs = (state.customTemplates || []).filter(function (t) { return !!Quests.categoryById(state, t.categoryId); });
    var builtins = Quests.TEMPLATES.filter(function (t) { return !!Quests.categoryById(state, t.categoryId); });
    var rows = '';
    function tplRow(tpl, isCustom) {
      var off = disabled.indexOf(tpl.id) !== -1;
      var pools = isCustom ? (tpl.pools || ['daily', 'weekly']) : ['daily', 'weekly'];
      var sub = tpl.subId ? subName(state, tpl.categoryId, tpl.subId) : '';
      return '<div class="card" style="margin-bottom:9px;' + (off ? 'opacity:.4' : '') + '">' +
        '<div class="cat-top"><span class="cat-name">' + esc(String(tpl.text).replace('{t}', tpl.baseTarget)) + '</span>' +
        '<span class="cat-exp">' + esc(catName(state, tpl.categoryId)) + (sub ? ' / ' + esc(sub) : '') +
        ' &middot; ' + num(tpl.baseExp) + ' EXP</span></div>' +
        (tpl.how ? '<div class="small muted">' + esc(tpl.how) + '</div>' : '') +
        '<div class="small muted" style="margin-top:5px">' + pools.join(' + ') + (isCustom ? ' &middot; yours' : ' &middot; built-in') + '</div>' +
        '<div style="margin-top:10px">' +
        '<button class="btn btn-sm" data-action="tpl-toggle" data-id="' + esc(tpl.id) + '">' + (off ? 'Enable' : 'Disable') + '</button> ' +
        (isCustom ? '<button class="btn btn-sm btn-danger" data-action="tpl-remove" data-id="' + esc(tpl.id) + '">Delete</button>' : '') +
        '</div></div>';
    }
    for (i = 0; i < customs.length; i++) rows += tplRow(customs[i], true);
    for (i = 0; i < builtins.length; i++) rows += tplRow(builtins[i], false);

    return panel('Daily and weekly quests', customs.length + ' custom &middot; ' + builtins.length + ' built-in',
      '<p class="hint">Daily and weekly quests are rolled from these templates. Write your own, or switch off any ' +
      'you never want to see. Point one at a section to make it a section quest. Weekly versions use 5&times; the ' +
      'target and 4&times; the reward unless you set them yourself.</p>' +
      '<div class="row">' +
        '<label class="field"><span>Quest text &mdash; use {t} where the number goes</span><input id="tp-text" placeholder="Solve {t} calculus problems"></label>' +
        '<label class="field"><span>Category</span><select id="tp-cat" data-action="tp-cat">' + categoryOptions(state) + '</select></label>' +
        '<label class="field"><span>Section</span><select id="tp-sub">' + subOptions(state, state.categories[0].id) + '</select></label>' +
      '</div>' +
      '<label class="field"><span>What counts?</span><input id="tp-how" placeholder="Worked start to finish. A wrong answer still counts."></label>' +
      '<div class="row">' +
        '<label class="field narrow"><span>Target</span><input id="tp-target" type="number" min="1" value="20"></label>' +
        '<label class="field narrow"><span>Unit</span><input id="tp-unit" placeholder="problems"></label>' +
        '<label class="field narrow"><span>EXP</span><input id="tp-exp" type="number" min="1" value="50"></label>' +
        '<label class="field narrow"><span>Type</span><select id="tp-mode"><option value="count">Count</option><option value="time">Time (minutes)</option></select></label>' +
        '<label class="field narrow"><span>Appears in</span><select id="tp-pools">' +
          '<option value="daily,weekly">Daily + weekly</option><option value="daily">Daily only</option><option value="weekly">Weekly only</option></select></label>' +
        '<div class="actions"><button class="btn btn-primary" data-action="tpl-add">Add template</button></div>' +
      '</div><div style="margin-top:16px">' + rows + '</div>');
  }

  function recordsTail(state) {
    var out = panel('Player', '',
      '<div class="row"><label class="field"><span>Name</span><input id="pl-name" value="' + esc(state.player.name) + '"></label>' +
      '<div class="actions"><button class="btn" data-action="save-name">Save</button></div></div>' +
      '<label class="field"><span>Options</span><div class="small">' +
      '<label><input type="checkbox" data-action="toggle-sound"' + (state.settings.sound ? ' checked' : '') + '> Sound</label> &nbsp; ' +
      '<label><input type="checkbox" data-action="toggle-voice"' + (state.settings.systemVoice ? ' checked' : '') + '> System voice</label>' +
      '</div></label>');

    var backups = Store.listBackups(), bHtml = '', i;
    for (i = 0; i < backups.length; i++) {
      var bk = backups[i];
      bHtml += '<div class="rec-sealed-row"><span class="rec-no">SLOT ' + bk.slot + '</span>' +
        '<span class="rec-redact" style="color:var(--text-2);letter-spacing:1px">' +
        esc(bk.savedAt || 'unknown date') + ' &middot; ' + Math.round(bk.bytes / 1024) + ' KB</span>' +
        '<button class="btn btn-sm" data-action="restore-backup" data-key="' + esc(bk.key) + '">Restore</button></div>';
    }
    out += panel('Backups', backups.length + ' of 3 slots filled',
      '<p class="hint">The save is rotated into a slot once a day, before the daily rollover runs, so a bad ' +
      'day of penalties is always one restore away. Restoring replaces everything since &mdash; and is itself ' +
      'undoable.</p>' +
      (bHtml || '<div class="empty">No backups yet. The first is taken on your next new day.</div>'));

    out += panel('Save data', Store.available ? 'autosaving every second' : 'in memory only',
      '<p class="hint">Moving a character between devices: <strong>Copy</strong> here, <strong>Paste</strong> ' +
      'there. An import that would set you back is refused until you confirm, so a stale phone save cannot ' +
      'quietly overwrite weeks of progress. This save has ' + num(state.stats.totalExp) + ' lifetime EXP across ' +
      num(state.log.length) + ' entries &mdash; that is what the check compares.</p>' +
      '<div class="row"><div class="actions">' +
        '<button class="btn btn-primary" data-action="copy-save">Copy save</button> ' +
        '<button class="btn btn-primary" data-action="paste-save">Paste save</button> ' +
        '<button class="btn" data-action="export">Show save</button> ' +
        '<button class="btn" data-action="import">Import from box</button> ' +
        '<button class="btn btn-danger" data-action="wipe">Erase everything</button></div></div>' +
      '<textarea id="io-box" rows="4" placeholder="Paste a save here, then press Import." style="margin-top:12px"></textarea>' +
      '<div class="small muted">Browser storage can be cleared by accident. Export now and then.</div>' +
      '<div style="margin-top:16px;border-top:1px solid var(--line-soft);padding-top:14px">' +
      '<p class="hint">If the app looks out of date after an update &mdash; a screen you expect is missing &mdash; this ' +
      'throws away the offline copy and reloads from source. Your save is not touched.</p>' +
      '<button class="btn" data-action="force-refresh">Force refresh</button></div>');

    return out;
  }

  return {
    bind: bind, status: status, quests: quests, calendar: calendar, archive: archive,
    journey: journey, log: log, shop: shop, records: records, create: create, dev: dev,
    trends: trends,
    categoryOptions: categoryOptions, subOptions: subOptions, activityOptions: activityOptions
  };
})();

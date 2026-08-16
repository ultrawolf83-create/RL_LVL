// App chrome: the header, the rail, toasts, the level-up overlay, and the
// render dispatch. Screen bodies live in screens.js.
var UI = (function () {
  'use strict';

  var SCREENS = [
    { id: 'status',   label: 'Status'      },
    { id: 'quests',   label: 'Quests'      },
    { id: 'calendar', label: 'Calendar'    },
    { id: 'trends',   label: 'Trends'      },
    { id: 'journey',  label: 'Main Quests' },
    { id: 'create',   label: 'Create'      },
    { id: 'archive',  label: 'Archive'     },
    { id: 'log',      label: 'Log'         },
    { id: 'shop',     label: 'Shop'        },
    { id: 'records',  label: 'Records'     },
    { id: 'dev',      label: 'Dev'         }
  ];

  // The single injection boundary. Everything the player types passes here.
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

  Screens.bind({ escape: escape, num: num, panel: panel, catName: catName });

  // Header -------------------------------------------------------------------

  function renderTopbar(state) {
    var rank = Engine.rankFor(Engine.totalLevels(state));
    var el = document.getElementById('topbar');
    if (!el) return;
    var canUndo = History.canUndo();
    el.innerHTML = '<div class="topbar-in">' +
      '<div class="brand">RL_LVL<small>real life leveling</small></div>' +
      '<button class="btn btn-sm undo-btn" data-action="undo"' + (canUndo ? '' : ' disabled') +
        ' title="' + (canUndo ? 'Undo ' + escape(History.peekLabel()) + '  (Ctrl+Z)' : 'Nothing to undo') + '">' +
        '&#8630; Undo' + (canUndo ? ' <span class="undo-n">' + History.depth() + '</span>' : '') + '</button>' +
      '<div class="topstats">' +
        '<div class="topstat"><div class="k">Rank</div><div class="v">' + rank + '</div></div>' +
        '<div class="topstat"><div class="k">Total lv</div><div class="v">' + Engine.totalLevels(state) + '</div></div>' +
        '<div class="topstat"><div class="k">Streak</div><div class="v' + (state.player.streak ? ' good' : '') + '">' + state.player.streak + 'd</div></div>' +
        '<div class="topstat"><div class="k">Gold</div><div class="v gold">' + num(state.player.gold) + '</div></div>' +
      '</div></div>';
  }

  function renderRail(state, current) {
    var pending = 0, quests = (state.daily && state.daily.quests) || [], i;
    for (i = 0; i < quests.length; i++) if (!quests[i].done) pending++;
    if (state.daily && state.daily.penaltyQuest && !state.daily.penaltyQuest.done) pending++;

    var html = '';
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
      // A paused System is easy to forget about, so the rail says so.
      if (sc.id === 'dev' && state.dev && state.dev.paused) {
        badge = '<span class="rail-badge">II</span>';
      }
      if (sc.id === 'archive') {
        var open = Lore.unlocked(Engine.totalLevels(state));
        var seen = (state.lore && state.lore.read) || [];
        var unread = 0;
        for (var L = 0; L < open.length; L++) if (seen.indexOf(open[L].id) === -1) unread++;
        if (unread) badge = '<span class="rail-badge">' + unread + '</span>';
      }
      html += '<button class="rail-item' + (sc.id === current ? ' active' : '') + '" data-nav="' + sc.id + '">' +
              '<span>' + sc.label + '</span>' + badge + '</button>';
    }
    document.getElementById('rail').innerHTML = html;
  }

  // Dispatch -----------------------------------------------------------------

  // A renderer that throws would otherwise leave the previous screen sitting
  // there, so the app looks like it ignored the click. Fail loudly instead.
  function render(state, screen, ctx) {
    try {
      renderScreen(state, screen, ctx || {});
    } catch (err) {
      document.getElementById('screen').innerHTML =
        '<div class="banner">This screen failed to draw: ' + escape(err && err.message) +
        '. Your save is untouched &mdash; the details are in the browser console.</div>';
      if (window.console && console.error) console.error('RL_LVL render failed on "' + screen + '"', err);
    }
  }

  function renderScreen(state, screen, ctx) {
    var html;
    if (screen === 'quests') html = Screens.quests(state);
    else if (screen === 'calendar') html = Screens.calendar(state, ctx);
    else if (screen === 'archive') html = Screens.archive(state);
    else if (screen === 'create') html = Screens.create(state);
    else if (screen === 'dev') html = Screens.dev(state);
    else if (screen === 'trends') html = Screens.trends(state, ctx);
    else if (screen === 'journey') html = Screens.journey(state);
    else if (screen === 'log') html = Screens.log(state, ctx);
    else if (screen === 'shop') html = Screens.shop(state);
    else if (screen === 'records') html = Screens.records(state);
    else html = Screens.status(state, ctx);

    if (state.dev && state.dev.paused) {
      html = '<div class="banner paused"><span>System paused &mdash; no penalties, no streak changes, no gates.</span>' +
             '<button class="btn btn-sm" data-action="unpause">Resume</button></div>' + html;
    }
    if (ctx.warning) html = '<div class="banner">' + escape(ctx.warning) + '</div>' + html;

    document.getElementById('screen').innerHTML = html;
    renderRail(state, screen);
    renderTopbar(state);
  }

  function toast(message, kind) {
    var wrap = document.getElementById('toasts');
    var el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    el.textContent = message;
    wrap.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 5200);
  }

  function showOverlay(html, opts, onDone) {
    var ov = document.getElementById('overlay');
    ov.innerHTML = html;
    ov.hidden = false;
    ov.className = opts.cls || '';
    var closed = false;
    function close() {
      if (closed) return;
      closed = true;
      ov.hidden = true;
      ov.className = '';
      ov.onclick = null;
      if (onDone) onDone();
    }
    ov.onclick = close;
    if (opts.autoClose) setTimeout(close, opts.autoClose);
    return close;
  }

  function levelUpOverlay(label, level, onDone) {
    showOverlay('<div class="levelup"><div class="lu-rule"></div>' +
      '<div class="lu-title">LEVEL UP</div>' +
      '<div class="lu-sub">' + escape(label) + ' reached LV ' + level + '</div>' +
      '<div class="lu-hint">click to continue</div></div>',
      { autoClose: 2500 }, onDone);
  }

  function tierUpOverlay(label, tier, onDone) {
    showOverlay('<div class="levelup"><div class="lu-rule"></div>' +
      '<div class="lu-title tier">' + escape(tier.label) + '</div>' +
      '<div class="lu-sub">' + escape(label) + ' reached ' + escape(tier.name) + '</div>' +
      '<div class="lu-hint">click to continue</div></div>',
      { autoClose: 3000 }, onDone);
  }

  // The lore reveal does not auto-close. It is the payoff for a level-up and
  // is worth actually reading.
  function loreOverlay(entry, onDone) {
    showOverlay('<div class="lore-reveal">' +
      '<div class="lr-rule"></div>' +
      '<div class="lr-kicker">record recovered</div>' +
      '<div class="lr-no">RECORD ' + Lore.pad(entry.id) + ' &middot; ' + escape(entry.kind) + '</div>' +
      '<div class="lr-title">' + escape(entry.title) + '</div>' +
      '<pre class="lr-body">' + escape(entry.body) + '</pre>' +
      '<div class="lu-hint">click anywhere to close</div></div>',
      { cls: 'wide' }, onDone);
  }

  return {
    SCREENS: SCREENS, escape: escape, num: num, panel: panel, catName: catName,
    render: render, renderRail: renderRail, toast: toast,
    levelUpOverlay: levelUpOverlay, tierUpOverlay: tierUpOverlay, loreOverlay: loreOverlay
  };
})();

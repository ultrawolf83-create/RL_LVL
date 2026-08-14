// App chrome: the header, the rail, toasts, the level-up overlay, and the
// render dispatch. Screen bodies live in screens.js.
var UI = (function () {
  'use strict';

  var SCREENS = [
    { id: 'status',   label: 'Status'      },
    { id: 'quests',   label: 'Quests'      },
    { id: 'calendar', label: 'Calendar'    },
    { id: 'journey',  label: 'Main Quests' },
    { id: 'log',      label: 'Log'         },
    { id: 'shop',     label: 'Shop'        },
    { id: 'records',  label: 'Records'     }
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
    el.innerHTML = '<div class="topbar-in">' +
      '<div class="brand">RL_LVL<small>real life leveling</small></div>' +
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
      html += '<button class="rail-item' + (sc.id === current ? ' active' : '') + '" data-nav="' + sc.id + '">' +
              '<span>' + sc.label + '</span>' + badge + '</button>';
    }
    document.getElementById('rail').innerHTML = html;
  }

  // Dispatch -----------------------------------------------------------------

  function render(state, screen, ctx) {
    ctx = ctx || {};
    var html;
    if (screen === 'quests') html = Screens.quests(state);
    else if (screen === 'calendar') html = Screens.calendar(state, ctx);
    else if (screen === 'journey') html = Screens.journey(state);
    else if (screen === 'log') html = Screens.log(state, ctx);
    else if (screen === 'shop') html = Screens.shop(state);
    else if (screen === 'records') html = Screens.records(state);
    else html = Screens.status(state);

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

  function levelUpOverlay(label, level, onDone) {
    var ov = document.getElementById('overlay');
    ov.innerHTML = '<div class="levelup"><div class="lu-rule"></div>' +
      '<div class="lu-title">LEVEL UP</div>' +
      '<div class="lu-sub">' + escape(label) + ' reached LV ' + level + '</div>' +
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
    SCREENS: SCREENS, escape: escape, num: num, panel: panel, catName: catName,
    render: render, renderRail: renderRail, toast: toast, levelUpOverlay: levelUpOverlay
  };
})();

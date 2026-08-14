// Shared fixtures -----------------------------------------------------------

function mkState(levels) {
  return { categories: [
    { id: 'physical', name: 'Physical', level: levels[0], exp: 0 },
    { id: 'academic', name: 'Academic', level: levels[1], exp: 0 },
    { id: 'mind',     name: 'Mind',     level: levels[2], exp: 0 },
    { id: 'personal', name: 'Personal', level: levels[3], exp: 0 }
  ]};
}

function availState() {
  var s = mkState([1, 1, 1, 1]);
  s.player = { restDays: { periodKey: '2026-08', remaining: 3 },
               rerolls: { periodKey: '2026-W33', free: 1, purchased: 0 },
               streakSaves: { periodKey: '2026-08', remaining: 0 },
               streak: 0, bestStreak: 0, gold: 0 };
  s.calendar = { unableRanges: [], restDaysUsed: [] };
  s.stats = { daysPerfect: 0, bossesCleared: 0, gatesCleared: 0, sessionsLogged: 0, longestFocusMin: 0, totalExp: 0 };
  return s;
}

function penaltyState(level) {
  var s = availState();
  for (var i = 0; i < s.categories.length; i++) { s.categories[i].level = level || 5; s.categories[i].exp = 200; }
  s.player.streak = 6;
  s.daily = { date: '2026-08-13', quests: [], penaltyQuest: null };
  return s;
}

function q(cat, exp, done) {
  return { id: 'x' + cat + exp, categoryId: cat, text: 'do a thing', target: 10, progress: done ? 10 : 0,
           mode: 'count', unit: 'reps', exp: exp, done: !!done, templateId: 'p-pushups' };
}

function seq(values) { var i = 0; return function () { return values[i++ % values.length]; }; }

// Engine --------------------------------------------------------------------

t.group('engine: curve and levels');
t.eq(Engine.expToNext(1), 100, 'expToNext lv1');
t.eq(Engine.expToNext(10), 277, 'expToNext lv10');
t.eq(Engine.expToNext(25), 1518, 'expToNext lv25');
t.eq(Engine.expToNext(50), 25804, 'expToNext lv50');

var c = { level: 1, exp: 0 };
var r = Engine.awardExp(c, 50);
t.eq([c.level, c.exp], [1, 50], 'award below threshold');
t.eq(r.levelsGained, [], 'no level gained');

c = { level: 1, exp: 0 };
r = Engine.awardExp(c, 100);
t.eq([c.level, c.exp], [2, 0], 'exact boundary levels up');
t.eq(r.levelsGained, [2], 'boundary reports one level');

c = { level: 1, exp: 0 };
r = Engine.awardExp(c, 1000);
t.eq(r.levelsGained.length >= 5, true, 'large award cascades multiple levels');
t.eq(c.exp < Engine.expToNext(c.level), true, 'leftover exp below next threshold');

c = { level: 5, exp: 30 };
t.eq(Engine.deductExp(c, 20), 20, 'deduct returns amount removed');
t.eq([c.level, c.exp], [5, 10], 'deduct subtracts exp');

c = { level: 5, exp: 30 };
t.eq(Engine.deductExp(c, 500), 30, 'deduct clamps to available exp');
t.eq([c.level, c.exp], [5, 0], 'deduct never de-levels');

c = { level: 1, exp: 0 };
Engine.deductExp(c, 999);
t.eq([c.level, c.exp], [1, 0], 'deduct at floor is a no-op');

t.group('engine: multipliers and rank');
t.eq(Engine.streakBonus(0), 1, 'streak 0 is neutral');
t.eq(Engine.streakBonus(4), 1.2, 'streak 4 is +20%');
t.eq(Engine.streakBonus(30), 1.5, 'streak bonus caps at +50%');
t.eq(Engine.streakBonus(30, 0.65), 1.65, 'discipline raises the cap');

t.eq(Engine.computeExp({ baseRate: 1.0, amount: 60, intensity: 'normal' }), 60, 'plain 60 min at rate 1');
t.eq(Engine.computeExp({ baseRate: 1.0, amount: 60, intensity: 'hard' }), 84, 'hard intensity 1.4x');
t.eq(Engine.computeExp({ baseRate: 1.0, amount: 60, intensity: 'light' }), 45, 'light intensity 0.75x');
t.eq(Engine.computeExp({ baseRate: 1.0, amount: 60, intensity: 'hard', hardMultiplier: 1.55 }), 93, 'overdrive raises hard');
t.eq(Engine.computeExp({ baseRate: 1.0, amount: 100, intensity: 'normal', perkBonus: 0.10 }), 110, 'perk bonus additive');
t.eq(Engine.computeExp({ baseRate: 1.0, amount: 100, intensity: 'normal', streak: 4 }), 120, 'streak multiplies');
t.eq(Engine.computeExp({ baseRate: 1.0, amount: 100, intensity: 'normal', perkBonus: 0.10, streak: 4 }), 132, 'perk then streak, multiplicative between groups');

var st = mkState([3, 4, 2, 1]);
t.eq(Engine.totalLevels(st), 10, 'total levels sums categories');
t.eq(Engine.rankFor(4), 'E', 'fresh save is rank E');
t.eq(Engine.rankFor(10), 'D', 'rank D at 10');
t.eq(Engine.rankFor(19), 'D', 'rank D below 20');
t.eq(Engine.rankFor(20), 'C', 'rank C at 20');
t.eq(Engine.rankFor(35), 'B', 'rank B at 35');
t.eq(Engine.rankFor(55), 'A', 'rank A at 55');
t.eq(Engine.rankFor(80), 'S', 'rank S at 80');
t.eq(Engine.rankIndex('C') > Engine.rankIndex('D'), true, 'rank index orders correctly');

// Perks ---------------------------------------------------------------------

t.group('perks');
var lo = mkState([1, 1, 1, 1]);
t.eq(Perks.activePerks(lo).length, 0, 'no perks at level 1');
t.eq(Perks.has(lo, 'conditioning'), false, 'conditioning locked');
t.eq(Perks.has(mkState([10, 1, 1, 1]), 'conditioning'), true, 'conditioning unlocks exactly at lv10');
t.eq(Perks.has(mkState([9, 1, 1, 1]), 'conditioning'), false, 'conditioning locked at lv9');

t.eq(Perks.expBonusFor(lo, 'physical'), 0, 'no bonus at lv1');
t.eq(Perks.expBonusFor(mkState([10, 1, 1, 1]), 'physical'), 0.05, 'conditioning gives +5%');
t.eq(Perks.expBonusFor(mkState([10, 30, 1, 1]), 'physical'), 0.10, 'polymath stacks additively with conditioning');
t.eq(Perks.expBonusFor(mkState([1, 30, 1, 1]), 'mind'), 0.05, 'polymath applies to every category');

t.eq(Perks.penaltyMultiplier(lo), 1, 'full penalty by default');
t.eq(Perks.penaltyMultiplier(mkState([20, 1, 1, 1])), 0.75, 'iron will cuts penalty 25%');
t.eq(Perks.goldRate(lo), 0.20, 'default gold rate');
t.eq(Perks.goldRate(mkState([1, 1, 1, 20])), 0.28, 'merchant raises gold rate');
t.eq(Perks.streakCap(lo), 0.50, 'default streak cap');
t.eq(Perks.streakCap(mkState([1, 1, 20, 1])), 0.65, 'discipline raises streak cap');
t.eq(Perks.dailyQuestCount(lo), 5, 'five dailies by default');
t.eq(Perks.dailyQuestCount(mkState([1, 1, 1, 30])), 6, 'focused mind adds a slot');
t.eq(Perks.hardIntensity(lo), 1.4, 'default hard multiplier');
t.eq(Perks.hardIntensity(mkState([30, 1, 1, 1])), 1.55, 'overdrive raises hard multiplier');
t.eq(Perks.questRewardBonus(mkState([1, 20, 1, 1]), 'academic'), 0.15, 'scholars insight boosts academic quests');
t.eq(Perks.questRewardBonus(mkState([1, 20, 1, 1]), 'physical'), 0, 'scholars insight is academic only');

t.eq(Perks.weeklyRerolls(lo), 1, 'one free reroll by default');
t.eq(Perks.weeklyRerolls(mkState([5, 5, 5, 5])), 2, 'gatekeeper at rank C adds a reroll');
t.eq(Perks.monthlyRestDays(lo), 3, 'three rest days by default');
t.eq(Perks.monthlyRestDays(mkState([14, 14, 14, 14])), 4, 'sovereign at rank A adds a rest day');
t.eq(Perks.monthlyStreakSaves(lo), 0, 'no streak saves by default');
t.eq(Perks.monthlyStreakSaves(mkState([1, 1, 30, 1])), 1, 'unbreakable grants a streak save');

// Calendar ------------------------------------------------------------------

t.group('calendar: keys');
t.eq(Cal.toKey(new Date(2026, 7, 14)), '2026-08-14', 'toKey pads month and day');
t.eq(Cal.toKey(Cal.parseKey('2026-01-05')), '2026-01-05', 'parseKey round-trips');
t.eq(Cal.parseKey('2026-08-14').getDate(), 14, 'parseKey is local, not UTC-shifted');
t.eq(Cal.parseKey('2026-08-14').getMonth(), 7, 'parseKey month is local');
t.eq(Cal.monthKey('2026-08-14'), '2026-08', 'monthKey');
t.eq(Cal.addDays('2026-08-31', 1), '2026-09-01', 'addDays crosses a month');
t.eq(Cal.addDays('2026-01-01', -1), '2025-12-31', 'addDays crosses a year backwards');
t.eq(Cal.compare('2026-08-13', '2026-08-14'), -1, 'compare earlier');
t.eq(Cal.compare('2026-08-14', '2026-08-14'), 0, 'compare equal');
t.eq(Cal.compare('2026-08-15', '2026-08-14'), 1, 'compare later');
t.eq(Cal.weekKey('2026-08-14'), '2026-W33', 'iso week key');
t.eq(Cal.weekKey('2026-08-10'), Cal.weekKey('2026-08-16'), 'monday and sunday share a week');
t.eq(Cal.weekKey('2026-08-17') !== Cal.weekKey('2026-08-16'), true, 'week rolls over on monday');

t.group('calendar: reserves');
var s = mkState([1, 1, 1, 1]);
s.player = { restDays: { periodKey: '2026-07', remaining: 0 },
             rerolls:  { periodKey: '2026-W20', free: 0, purchased: 2 },
             streakSaves: { periodKey: '2026-07', remaining: 0 } };
Cal.ensureReserves(s, '2026-08-14');
t.eq(s.player.restDays.remaining, 3, 'rest days refill on a new month');
t.eq(s.player.restDays.periodKey, '2026-08', 'rest day period advances');
t.eq(s.player.rerolls.free, 1, 'free rerolls refill on a new week');
t.eq(s.player.rerolls.purchased, 2, 'purchased rerolls survive the reset');

s.player.restDays = { periodKey: '2026-08', remaining: 1 };
Cal.ensureReserves(s, '2026-08-14');
t.eq(s.player.restDays.remaining, 1, 'same month does not refill');

t.group('calendar: availability');
var a = availState();
t.eq(Cal.addUnableRange(a, '2026-08-20', '2026-08-25', 'vacation', '2026-08-14').ok, true, 'future range accepted');
t.eq(Cal.isUnable(a, '2026-08-22'), true, 'day inside range is unable');
t.eq(Cal.isUnable(a, '2026-08-20'), true, 'start is inclusive');
t.eq(Cal.isUnable(a, '2026-08-25'), true, 'end is inclusive');
t.eq(Cal.isUnable(a, '2026-08-26'), false, 'day after range is normal');

t.eq(Cal.addUnableRange(a, '2026-08-14', '2026-08-15', '', '2026-08-14').ok, false, 'today is rejected');
t.eq(Cal.addUnableRange(a, '2026-08-01', '2026-08-02', '', '2026-08-14').ok, false, 'past is rejected');
t.eq(Cal.addUnableRange(a, '2026-08-25', '2026-08-20', '', '2026-08-14').ok, false, 'inverted range rejected');

var m = availState();
Cal.addUnableRange(m, '2026-09-01', '2026-09-05', '', '2026-08-14');
Cal.addUnableRange(m, '2026-09-04', '2026-09-09', '', '2026-08-14');
t.eq(m.calendar.unableRanges.length, 1, 'overlapping ranges merge');
t.eq(m.calendar.unableRanges[0].end, '2026-09-09', 'merged range takes the later end');

var rd = availState();
t.eq(Cal.spendRestDay(rd, '2026-08-14', '2026-08-14').ok, true, 'rest day today accepted');
t.eq(rd.player.restDays.remaining, 2, 'reserve decremented');
t.eq(Cal.isRest(rd, '2026-08-14'), true, 'day marked as rest');
t.eq(Cal.dayType(rd, '2026-08-14'), 'rest', 'dayType reports rest');
t.eq(Cal.spendRestDay(rd, '2026-08-14', '2026-08-14').ok, false, 'cannot spend twice on one day');
t.eq(Cal.spendRestDay(rd, '2026-08-13', '2026-08-14').ok, true, 'yesterday accepted');
t.eq(Cal.spendRestDay(rd, '2026-08-12', '2026-08-14').ok, false, 'two days ago rejected');
t.eq(Cal.spendRestDay(rd, '2026-08-15', '2026-08-14').ok, false, 'tomorrow rejected');

var er = availState();
er.player.restDays.remaining = 0;
t.eq(Cal.spendRestDay(er, '2026-08-14', '2026-08-14').ok, false, 'empty reserve rejected');
t.eq(/1st|reserve|resets/i.test(Cal.spendRestDay(er, '2026-08-14', '2026-08-14').error), true, 'error explains the reset');

var un = availState();
Cal.addUnableRange(un, '2026-08-20', '2026-08-25', '', '2026-08-14');
t.eq(Cal.dayType(un, '2026-08-22'), 'unable', 'dayType reports unable');
t.eq(Cal.dayType(un, '2026-08-19'), 'normal', 'dayType reports normal');

// Quests --------------------------------------------------------------------

t.group('quests: scaling and rolling');
t.eq(Quests.scaleTarget(30, 1), 30, 'target unscaled at lv1');
t.eq(Quests.scaleTarget(30, 20), 64, 'target scales 6% per level');
t.eq(Quests.scaleTarget(1, 1), 1, 'target floors at 1');
t.eq(Quests.scaleExp(60, 1, 0), 60, 'exp unscaled at lv1');
t.eq(Quests.scaleExp(60, 20, 0), 106, 'exp scales 4% per level');
t.eq(Quests.scaleExp(60, 1, 0.15), 69, 'quest reward bonus applies');

var qs = availState();
var daily = Quests.rollDaily(qs, '2026-08-14', seq([0.1, 0.4, 0.7, 0.2, 0.5, 0.9]));
t.eq(daily.length, 5, 'rolls five dailies');
var cats = {};
for (var di = 0; di < daily.length; di++) cats[daily[di].categoryId] = true;
t.eq(Object.keys(cats).length >= 4, true, 'every category represented');
t.eq(daily[0].progress, 0, 'quests start at zero progress');
t.eq(daily[0].done, false, 'quests start incomplete');
t.eq(daily[0].text.indexOf('{t}'), -1, 'target substituted into text');
var ids = {};
for (var dj = 0; dj < daily.length; dj++) ids[daily[dj].templateId] = true;
t.eq(Object.keys(ids).length, daily.length, 'no repeated template in a day');

var six = availState();
six.categories[3].level = 30;
t.eq(Quests.rollDaily(six, '2026-08-14', seq([0.1, 0.4, 0.7, 0.2, 0.5, 0.9])).length, 6, 'focused mind rolls six');

var wq = Quests.rollWeekly(availState(), '2026-W33', seq([0.1, 0.4, 0.7, 0.2]));
t.eq(wq.length, 3, 'rolls three weeklies');
t.eq(wq[0].weekly, true, 'weekly quests flagged');

t.group('quests: progress');
var pq1 = { id: 'q1', target: 10, progress: 0, done: false, mode: 'count' };
t.eq(Quests.addProgress(pq1, 4).completed, false, 'partial progress');
t.eq(pq1.progress, 4, 'progress accumulates');
t.eq(Quests.addProgress(pq1, 6).completed, true, 'reaching target completes');
t.eq(pq1.done, true, 'done flag set');
Quests.addProgress(pq1, 5);
t.eq(pq1.progress, 10, 'progress clamps at target');

var list = [
  { id: 'a', categoryId: 'physical', mode: 'time', target: 30, progress: 0, done: false },
  { id: 'b', categoryId: 'physical', mode: 'count', target: 50, progress: 0, done: false },
  { id: 'c', categoryId: 'academic', mode: 'time', target: 45, progress: 0, done: false }
];
t.eq(Quests.autoAdvance(list, 'physical', 30), ['a'], 'only time-mode quests in the category advance');
t.eq(list[0].done, true, 'auto-advance can complete a quest');
t.eq(list[1].progress, 0, 'count-mode quests are untouched');
t.eq(list[2].progress, 0, 'other categories untouched');

t.group('quests: rerolls');
var rr = availState();
rr.daily = { date: '2026-08-14', quests: Quests.rollDaily(rr, '2026-08-14', seq([0.1, 0.4, 0.7, 0.2, 0.5])), penaltyQuest: null };
var firstTpl = rr.daily.quests[0].templateId;
t.eq(Quests.rerollQuest(rr, rr.daily.quests[0].id, seq([0.6])).ok, true, 'reroll accepted');
t.eq(rr.daily.quests[0].templateId !== firstTpl, true, 'quest replaced with a different template');
t.eq(rr.player.rerolls.free, 0, 'free reroll consumed');
t.eq(Quests.rerollQuest(rr, rr.daily.quests[1].id, seq([0.6])).ok, false, 'no rerolls left');
rr.player.rerolls.purchased = 1;
t.eq(Quests.rerollQuest(rr, rr.daily.quests[1].id, seq([0.6])).ok, true, 'purchased reroll used');
t.eq(rr.player.rerolls.purchased, 0, 'purchased reroll consumed');

t.group('quests: penalties');
var pa = penaltyState();
pa.daily.quests = [q('physical', 100, false), q('academic', 60, true)];
var res = Quests.resolveDay(pa, '2026-08-13');
t.eq(res.losses, [{ categoryId: 'physical', amount: 25 }], 'unfinished quest costs 25%');
t.eq(pa.categories[0].exp, 175, 'exp deducted from the right category');
t.eq(pa.player.streak, 0, 'streak breaks on failure');
t.eq(res.penaltyQuest !== null, true, 'penalty quest issued');
t.eq(res.penaltyQuest.target, 15, 'penalty target is 1.5x');
t.eq(res.penaltyQuest.exp, 100, 'penalty reward is unchanged');
t.eq(res.penaltyQuest.isPenalty, true, 'penalty quest flagged');

var hi2 = penaltyState();
hi2.daily.quests = [q('physical', 40, false), q('academic', 90, false)];
t.eq(Quests.resolveDay(hi2, '2026-08-13').penaltyQuest.categoryId, 'academic', 'highest-reward failure becomes the penalty quest');

var perfect = penaltyState();
perfect.daily.quests = [q('physical', 100, true), q('academic', 60, true)];
var pres = Quests.resolveDay(perfect, '2026-08-13');
t.eq(pres.losses.length, 0, 'no losses on a perfect day');
t.eq(perfect.player.streak, 7, 'streak increments');
t.eq(perfect.stats.daysPerfect, 1, 'perfect day counted');
t.eq(pres.penaltyQuest, null, 'no penalty quest');

var iw = penaltyState(20);
iw.daily.quests = [q('physical', 100, false)];
t.eq(Quests.resolveDay(iw, '2026-08-13').losses[0].amount, 19, 'iron will reduces the loss 25%');

var floorS = penaltyState();
floorS.categories[0].exp = 5;
floorS.daily.quests = [q('physical', 1000, false)];
Quests.resolveDay(floorS, '2026-08-13');
t.eq([floorS.categories[0].level, floorS.categories[0].exp], [5, 0], 'penalty never de-levels');

var save = penaltyState(1);
save.categories[2].level = 30;
save.player.streakSaves = { periodKey: '2026-08', remaining: 1 };
save.player.streak = 9;
save.daily.quests = [q('physical', 100, false)];
var sres = Quests.resolveDay(save, '2026-08-13');
t.eq(save.player.streak, 9, 'unbreakable preserves the streak');
t.eq(save.player.streakSaves.remaining, 0, 'streak save consumed');
t.eq(sres.streakSaved, true, 'streak save reported');

t.group('quests: availability suspends penalties');
var rest = penaltyState();
rest.calendar.restDaysUsed = ['2026-08-13'];
rest.daily.quests = [q('physical', 100, false)];
var rres = Quests.resolveDay(rest, '2026-08-13');
t.eq(rres.skipped, true, 'rest day skips resolution');
t.eq(rest.categories[0].exp, 200, 'no exp lost on a rest day');
t.eq(rest.player.streak, 6, 'streak frozen, not reset or incremented');

var unable = penaltyState();
Cal.addUnableRange(unable, '2026-08-13', '2026-08-13', '', '2026-08-01');
unable.daily.quests = [q('physical', 100, false)];
t.eq(Quests.resolveDay(unable, '2026-08-13').skipped, true, 'unable day skips resolution');
t.eq(unable.player.streak, 6, 'streak frozen on unable days');

t.group('quests: retroactive rest day reverses a penalty');
var rev = penaltyState();
rev.daily.quests = [q('physical', 100, false), q('academic', 60, false)];
Quests.resolveDay(rev, '2026-08-13');
t.eq(rev.categories[0].exp, 175, 'penalty applied before reversal');
t.eq(rev.player.streak, 0, 'streak broken before reversal');
var undo = Quests.revertPenalty(rev, '2026-08-13');
t.eq(undo.ok, true, 'penalty reverted');
t.eq(undo.refunded, 40, 'both losses refunded');
t.eq(rev.categories[0].exp, 200, 'physical exp restored');
t.eq(rev.categories[1].exp, 200, 'academic exp restored');
t.eq(rev.player.streak, 6, 'streak restored to its pre-failure value');
t.eq(rev.daily.penaltyQuest, null, 'penalty quest cleared');
t.eq(Quests.revertPenalty(rev, '2026-08-13').ok, false, 'reverting twice is a no-op');

var revWrong = penaltyState();
revWrong.daily.quests = [q('physical', 100, false)];
Quests.resolveDay(revWrong, '2026-08-13');
t.eq(Quests.revertPenalty(revWrong, '2026-08-11').ok, false, 'only the recorded date can be reverted');
t.eq(revWrong.categories[0].exp, 175, 'wrong-date revert changes nothing');

t.group('quests: weekly resolution');
var wk = penaltyState();
wk.player.streak = 4;
var wres = Quests.resolveWeek(wk, [q('physical', 200, false), q('academic', 100, true)]);
t.eq(wres.losses, [{ categoryId: 'physical', amount: 50 }], 'weekly failure costs 25%');
t.eq(wk.player.streak, 4, 'weekly failure does not touch the daily streak');
t.eq(wk.daily.penaltyQuest, null, 'weekly failure creates no penalty quest');

t.group('quests: gates');
var g = availState();
g.gate = null;
t.eq(Quests.maybeOpenGate(g, '2026-08-14', 0, function () { return 0.99; }), null, 'no gate above the chance threshold');
var opened = Quests.maybeOpenGate(g, '2026-08-14', 1000, seq([0.01, 0.2, 0.4, 0.6, 0.3, 0.5, 0.7, 0.2]));
t.eq(opened !== null, true, 'gate opens below the threshold');
t.eq(opened.tasks.length, 3, 'gate has three tasks');
t.eq(opened.expiresAt, 1000 + 86400000, 'gate expires in 24 hours');
t.eq(opened.rank, 'E', 'gate rank tracks hunter rank');
t.eq(Quests.gateExpired(opened, 1000 + 86400001), true, 'gate expires after the window');
t.eq(Quests.gateExpired(opened, 1000 + 100), false, 'gate live inside the window');

g.gate = opened;
t.eq(Quests.maybeOpenGate(g, '2026-08-14', 2000, function () { return 0.01; }), null, 'no second gate while one is active');

var gr = availState(); gr.gate = null;
gr.calendar.restDaysUsed = ['2026-08-14'];
t.eq(Quests.maybeOpenGate(gr, '2026-08-14', 0, function () { return 0.01; }), null, 'no gate on a rest day');

t.group('quests: main quests and bosses');
var mq = penaltyState();
mq.mainQuests = [];
var quest = Quests.newMainQuest({ name: 'Six-pack', categoryId: 'physical',
  milestones: [{ text: 'Cut to 15%', exp: 200 }, { text: 'Cut to 12%', exp: 300 }],
  exp: 500, gold: 200, boss: { name: 'Beach day', exp: 400, gold: 150 } });
mq.mainQuests.push(quest);
t.eq(quest.status, 'active', 'new quest is active');
t.eq(quest.milestones[0].done, false, 'milestones start undone');
t.eq(quest.boss.attempts, 0, 'boss starts at zero attempts');

var m1 = Quests.completeMilestone(mq, quest.id, quest.milestones[0].id);
t.eq(m1.exp, 200, 'milestone pays its exp');
t.eq(m1.questComplete, false, 'quest not complete yet');
var m2 = Quests.completeMilestone(mq, quest.id, quest.milestones[1].id);
t.eq(m2.bossUnlocked, true, 'last milestone unlocks the boss');
t.eq(m2.questComplete, false, 'boss quest does not auto-complete');
t.eq(quest.status, 'active', 'quest stays active until the boss resolves');

var win = Quests.resolveBoss(mq, quest.id, true);
t.eq(win.exp, 900, 'victory pays boss plus completion exp');
t.eq(win.gold, 350, 'victory pays boss plus completion gold');
t.eq(quest.status, 'completed', 'victory completes the quest');
t.eq(mq.stats.bossesCleared, 1, 'boss clear counted');

var mq2 = penaltyState(); mq2.mainQuests = [];
var q2 = Quests.newMainQuest({ name: 'Exam', categoryId: 'academic', milestones: [{ text: 'Study', exp: 100 }],
  exp: 300, gold: 100, boss: { name: 'Final', exp: 400, gold: 200 } });
mq2.mainQuests.push(q2);
Quests.completeMilestone(mq2, q2.id, q2.milestones[0].id);
var lose = Quests.resolveBoss(mq2, q2.id, false);
t.eq(lose.lost, 100, 'defeat costs 25% of boss exp');
t.eq(q2.boss.attempts, 1, 'attempt recorded');
t.eq(q2.status, 'active', 'defeat leaves the quest active');
var retry = Quests.resolveBoss(mq2, q2.id, true);
t.eq(retry.exp, 540, 'retry win pays 60% boss exp plus full completion exp');
t.eq(q2.status, 'completed', 'retry win completes the quest');

var noboss = penaltyState(); noboss.mainQuests = [];
var q3 = Quests.newMainQuest({ name: 'Read a book', categoryId: 'personal',
  milestones: [{ text: 'Finish it', exp: 50 }], exp: 200, gold: 80, boss: null });
noboss.mainQuests.push(q3);
var doneRes = Quests.completeMilestone(noboss, q3.id, q3.milestones[0].id);
t.eq(doneRes.questComplete, true, 'bossless quest completes on the last milestone');
t.eq(doneRes.exp, 250, 'bossless completion adds the payout');
t.eq(q3.status, 'completed', 'status updated');

// Awards --------------------------------------------------------------------

t.group('awards');
var aw = penaltyState();
aw.unlocked = []; aw.player.streak = 0;
t.eq(Awards.evaluate(aw).indexOf('awakened') !== -1, true, 'awakened unlocks at lv5');
t.eq(Awards.evaluate(aw).length, 0, 'already-unlocked awards do not re-fire');
t.eq(aw.unlocked.indexOf('awakened') !== -1, true, 'unlocked list persisted');

var aw2 = penaltyState(); aw2.unlocked = [];
aw2.player.streak = 7;
t.eq(Awards.evaluate(aw2).indexOf('consistent') !== -1, true, 'consistent unlocks at a 7-day streak');

var aw3 = availState(); aw3.unlocked = [];
aw3.stats.longestFocusMin = 90;
t.eq(Awards.evaluate(aw3).indexOf('deep-work') !== -1, true, 'deep diver unlocks at a 90-minute session');
t.eq(Awards.byId('monarch').isTitle, true, 'monarch is equippable');

// Store ---------------------------------------------------------------------

t.group('store');
var d = Store.defaults();
t.eq(d.version, 1, 'defaults carry the schema version');
t.eq(d.categories.length, 4, 'four starting categories');
t.eq(d.categories[0].id, 'physical', 'physical first');
t.eq(d.categories[0].level, 1, 'categories start at level 1');
t.eq(d.categories[0].activities.length, 4, 'physical has four activities');
t.eq(d.player.restDays.remaining, 3, 'three starting rest days');
t.eq(Store.validate(d).ok, true, 'defaults validate');
t.eq(Store.validate({}).ok, false, 'empty object rejected');
t.eq(Store.validate({ version: 99, categories: [{ id: 'a', level: 1, exp: 0 }], player: {} }).ok, false, 'future version rejected');
t.eq(Store.validate({ version: 1, categories: [], player: {} }).ok, false, 'empty categories rejected');
t.eq(Store.validate({ version: 1, categories: [{ id: 'a' }], player: {} }).ok, false, 'malformed category rejected');

var round = Store.importJSON(Store.exportJSON(d));
t.eq(round.ok, true, 'export/import round-trips');
t.eq(round.state.categories.length, 4, 'round-trip preserves categories');
t.eq(Store.importJSON('not json').ok, false, 'malformed json rejected');
t.eq(Store.importJSON('{"a":1}').ok, false, 'wrong shape rejected');

var stale = Store.defaults();
delete stale.stats.gatesCleared;
delete stale.settings.sound;
var hyd = Store.importJSON(JSON.stringify(stale));
t.eq(hyd.state.stats.gatesCleared, 0, 'hydrate backfills missing stats');
t.eq(hyd.state.settings.sound, true, 'hydrate backfills missing settings');

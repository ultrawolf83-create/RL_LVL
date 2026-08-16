// Shared fixtures -----------------------------------------------------------

// [physical, academic, personal, mcpvp] - the four shipped attributes.
// The fourth defaults to 0, an untouched category, so three-element fixtures
// keep their old level totals.
function mkState(levels) {
  return { categories: [
    { id: 'physical', name: 'Physical',      level: levels[0], exp: 0, frozen: false },
    { id: 'academic', name: 'Academic',      level: levels[1], exp: 0, frozen: false },
    { id: 'personal', name: 'Personal',      level: levels[2], exp: 0, frozen: false },
    { id: 'mcpvp',    name: 'Minecraft PvP', level: levels[3] || 0, exp: 0, frozen: false }
  ], customTemplates: [], disabledTemplates: [], dev: { paused: false }, dayResults: {} };
}

function withSubs(state) {
  var academic = state.categories[1];
  academic.subs = [
    { id: 'sb_math', name: 'Math', level: 0, exp: 0, frozen: false },
    { id: 'sb_sci',  name: 'Science', level: 0, exp: 0, frozen: false }
  ];
  return state;
}

function availState() {
  var s = mkState([1, 1, 1]);
  s.player = { restDays: { periodKey: '2026-08', remaining: 3 },
               rerolls: { periodKey: '2026-W33', free: 1, purchased: 0 },
               streakSaves: { periodKey: '2026-08', remaining: 0 },
               streak: 0, bestStreak: 0, gold: 0 };
  s.calendar = { unableRanges: [], restDaysUsed: [] };
  s.stats = { daysPerfect: 0, bossesCleared: 0, gatesCleared: 0, sessionsLogged: 0, longestFocusMin: 0, totalExp: 0 };
  return s;
}

// Level 7 by default, because the bar has to hold the 200 EXP these tests use.
// A category at level 5 only needs 176 to level, so level 5 with 200 banked is
// a state the engine can never produce and must not be handed to it.
function penaltyState(level) {
  var s = availState();
  var lv = level || 7;
  for (var i = 0; i < s.categories.length; i++) {
    s.categories[i].level = lv;
    s.categories[i].exp = Math.min(200, Engine.expToNext(lv) - 1);
  }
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
t.eq(Engine.expToNext(0), 100, 'expToNext lv0 - a fresh category needs 100');
t.eq(Engine.expToNext(1), 112, 'expToNext lv1');
t.eq(Engine.expToNext(10), 311, 'expToNext lv10');
t.eq(Engine.expToNext(25), 1700, 'expToNext lv25');
t.eq(Engine.expToNext(50), 28900, 'expToNext lv50');

var c = { level: 0, exp: 0 };
var r = Engine.awardExp(c, 50);
t.eq([c.level, c.exp], [0, 50], 'award below threshold');
t.eq(r.levelsGained, [], 'no level gained');

c = { level: 0, exp: 0 };
r = Engine.awardExp(c, 100);
t.eq([c.level, c.exp], [1, 0], 'exact boundary levels up from 0 to 1');
t.eq(r.levelsGained, [1], 'boundary reports one level');

c = { level: 0, exp: 0 };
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

t.group('engine: lifetime exp and section balance');
t.eq(Engine.totalExp({ level: 0, exp: 0 }), 0, 'a fresh category has banked nothing');
t.eq(Engine.totalExp({ level: 0, exp: 40 }), 40, 'partial progress counts');
t.eq(Engine.totalExp({ level: 1, exp: 0 }), 100, 'lv1 is 100 banked');
t.eq(Engine.totalExp({ level: 2, exp: 0 }), 212, 'lv2 is 100 + 112');
t.eq(Engine.totalExp({ level: 2, exp: 25 }), 237, 'plus the current bar');
// Two sections at lv10 are 3506 between them, which is lv14 on the parent -
// not lv20. The curve compounds, so levels do not add.
var twoTens = Engine.totalExp({ level: 10, exp: 0 }) * 2;
t.eq(twoTens, 3506, 'two lv10 sections bank 3506 between them');
var parentAtTwoTens = { level: 0, exp: 0 };
Engine.awardExp(parentAtTwoTens, twoTens);
t.eq(parentAtTwoTens.level, 14, 'which puts the parent at lv14, not lv20');

var balCat = { level: 2, exp: 0, subs: [
  { id: 'a', name: 'A', level: 1, exp: 0 },
  { id: 'b', name: 'B', level: 0, exp: 12 }
]};
var bal = Engine.balance(balCat);
t.eq(bal.total, 212, 'parent lifetime exp');
t.eq(bal.parts.map(function (x) { return x.exp; }), [100, 12], 'each section reports its own banked exp');
t.eq(bal.other.exp, 100, 'the remainder is work logged with no section');
t.eq(Math.round(bal.parts[0].pct + bal.parts[1].pct + bal.other.pct), 100, 'the split always totals 100%');

t.eq(Engine.balance({ level: 0, exp: 0, subs: [] }).total, 0, 'an empty category balances to zero');
t.eq(Engine.balance({ level: 0, exp: 0, subs: [] }).other.pct, 0, 'and reports no remainder');

// A penalty can dock the parent without docking the section, so sections can
// briefly out-total the parent. The bar must not overflow.
var skew = Engine.balance({ level: 0, exp: 10, subs: [{ id: 'a', name: 'A', level: 1, exp: 0 }] });
t.eq(skew.other.exp, 0, 'no negative remainder');
t.eq(skew.parts[0].pct <= 100, true, 'section share is clamped to the bar');

// Tier ladder ---------------------------------------------------------------

t.group('tiers: the ladder');
t.eq(Tiers.TIERS.map(function (x) { return x.label; }),
     ['LT5','MT5','HT5','LT4','MT4','HT4','LT3','MT3','HT3','LT2','HT2','LT1','HT1'],
     'the ladder matches the community order');
t.eq(Tiers.TIERS.length, 13, 'thirteen rungs');
t.eq(Tiers.TIERS.filter(function (x) { return /^MT[12]$/.test(x.label); }).length, 0,
     'tiers 2 and 1 have no mid rung, as in the community convention');

var mins = Tiers.TIERS.map(function (x) { return x.min; });
var ascending = true;
for (var ti = 1; ti < mins.length; ti++) if (mins[ti] <= mins[ti - 1]) ascending = false;
t.eq(ascending, true, 'thresholds strictly increase');
t.eq(mins[0], 0, 'the ladder starts at zero');

t.eq(Tiers.rankOf(Tiers.byId('lt5')), 0, 'rank at the bottom');
t.eq(Tiers.rankOf(Tiers.byId('ht1')), 12, 'rank at the top');
t.eq(Tiers.rankOf(Tiers.byId('lt3')) > Tiers.rankOf(Tiers.byId('ht4')), true, 'LT3 outranks HT4');

t.group('tiers: TR');
t.eq(Tiers.clampTr(50), 50, 'a normal TR passes through');
t.eq(Tiers.clampTr(0), 1, 'TR floors at 1');
t.eq(Tiers.clampTr(-40), 1, 'negatives floor at 1');
t.eq(Tiers.clampTr(101), 100, 'TR caps at 100');
t.eq(Tiers.clampTr(62.6), 63, 'TR rounds');
t.eq(Tiers.clampTr('77'), 77, 'a string from an input is coerced');
t.eq(Tiers.clampTr('abc'), 1, 'garbage falls back to 1');
t.eq(Tiers.clampTr(undefined), 1, 'undefined falls back to 1');

var trSec = Tiers.newSection('s', 'Crystal', 'ht4', 62);
t.eq(trSec.tr, 62, 'a new section keeps the TR it was given');
t.eq(Tiers.setTr(trSec, 900), 100, 'setTr clamps');
t.eq(trSec.tr, 100, 'and writes it back');
t.eq(Tiers.newSection('s', 'x', 'lt5').tr, 50, 'TR defaults to 50');

t.eq(Tiers.isTierScaled({ scale: 'tier' }), true, 'tier scale detected');
t.eq(Tiers.isTierScaled({ scale: 'level' }), false, 'level scale is not tiered');
t.eq(Tiers.isTierScaled({}), false, 'a category with no scale is not tiered');
t.eq(Tiers.isTierScaled(null), false, 'null is not tiered');
t.eq(Tiers.byId('ht4').label, 'HT4', 'tier lookup by id');
t.eq(Tiers.byId('nope'), null, 'unknown tier id is null');

t.group('tiers: awards scale to the starting tier');
t.eq(Tiers.rungsAhead(Tiers.byId('lt5')), 12, 'a rookie has twelve rungs ahead');
t.eq(Tiers.rungsAhead(Tiers.byId('lt2')), 3, 'an LT2 starter has three');
t.eq(Tiers.rungsAhead(Tiers.byId('ht1')), 0, 'nothing is ahead of the top');

t.eq(Tiers.perRung(Tiers.byId('lt5')), 750, 'a rookie earns 750 a rung');
t.eq(Tiers.perRung(Tiers.byId('lt2')), 3000, 'an LT2 starter earns 3000 a rung, having fewer left');
t.eq(Tiers.perRung(Tiers.byId('ht1')), 0, 'the top rung earns nothing further');

// The whole climb is worth the same budget wherever you join it. That is the
// point: it stops a high starter being handed a fortune for one promotion.
t.eq(Tiers.ladderValue(Tiers.byId('lt5'), Tiers.byId('ht1')), Tiers.PROMOTION_BUDGET, 'full climb from LT5');
t.eq(Tiers.ladderValue(Tiers.byId('lt2'), Tiers.byId('ht1')), Tiers.PROMOTION_BUDGET, 'full climb from LT2');
t.eq(Tiers.ladderValue(Tiers.byId('lt1'), Tiers.byId('ht1')), Tiers.PROMOTION_BUDGET, 'full climb from LT1');
t.eq(Tiers.ladderValue(Tiers.byId('lt5'), Tiers.byId('lt5')), 0, 'standing still is worth nothing');
t.eq(Tiers.ladderValue(Tiers.byId('ht1'), Tiers.byId('ht1')), 0, 'no divide-by-zero at the top');
t.eq(Tiers.ladderValue(Tiers.byId('lt3'), Tiers.byId('mt5')), 0, 'below your start is worth nothing');

t.group('tiers: a section can opt out of its parent scale');
var tierParent = { id: 'mcpvp', scale: 'tier' };
var levelParent = { id: 'academic', scale: 'level' };
t.eq(Tiers.isTierSection(tierParent, { scale: 'tier' }), true, 'a kit under a tiered attribute is tiered');
t.eq(Tiers.isTierSection(tierParent, { scale: 'level' }), false, 'a practice section under it is not');
t.eq(Tiers.isTierSection(tierParent, {}), true, 'a section with no scale inherits its parent');
t.eq(Tiers.isTierSection(levelParent, {}), false, 'and inherits a level parent too');
t.eq(Tiers.isTierSection(levelParent, { scale: 'tier' }), true, 'an explicit scale wins over the parent');

var prac = Tiers.newLevelSection('p', 'Practice');
t.eq(prac.scale, 'level', 'a practice section is level-scaled');
t.eq(prac.tierId, undefined, 'and carries no tier');
t.eq(Tiers.isTierSection(tierParent, prac), false, 'so it stays untiered under Minecraft PvP');
t.eq(Engine.awardExp(prac, 250).gained, 250, 'and takes EXP like any other section');

// Converting drops the fields of the track being left behind.
var conv = Tiers.newSection('c', 'Crystal', 'ht4', 62);
Tiers.setScale(conv, 'level');
t.eq(conv.scale, 'level', 'converted to a level track');
t.eq(conv.tierId, undefined, 'tier fields removed');
t.eq(conv.tr, undefined, 'TR removed');
t.eq([conv.level, conv.exp], [0, 0], 'the new track starts fresh');

Tiers.setScale(conv, 'tier');
t.eq(conv.scale, 'tier', 'converted back to a kit');
t.eq(Tiers.tierOf(conv).label, 'LT5', 'starting at the bottom of the ladder');
t.eq(Tiers.startOf(conv).label, 'LT5', 'with its start recorded there');
t.eq(conv.tr, 50, 'and a default TR');
t.eq(conv.name, 'Crystal', 'the name survives the round trip');

t.group('tiers: starting tier is free, climbing pays');
var sec = Tiers.newSection('x', 'Crystal', 'ht4', 60);
t.eq(Tiers.tierOf(sec).label, 'HT4', 'the section opens at the declared tier');
t.eq(Tiers.startOf(sec).label, 'HT4', 'and records it as the starting tier');
t.eq(Tiers.peakOf(sec).label, 'HT4', 'peak starts level with it');
t.eq(sec.exp, 0, 'a tiered section carries no EXP of its own');

var up = Tiers.setTier(sec, 'lt3');
t.eq(up.ok, true, 'promotion succeeds');
t.eq(up.award, Tiers.perRung(Tiers.byId('ht4')), 'one rung pays one rung');
t.eq(up.award, 1286, 'an HT4 starter has seven rungs left, so a rung is 1286');
t.eq(up.demoted, false, 'a promotion is not a demotion');
t.eq(Tiers.peakOf(sec).label, 'LT3', 'peak advances with it');

// Dropping back pays nothing and leaves the peak standing.
var down = Tiers.setTier(sec, 'ht4');
t.eq(down.ok, true, 'a drop is allowed');
t.eq(down.award, 0, 'dropping pays nothing');
t.eq(down.demoted, true, 'and is flagged so the caller can confirm');
t.eq(Tiers.tierOf(sec).label, 'HT4', 'the current tier moved');
t.eq(Tiers.peakOf(sec).label, 'LT3', 'the peak did not');

// Re-climbing ground you were already paid for pays nothing.
t.eq(Tiers.setTier(sec, 'lt3').award, 0, 'reclaiming your peak is not paid twice');
t.eq(Tiers.setTier(sec, 'mt3').award > 0, true, 'but new ground above the peak is paid');
t.eq(Tiers.peakOf(sec).label, 'MT3', 'peak advances again');

t.eq(Tiers.setTier(sec, 'mt3').ok, false, 'setting the tier you already hold is a no-op');
t.eq(Tiers.setTier(sec, 'mt3').same, true, 'and says so');
t.eq(Tiers.setTier(sec, 'nope').ok, false, 'an unknown tier is rejected');
t.eq(Tiers.setTier(sec, 'nope').award, 0, 'a rejected move pays nothing');

// The headline case: entering at your real elite tier no longer pays a fortune.
var veteran = Tiers.newSection('v', 'Sword', 'lt2', 80);
t.eq(Tiers.setTier(veteran, 'ht2').award, 3000, 'LT2 to HT2 pays 3000, not the 12000 raw gap');

// Whatever tier you start at, the whole climb pays the same, and climbing rung
// by rung pays exactly what jumping straight to the top pays.
var evenTotals = true, evenVsJump = true;
for (var st = 0; st < Tiers.TIERS.length - 1; st++) {
  var walker = Tiers.newSection('w', 'Walk', Tiers.TIERS[st].id, 1), paid = 0;
  for (var tw = st + 1; tw < Tiers.TIERS.length; tw++) paid += Tiers.setTier(walker, Tiers.TIERS[tw].id).award;
  if (paid !== Tiers.PROMOTION_BUDGET) evenTotals = false;
  var jumper = Tiers.newSection('j', 'Jump', Tiers.TIERS[st].id, 1);
  if (Tiers.setTier(jumper, 'ht1').award !== paid) evenVsJump = false;
}
t.eq(evenTotals, true, 'every starting tier climbs to the same total');
t.eq(evenVsJump, true, 'rung by rung pays exactly what jumping pays, with no rounding drift');

// Lore ----------------------------------------------------------------------

t.group('lore: the archive');
t.eq(Lore.ENTRIES.length, 24, 'twenty-four records');
var loreIds = Lore.ENTRIES.map(function (x) { return x.id; });
var idsSequential = true, gatesAscending = true;
for (var li = 1; li < Lore.ENTRIES.length; li++) {
  if (loreIds[li] !== loreIds[li - 1] + 1) idsSequential = false;
  if (Lore.ENTRIES[li].at <= Lore.ENTRIES[li - 1].at) gatesAscending = false;
}
t.eq(idsSequential, true, 'record ids run 1..24 without gaps');
t.eq(gatesAscending, true, 'unlock thresholds strictly increase');
t.eq(Lore.ENTRIES.every(function (x) { return x.title && x.kind && x.body.length > 200; }), true,
     'every record has a title, a kind, and real body text');

t.eq(Lore.unlocked(0).length, 0, 'nothing is readable before the first level');
t.eq(Lore.unlocked(1).length, 1, 'the first record lands on the first level-up');
t.eq(Lore.unlocked(4).map(function (x) { return x.id; }), [1, 2, 3, 4],
     'the opening four arrive one per level');
t.eq(Lore.unlocked(9999).length, 24, 'everything unseals eventually');

t.eq(Lore.newlyUnlocked(3, 4).map(function (x) { return x.id; }), [4], 'crossing one threshold yields one record');
t.eq(Lore.newlyUnlocked(4, 4).length, 0, 'standing still yields nothing');
t.eq(Lore.newlyUnlocked(0, 6).map(function (x) { return x.id; }), [1, 2, 3, 4, 5],
     'a multi-level jump yields every record it passed');
t.eq(Lore.newlyUnlocked(6, 0).length, 0, 'going backwards yields nothing');

t.eq(Lore.nextSealed(0).id, 1, 'next sealed from zero');
t.eq(Lore.nextSealed(4).id, 5, 'next sealed mid-run');
t.eq(Lore.nextSealed(9999), null, 'nothing sealed at the end');
t.eq(Lore.byId(17).title, 'The second paper', 'lookup by id');
t.eq(Lore.byId(999), null, 'unknown id is null');
t.eq(Lore.pad(1), '001', 'record numbers pad to three digits');
t.eq(Lore.pad(24), '024', 'and stay padded');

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

var st = mkState([3, 4, 3]);
t.eq(Engine.totalLevels(st), 10, 'total levels sums categories');
t.eq(Engine.totalLevels(mkState([0, 0, 0])), 0, 'a fresh save starts at zero total levels');
t.eq(Engine.rankFor(0), 'E', 'fresh save is rank E');
t.eq(Engine.rankFor(10), 'D', 'rank D at 10');
t.eq(Engine.rankFor(19), 'D', 'rank D below 20');
t.eq(Engine.rankFor(20), 'C', 'rank C at 20');
t.eq(Engine.rankFor(35), 'B', 'rank B at 35');
t.eq(Engine.rankFor(55), 'A', 'rank A at 55');
t.eq(Engine.rankFor(80), 'S', 'rank S at 80');
t.eq(Engine.rankIndex('C') > Engine.rankIndex('D'), true, 'rank index orders correctly');

// Perks ---------------------------------------------------------------------

t.group('perks');
var lo = mkState([1, 1, 1]);
t.eq(Perks.activePerks(lo).length, 0, 'no perks at level 1');
t.eq(Perks.has(lo, 'conditioning'), false, 'conditioning locked');
t.eq(Perks.has(mkState([10, 1, 1]), 'conditioning'), true, 'conditioning unlocks exactly at lv10');
t.eq(Perks.has(mkState([9, 1, 1]), 'conditioning'), false, 'conditioning locked at lv9');

t.eq(Perks.expBonusFor(lo, 'physical'), 0, 'no bonus at lv1');
t.eq(Perks.expBonusFor(mkState([10, 1, 1]), 'physical'), 0.05, 'conditioning gives +5%');
t.eq(Perks.expBonusFor(mkState([10, 30, 1]), 'physical'), 0.10, 'polymath stacks additively with conditioning');
t.eq(Perks.expBonusFor(mkState([1, 30, 1]), 'personal'), 0.05, 'polymath applies to every category');

t.eq(Perks.penaltyMultiplier(lo), 1, 'full penalty by default');
t.eq(Perks.penaltyMultiplier(mkState([20, 1, 1])), 0.75, 'iron will cuts penalty 25%');
t.eq(Perks.goldRate(lo), 0.20, 'default gold rate');
t.eq(Perks.goldRate(mkState([1, 1, 20])), 0.28, 'merchant raises gold rate');
t.eq(Perks.streakCap(lo), 0.50, 'default streak cap');
t.eq(Perks.streakCap(mkState([25, 1, 1])), 0.65, 'discipline raises streak cap (moved to Physical Lv25)');
t.eq(Perks.dailyQuestCount(lo), 5, 'five dailies by default');
t.eq(Perks.dailyQuestCount(mkState([1, 1, 30])), 6, 'second wind adds a slot');
t.eq(Perks.hardIntensity(lo), 1.4, 'default hard multiplier');
t.eq(Perks.hardIntensity(mkState([30, 1, 1])), 1.55, 'overdrive raises hard multiplier');
t.eq(Perks.questRewardBonus(mkState([1, 20, 1]), 'academic'), 0.15, 'scholars insight boosts academic quests');
t.eq(Perks.questRewardBonus(mkState([1, 20, 1]), 'physical'), 0, 'scholars insight is academic only');

t.eq(Perks.weeklyRerolls(lo), 1, 'one free reroll by default');
t.eq(Perks.weeklyRerolls(mkState([7, 7, 6])), 2, 'gatekeeper at rank C adds a reroll');
t.eq(Perks.monthlyRestDays(lo), 3, 'three rest days by default');
t.eq(Perks.monthlyRestDays(mkState([19, 18, 18])), 4, 'sovereign at rank A adds a rest day');
t.eq(Perks.monthlyStreakSaves(lo), 0, 'no streak saves by default');
t.eq(Perks.monthlyStreakSaves(mkState([1, 1, 25])), 1, 'unbreakable grants a streak save (moved to Personal Lv25)');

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
var s = mkState([1, 1, 1]);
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
t.eq(Quests.scaleTarget(30, 0), 30, 'target unscaled at lv0');
t.eq(Quests.scaleTarget(30, 20), 66, 'target scales 6% per level');
t.eq(Quests.scaleTarget(1, 0), 1, 'target floors at 1');
t.eq(Quests.scaleExp(60, 0, 0), 60, 'exp unscaled at lv0');
t.eq(Quests.scaleExp(60, 20, 0), 108, 'exp scales 4% per level');
t.eq(Quests.scaleExp(60, 0, 0.15), 69, 'quest reward bonus applies');

var qs = availState();
var HABITS = Quests.alwaysTemplates(qs).length;
t.eq(HABITS, 2, 'two upkeep habits ship by default');
var daily = Quests.rollDaily(qs, '2026-08-14', seq([0.1, 0.4, 0.7, 0.2, 0.5, 0.9]));
t.eq(daily.length, 5 + HABITS, 'rolls five drawn quests plus the habits');
var cats = {};
for (var di = 0; di < daily.length; di++) cats[daily[di].categoryId] = true;
t.eq(Object.keys(cats).length, qs.categories.length, 'every category represented');
t.eq(daily[0].progress, 0, 'quests start at zero progress');
t.eq(daily[0].done, false, 'quests start incomplete');
t.eq(daily.every(function (x) { return x.text.indexOf('{t}') === -1; }), true, 'targets substituted into text');
var ids = {};
for (var dj = 0; dj < daily.length; dj++) ids[daily[dj].templateId] = true;
t.eq(Object.keys(ids).length, daily.length, 'no repeated template in a day');

var six = availState();
six.categories[2].level = 30;
t.eq(Quests.rollDaily(six, '2026-08-14', seq([0.1, 0.4, 0.7, 0.2, 0.5, 0.9])).length, 6 + HABITS, 'second wind adds a drawn slot');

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

t.group('quests: grouping');
function gq(id, cat, exp, done) {
  return { id: id, categoryId: cat, text: id, target: 1, progress: done ? 1 : 0,
           mode: 'count', unit: 'x', exp: exp, done: !!done, templateId: id };
}
var gs = availState();
var glist = [gq('a','personal',50,false), gq('b','physical',60,true), gq('c','personal',20,true),
             gq('d','academic',70,false), gq('e','physical',40,false)];
var gr = Quests.groupQuests(gs, glist, 'custom');
t.eq(gr.map(function (x) { return x.id; }), ['physical','academic','personal'], 'groups follow category order');
t.eq(gr[0].quests.map(function (x) { return x.id; }), ['b','e'], 'physical group holds its own quests');
t.eq(gr[0].cleared + '/' + gr[0].total, '1/2', 'group counts cleared');
t.eq(gr[2].cleared + '/' + gr[2].total, '1/2', 'personal group counts cleared');

var empty = Quests.groupQuests(gs, [gq('a','personal',50,false)], 'custom');
t.eq(empty.map(function (x) { return x.id; }), ['personal'], 'categories with no quests are omitted');

var orphan = Quests.groupQuests(gs, [gq('z','ghost',10,false)], 'custom');
t.eq(orphan.map(function (x) { return x.id; }), ['ghost'], 'a quest with no category still gets a group');
t.eq(orphan[0].orphan, true, 'orphan group flagged');

gs.categories.reverse();
t.eq(Quests.groupQuests(gs, glist, 'custom').map(function (x) { return x.id; }), ['personal','academic','physical'],
     'reordering categories reorders the groups');
gs.categories.reverse();

t.group('quests: sorting');
var slist = [gq('a','personal',50,true), gq('b','personal',90,false), gq('c','personal',20,false)];
t.eq(Quests.sortQuests(slist, 'custom').map(function (x) { return x.id; }), ['a','b','c'], 'custom keeps array order');
t.eq(Quests.sortQuests(slist, 'todo').map(function (x) { return x.id; }), ['b','c','a'], 'unfinished first, stable among equals');
t.eq(Quests.sortQuests(slist, 'exp-desc').map(function (x) { return x.id; }), ['b','a','c'], 'biggest reward first');
t.eq(Quests.sortQuests(slist, 'exp-asc').map(function (x) { return x.id; }), ['c','a','b'], 'smallest reward first');
t.eq(Quests.sortQuests(slist, 'custom') === slist, false, 'sorting returns a copy, not the original array');
var tied = [gq('x','personal',50,false), gq('y','personal',50,false)];
t.eq(Quests.sortQuests(tied, 'exp-desc').map(function (x) { return x.id; }), ['x','y'], 'ties keep their relative order');

t.group('quests: manual reordering');
var mlist = [gq('a','physical',10,false), gq('b','personal',10,false), gq('c','physical',10,false)];
t.eq(Quests.moveQuest(mlist, 'c', -1), true, 'move reports success');
t.eq(mlist.map(function (x) { return x.id; }), ['c','b','a'], 'a quest swaps with its category neighbour, skipping other categories');
t.eq(Quests.moveQuest(mlist, 'c', -1), false, 'first in its category cannot move up');
t.eq(Quests.moveQuest(mlist, 'a', 1), false, 'last in its category cannot move down');
t.eq(Quests.moveQuest(mlist, 'b', -1), false, 'a lone quest in its category cannot move');
t.eq(mlist.map(function (x) { return x.id; }), ['c','b','a'], 'failed moves change nothing');
t.eq(Quests.moveQuest(mlist, 'nope', 1), false, 'unknown quest id is a no-op');

var cs = availState();
t.eq(Quests.moveCategory(cs, 'academic', -1), true, 'category moves up');
t.eq(cs.categories.map(function (x) { return x.id; }), ['academic','physical','personal','mcpvp'], 'category order changed');
t.eq(Quests.moveCategory(cs, 'academic', -1), false, 'first category cannot move up');
t.eq(Quests.moveCategory(cs, 'mcpvp', 1), false, 'last category cannot move down');
t.eq(Quests.moveCategory(cs, 'ghost', 1), false, 'unknown category is a no-op');

t.group('quests: rerolls');
// Built by hand rather than rolled: Physical has three templates, so there is
// always a spare to swap to no matter what the RNG does.
var physTpls = Quests.TEMPLATES.filter(function (x) { return x.categoryId === 'physical'; });
var rr = availState();
rr.daily = { date: '2026-08-14', penaltyQuest: null, quests: [
  Quests.buildQuest(physTpls[0], 1, 0, '2026-08-14', 0, false),
  Quests.buildQuest(physTpls[1], 1, 0, '2026-08-14', 1, false)
]};
var firstTpl = rr.daily.quests[0].templateId;
t.eq(Quests.rerollQuest(rr, rr.daily.quests[0].id, seq([0.6])).ok, true, 'reroll accepted');
t.eq(rr.daily.quests[0].templateId !== firstTpl, true, 'quest replaced with a different template');
t.eq(rr.player.rerolls.free, 0, 'free reroll consumed');
t.eq(Quests.rerollQuest(rr, rr.daily.quests[1].id, seq([0.6])).ok, false, 'no rerolls left');
rr.player.rerolls.purchased = 1;
t.eq(Quests.rerollQuest(rr, rr.daily.quests[1].id, seq([0.6])).ok, true, 'purchased reroll used');
t.eq(rr.player.rerolls.purchased, 0, 'purchased reroll consumed');

// A standing habit has nothing to swap to, by design.
var rrh = availState();
rrh.daily = { date: '2026-08-14', penaltyQuest: null,
  quests: [Quests.buildQuest(Quests.alwaysTemplates(rrh)[0], 1, 0, '2026-08-14', 0, false)] };
t.eq(Quests.rerollQuest(rrh, rrh.daily.quests[0].id, seq([0.5])).ok, false, 'a habit cannot be re-rolled');
t.eq(rrh.player.rerolls.free, 1, 'a refused reroll costs nothing');

t.group('quests: penalties');
var pa = penaltyState();
pa.daily.quests = [q('physical', 100, false), q('academic', 60, true)];
var res = Quests.resolveDay(pa, '2026-08-13');
t.eq(res.losses, [{ categoryId: 'physical', subId: null, amount: 25 }], 'unfinished quest costs 25%');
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
var floorLevel = floorS.categories[0].level;
floorS.daily.quests = [q('physical', 1000, false)];
Quests.resolveDay(floorS, '2026-08-13');
t.eq([floorS.categories[0].level, floorS.categories[0].exp], [floorLevel, 0], 'penalty never de-levels');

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

t.group('quests: the dev clear-punishment switch');
var cp = penaltyState();
cp.daily.quests = [q('physical', 100, false), q('academic', 60, false)];
Quests.resolveDay(cp, '2026-08-13');
t.eq(cp.player.streak, 0, 'streak broken by the penalty');
t.eq(cp.categories[0].exp, 175, 'and exp taken');
t.eq(cp.daily.penaltyQuest !== null, true, 'penalty quest issued');

var cleared = Quests.clearPunishment(cp);
t.eq(cleared.changed, true, 'clearing reports it did something');
t.eq(cleared.hadPenaltyQuest, true, 'it dropped the penalty quest');
t.eq(cleared.refunded, 40, 'it handed back every EXP the penalty took');
t.eq(cleared.streakRestored, true, 'and restored the streak');
t.eq(cp.daily.penaltyQuest, null, 'no penalty quest left');
t.eq(cp.categories[0].exp, 200, 'physical made whole');
t.eq(cp.categories[1].exp, 200, 'academic made whole');
t.eq(cp.player.streak, 6, 'streak back where it was');
t.eq(cp.lastPenalty, null, 'and the record is consumed');

t.eq(Quests.clearPunishment(cp).changed, false, 'clearing twice does nothing the second time');

// A refund must level you up rather than overfill the bar, since you may have
// earned more in the meantime.
var over = penaltyState();
over.daily.quests = [q('physical', 400, false)];
Quests.resolveDay(over, '2026-08-13');
t.eq(over.categories[0].exp, 100, 'penalty took 100');
Engine.awardExp(over.categories[0], Engine.expToNext(over.categories[0].level) - over.categories[0].exp - 10);
var nearTop = Engine.expToNext(over.categories[0].level);
t.eq(over.categories[0].exp, nearTop - 10, 'now sitting 10 short of the next level');
var lvlBefore = over.categories[0].level;
Quests.clearPunishment(over);
t.eq(over.categories[0].level, lvlBefore + 1, 'the refund levels you up');
t.eq(over.categories[0].exp < Engine.expToNext(over.categories[0].level), true, 'and leaves a valid bar, not an overfilled one');

// A stranded penalty quest with no recorded penalty must still be clearable.
var stranded = penaltyState();
stranded.daily.penaltyQuest = q('physical', 80, false);
stranded.lastPenalty = null;
var sres = Quests.clearPunishment(stranded);
t.eq(sres.changed, true, 'a stranded penalty quest still clears');
t.eq(sres.refunded, 0, 'with nothing to refund');
t.eq(stranded.daily.penaltyQuest, null, 'and it is gone');

t.group('quests: weekly resolution');
var wk = penaltyState();
wk.player.streak = 4;
var wres = Quests.resolveWeek(wk, [q('physical', 200, false), q('academic', 100, true)]);
t.eq(wres.losses, [{ categoryId: 'physical', subId: null, amount: 50 }], 'weekly failure costs 25%');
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

t.group('quests: requirements are always explained');
var everyTpl = Quests.TEMPLATES;
var missingHow = everyTpl.filter(function (x) { return !x.how || x.how.length < 10; });
t.eq(missingHow.map(function (x) { return x.id; }), [], 'every built-in template explains what counts');
var rolledDaily = Quests.rollDaily(availState(), '2026-08-14', seq([0.1, 0.4, 0.7, 0.2, 0.5]));
t.eq(rolledDaily.every(function (x) { return x.how && x.how.length > 10; }), true, 'rolled dailies carry their explanation');
var rolledWeekly = Quests.rollWeekly(availState(), '2026-W33', seq([0.1, 0.4, 0.7, 0.2]));
t.eq(rolledWeekly.every(function (x) { return x.how && x.how.length > 10; }), true, 'rolled weeklies carry their explanation');

t.group('quests: minecraft pvp attribute');
var pvpTpls = everyTpl.filter(function (x) { return x.categoryId === 'mcpvp'; });
t.eq(pvpTpls.map(function (x) { return x.id; }).sort(), ['v-matches','v-review','v-train','v-wins'], 'pvp has its own template set');
t.eq(everyTpl.some(function (x) { return x.categoryId === 'personal' && /pvp/i.test(x.text); }), false,
     'no pvp quest is left under Personal');
var pvpTpl = everyTpl.filter(function (x) { return x.id === 'v-matches'; })[0];
t.eq(pvpTpl.categoryId, 'mcpvp', 'the matches quest belongs to Minecraft PvP');
t.eq(pvpTpl.baseTarget, 25, 'pvp daily asks for 25 matches');
t.eq(pvpTpl.weeklyTarget, 100, 'pvp weekly is capped at 100, not 5x25');
var pvpDaily = Quests.buildQuest(pvpTpl, 0, 0, '2026-08-14', 0, false);
t.eq(pvpDaily.target, 25, 'built daily pvp target');
var pvpWeekly = Quests.buildQuest(pvpTpl, 0, 0, '2026-W33', 0, true);
t.eq(pvpWeekly.target, 100, 'built weekly pvp target overrides the 5x default');
var workoutWeekly = Quests.buildQuest(everyTpl[0], 0, 0, '2026-W33', 0, true);
t.eq(workoutWeekly.target, 150, 'templates without an override still use 5x');
t.eq(workoutWeekly.exp, 240, 'and 4x reward');

t.group('quests: upkeep habits');
var hb = availState();
var habitIds = Quests.alwaysTemplates(hb).map(function (x) { return x.id; }).sort();
t.eq(habitIds, ['x-shower', 'x-teeth'], 'teeth and shower are the standing habits');
t.eq(Quests.alwaysTemplates(hb).every(function (x) { return x.categoryId === 'personal'; }), true, 'habits live under Personal');

// They are issued every day rather than drawn, so they never crowd out a roll.
var seen = {};
for (var hi = 0; hi < 40; hi++) {
  var day = Quests.rollDaily(hb, '2026-09-' + (hi % 28 + 1));
  var got = day.filter(function (x) { return x.habit; }).map(function (x) { return x.templateId; }).sort();
  seen[got.join(',')] = (seen[got.join(',')] || 0) + 1;
}
t.eq(Object.keys(seen), ['x-shower,x-teeth'], 'the same habits appear on all 40 days');

var oneDay = Quests.rollDaily(hb, '2026-09-01');
var drawn = oneDay.filter(function (x) { return !x.habit; });
t.eq(drawn.length, 5, 'the random draw is still five quests');
t.eq(drawn.some(function (x) { return x.templateId === 'x-teeth'; }), false, 'habits never enter the random draw');

var teeth = oneDay.filter(function (x) { return x.templateId === 'x-teeth'; })[0];
t.eq(teeth.target, 2, 'brush twice');
var teethTpl = Quests.TEMPLATES.filter(function (x) { return x.id === 'x-teeth'; })[0];
t.eq(teethTpl.baseExp, 20, 'habits are cheap on purpose');
t.eq(teeth.exp, Quests.scaleExp(20, 1, 0), 'habit reward scales with level like any other quest');
t.eq(teeth.how.length > 20, true, 'habit explains what counts');
var shower = oneDay.filter(function (x) { return x.templateId === 'x-shower'; })[0];
t.eq(shower.target, 1, 'shower once');

// Habits are daily-only.
t.eq(Quests.allTemplates(hb, 'weekly').some(function (x) { return x.id === 'x-teeth'; }), false, 'no weekly teeth quest');

// Freezing Personal removes the habits with it.
var hbFroz = availState();
hbFroz.categories[2].frozen = true;
t.eq(Quests.alwaysTemplates(hbFroz).length, 0, 'freezing Personal suspends its habits');

t.group('quests: upkeep day tracking');
var up = penaltyState();
up.stats.upkeepDays = 0;
up.daily.quests = [
  { id: 'h1', categoryId: 'personal', habit: true, done: true,  exp: 20, target: 2, progress: 2, mode: 'count', text: 'Brush your teeth 2 times' },
  { id: 'h2', categoryId: 'personal', habit: true, done: true,  exp: 15, target: 1, progress: 1, mode: 'count', text: 'Shower' },
  { id: 'd1', categoryId: 'physical', habit: false, done: false, exp: 60, target: 30, progress: 0, mode: 'time', text: 'Workout', templateId: 'p-workout' }
];
Quests.resolveDay(up, '2026-08-13');
t.eq(up.stats.upkeepDays, 1, 'upkeep counted even though a normal quest was missed');

var up2 = penaltyState();
up2.stats.upkeepDays = 0;
up2.daily.quests = [
  { id: 'h1', categoryId: 'personal', habit: true, done: true,  exp: 20, target: 2, progress: 2, mode: 'count', text: 'Brush' },
  { id: 'h2', categoryId: 'personal', habit: true, done: false, exp: 15, target: 1, progress: 0, mode: 'count', text: 'Shower', templateId: 'x-shower' }
];
Quests.resolveDay(up2, '2026-08-13');
t.eq(up2.stats.upkeepDays, 0, 'one missed habit means the upkeep day does not count');

t.group('quests: frozen categories');
var fz = availState();
fz.categories[1].frozen = true;
t.eq(Quests.isFrozen(fz, 'academic'), true, 'frozen flag read');
t.eq(Quests.activeCategories(fz).length, fz.categories.length - 1, 'frozen category excluded from active list');
var fzDaily = Quests.rollDaily(fz, '2026-08-14', seq([0.1, 0.4, 0.7, 0.2, 0.5, 0.9]));
t.eq(fzDaily.some(function (x) { return x.categoryId === 'academic'; }), false, 'no academic dailies while frozen');
var fzWeekly = Quests.rollWeekly(fz, '2026-W33', seq([0.1, 0.4, 0.7, 0.9, 0.2]));
t.eq(fzWeekly.some(function (x) { return x.categoryId === 'academic'; }), false, 'no academic weeklies while frozen');

var fzPen = penaltyState();
fzPen.categories[1].frozen = true;
fzPen.daily.quests = [q('physical', 100, true), q('academic', 200, false)];
var fzRes = Quests.resolveDay(fzPen, '2026-08-13');
t.eq(fzRes.losses.length, 0, 'a frozen categorys unfinished quest costs nothing');
t.eq(fzPen.categories[1].exp, 200, 'frozen category loses no exp');
t.eq(fzPen.player.streak, 7, 'frozen quests do not block a perfect day');

var allFrozen = availState();
allFrozen.categories.forEach(function (x) { x.frozen = true; });
t.eq(Quests.rollDaily(allFrozen, '2026-08-14', seq([0.5])), [], 'everything frozen rolls no quests');
t.eq(Quests.maybeOpenGate(allFrozen, '2026-08-14', 0, function () { return 0.01; }), null, 'no gate when everything is frozen');

t.group('quests: dev pause');
var pz = penaltyState();
pz.dev = { paused: true };
pz.daily.quests = [q('physical', 100, false), q('academic', 80, false)];
t.eq(Cal.dayType(pz, '2026-08-13'), 'paused', 'pause overrides the day type');
var pzRes = Quests.resolveDay(pz, '2026-08-13');
t.eq(pzRes.skipped, true, 'paused skips resolution');
t.eq(pzRes.reason, 'paused', 'reason reported as paused');
t.eq(pz.categories[0].exp, 200, 'no exp lost while paused');
t.eq(pz.player.streak, 6, 'streak frozen while paused');
t.eq(pz.daily.penaltyQuest, null, 'no penalty quest while paused');
t.eq(Quests.maybeOpenGate(pz, '2026-08-13', 0, function () { return 0.01; }), null, 'no gates while paused');
pz.dev.paused = false;
t.eq(Cal.dayType(pz, '2026-08-13'), 'normal', 'unpausing restores normal days');
t.eq(Quests.resolveDay(pz, '2026-08-13').failed.length, 2, 'penalties resume after unpausing');

t.group('quests: custom templates');
var ct = availState();
ct.customTemplates = [
  { id: 'ct_pull', categoryId: 'physical', text: 'Do {t} pull-ups', how: 'Dead hang, full range.',
    mode: 'count', unit: 'reps', baseTarget: 20, baseExp: 70, pools: ['daily'] },
  { id: 'ct_wk',   categoryId: 'academic', text: 'Plan the week', how: 'Sit down and lay out seven days.',
    mode: 'count', unit: 'sessions', baseTarget: 1, baseExp: 90, pools: ['weekly'] }
];
var dailyPool = Quests.allTemplates(ct, 'daily').map(function (x) { return x.id; });
var weeklyPool = Quests.allTemplates(ct, 'weekly').map(function (x) { return x.id; });
t.eq(dailyPool.indexOf('ct_pull') !== -1, true, 'custom daily template in the daily pool');
t.eq(dailyPool.indexOf('ct_wk') === -1, true, 'weekly-only custom template kept out of the daily pool');
t.eq(weeklyPool.indexOf('ct_wk') !== -1, true, 'custom weekly template in the weekly pool');
t.eq(weeklyPool.indexOf('ct_pull') === -1, true, 'daily-only custom template kept out of the weekly pool');

ct.disabledTemplates = ['v-matches', 'ct_pull'];
var afterDisable = Quests.allTemplates(ct, 'daily').map(function (x) { return x.id; });
t.eq(afterDisable.indexOf('v-matches') === -1, true, 'disabled built-in dropped');
t.eq(afterDisable.indexOf('ct_pull') === -1, true, 'disabled custom dropped');
t.eq(afterDisable.length, Quests.TEMPLATES.length - 1, 'everything else survives');

var noPlaceholder = Quests.buildQuest(
  { id: 'ct_x', categoryId: 'academic', text: 'Plan the week', mode: 'count', unit: 'sessions', baseTarget: 2, baseExp: 50, how: 'x' },
  0, 0, '2026-08-14', 0, false);
t.eq(noPlaceholder.text, 'Plan the week (2 sessions)', 'text without {t} gets the target appended');
var singleShot = Quests.buildQuest(
  { id: 'ct_y', categoryId: 'personal', text: 'Shower', mode: 'count', unit: 'times', baseTarget: 1, baseExp: 15, how: 'x' },
  0, 0, '2026-08-14', 0, false);
t.eq(singleShot.text, 'Shower', 'a one-off task reads as an instruction, not a count');

t.group('quests: subcategories');
var sc = withSubs(availState());
t.eq(Quests.subById(sc, 'academic', 'sb_math').name, 'Math', 'sub looked up by id');
t.eq(Quests.subById(sc, 'academic', 'nope'), null, 'unknown sub is null');
t.eq(Quests.subById(sc, 'physical', 'sb_math'), null, 'sub is scoped to its parent');
t.eq(Quests.isFrozen(sc, 'academic', 'sb_math'), false, 'active sub not frozen');
sc.categories[1].subs[0].frozen = true;
t.eq(Quests.isFrozen(sc, 'academic', 'sb_math'), true, 'sub frozen on its own');
t.eq(Quests.isFrozen(sc, 'academic', 'sb_sci'), false, 'sibling unaffected');
sc.categories[1].subs[0].frozen = false;
sc.categories[1].frozen = true;
t.eq(Quests.isFrozen(sc, 'academic', 'sb_math'), true, 'a frozen parent freezes its subs');
sc.categories[1].frozen = false;

sc.customTemplates = [{ id: 'ct_calc', categoryId: 'academic', subId: 'sb_math', text: 'Solve {t} calculus problems',
  how: 'Worked start to finish.', mode: 'count', unit: 'problems', baseTarget: 10, baseExp: 80, pools: ['daily'] }];
t.eq(Quests.allTemplates(sc, 'daily').some(function (x) { return x.id === 'ct_calc'; }), true, 'section template available');
sc.categories[1].subs[0].frozen = true;
t.eq(Quests.allTemplates(sc, 'daily').some(function (x) { return x.id === 'ct_calc'; }), false, 'frozen section drops its templates');
sc.categories[1].subs[0].frozen = false;
sc.categories[1].subs = [sc.categories[1].subs[1]];
t.eq(Quests.allTemplates(sc, 'daily').some(function (x) { return x.id === 'ct_calc'; }), false, 'deleted section drops its templates');

var sq = withSubs(penaltyState());
sq.categories[1].subs[0].level = 4; sq.categories[1].subs[0].exp = 100;
sq.daily.quests = [{ id: 'sq1', categoryId: 'academic', subId: 'sb_math', text: 'Solve 10 problems',
  target: 10, progress: 0, mode: 'count', unit: 'problems', exp: 80, done: false, templateId: 'ct_calc' }];
var sqRes = Quests.resolveDay(sq, '2026-08-13');
t.eq(sqRes.losses.length, 2, 'a missed section quest costs both tracks');
t.eq(sq.categories[1].exp, 180, 'parent lost 20');
t.eq(sq.categories[1].subs[0].exp, 80, 'section lost 20 as well');
var sqUndo = Quests.revertPenalty(sq, '2026-08-13');
t.eq(sqUndo.refunded, 40, 'both losses refunded');
t.eq(sq.categories[1].exp, 200, 'parent restored');
t.eq(sq.categories[1].subs[0].exp, 100, 'section restored');

t.group('calendar: month grid');
var grid = Cal.monthGrid(2026, 7);
t.eq(grid.length % 7, 0, 'grid is whole weeks');
t.eq(grid.filter(function (x) { return x; }).length, 31, 'august has 31 days');
t.eq(grid[grid.indexOf('2026-08-01')], '2026-08-01', 'first day present');
t.eq(grid.indexOf('2026-08-01'), 5, 'aug 1 2026 is a saturday in a monday-first grid');
t.eq(Cal.monthLabel(2026, 7), 'August 2026', 'month label');
t.eq(Cal.shiftMonth(2026, 11, 1), { year: 2027, month: 0 }, 'december rolls into january');
t.eq(Cal.shiftMonth(2026, 0, -1), { year: 2025, month: 11 }, 'january rolls back into december');

t.group('calendar: day summaries');
var ds = availState();
ds.log = [
  { forDate: '2026-08-10', categoryId: 'physical', exp: 60, gold: 12 },
  { forDate: '2026-08-10', categoryId: 'academic', exp: 40, gold: 8 },
  { forDate: '2026-08-11', categoryId: 'physical', exp: 25, gold: 5 }
];
ds.daily = { date: '2026-08-10', quests: [], penaltyQuest: null };
ds.dayResults = { '2026-08-10': { cleared: 5, total: 5, failed: false, lost: 0 } };
var sum = Cal.daySummary(ds, '2026-08-10');
t.eq(sum.exp, 100, 'day exp summed across entries');
t.eq(sum.entries, 2, 'entry count');
t.eq(sum.byCat.physical, 60, 'exp broken down by category');
t.eq(sum.result.cleared, 5, 'recorded result surfaced');
t.eq(Cal.daySummary(ds, '2026-08-12').exp, 0, 'empty day reports zero');
ds.calendar.restDaysUsed = ['2026-08-11'];
t.eq(Cal.daySummary(ds, '2026-08-11').type, 'rest', 'rest day typed');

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
t.eq(d.version, 8, 'defaults carry the schema version');
t.eq(d.categories[0].subs, [], 'categories start with no sections');
t.eq(d.categories.length, 4, 'four starting attributes');
t.eq(d.categories.map(function (x) { return x.id; }), ['physical', 'academic', 'personal', 'mcpvp'], 'minecraft pvp ships as its own attribute');
t.eq(d.categories[3].activities.length, 5, 'minecraft pvp has its own activities');
t.eq(d.categories[3].scale, 'tier', 'minecraft pvp sections use the tier ladder');
t.eq(d.categories[0].scale, 'level', 'other attributes use numeric levels');
t.eq(d.lore.read, [], 'no records marked read on a fresh save');
t.eq(d.categories[2].activities.some(function (x) { return /pvp/i.test(x.name); }), false, 'pvp activities left Personal');
t.eq(d.categories[0].id, 'physical', 'physical first');
t.eq(d.categories[0].level, 0, 'categories start at level 0');
t.eq(d.categories.every(function (x) { return x.level === 0; }), true, 'every category starts at level 0');
t.eq(d.categories[1].frozen, true, 'academic starts frozen for summer break');
t.eq(d.categories[0].frozen, false, 'physical starts active');
t.eq(d.dev.paused, false, 'system starts running');
t.eq(d.customTemplates, [], 'no custom templates on a fresh save');
t.eq(d.categories[0].activities.length, 4, 'physical has four activities');
t.eq(d.player.restDays.remaining, 3, 'three starting rest days');
t.eq(Store.validate(d).ok, true, 'defaults validate');
t.eq(Store.validate({}).ok, false, 'empty object rejected');
t.eq(Store.validate({ version: 99, categories: [{ id: 'a', level: 1, exp: 0 }], player: {} }).ok, false, 'future version rejected');
t.eq(Store.validate({ version: 3, categories: [], player: {} }).ok, false, 'empty categories rejected');
t.eq(Store.validate({ version: 3, categories: [{ id: 'a' }], player: {} }).ok, false, 'malformed category rejected');

t.group('store: migrations');
var old = { version: 1, player: { name: 'Hunter' }, categories: [
  { id: 'physical', level: 12, exp: 40 }, { id: 'academic', level: 1, exp: 0 }
]};
var migrated = Store.migrate(old);
t.eq(migrated.version, 8, 'version bumped all the way to 8');
t.eq(migrated.categories[0].scale, 'level', 'v6 gives old categories a scale');
t.eq(migrated.categories[0].subs, [], 'v3 adds the sections array');
t.eq(migrated.dayResults, {}, 'v3 adds the day-results map');
t.eq(migrated.categories[0].level, 11, 'a v1 lv12 becomes v2 lv11, preserving real progress');
t.eq(migrated.categories[1].level, 0, 'a v1 lv1 becomes v2 lv0');
t.eq(migrated.categories[0].exp, 40, 'exp untouched');
t.eq(migrated.dev.paused, false, 'dev block added');
t.eq(migrated.customTemplates, [], 'template arrays added');
t.eq(migrated.categories[0].frozen, false, 'existing saves are not silently frozen');
t.eq(Store.migrate(Store.defaults()).version, 8, 'migrating a current save is a no-op');
t.eq(Store.migrate(Store.defaults()).categories.length, 4, 'a no-op migration does not duplicate the pvp attribute');
t.eq(migrated.categories.some(function (x) { return x.id === 'mcpvp'; }), true, 'v5 adds the Minecraft PvP attribute');

var v2 = { version: 2, player: {}, categories: [{ id: 'physical', level: 5, exp: 10, frozen: false }] };
var v2m = Store.migrate(v2);
t.eq(v2m.version, 8, 'v2 migrates forward');
t.eq(v2m.categories.filter(function (x) { return x.id === 'mcpvp'; })[0].scale, 'tier',
     'a save migrated from v2 still gets the tier ladder on Minecraft PvP');
t.eq(v2m.categories[0].level, 5, 'v2 forward does not touch levels');
t.eq(v2m.categories[0].subs, [], 'v2 forward adds sections');

t.group('store: tiered sections drop their EXP track');
// A v6 section held EXP; v7 reads its tier out of that EXP and stops tracking.
var oldTierSec = { id: 's1', name: 'Crystal', level: 0, exp: 0, frozen: false };
Engine.awardExp(oldTierSec, 6800);
var v6save = { version: 6, player: {}, log: [], lore: { read: [] }, categories: [
  { id: 'mcpvp', level: 2, exp: 10, frozen: false, scale: 'tier', subs: [oldTierSec] }
]};
var v7 = Store.migrate(v6save);
var conv = v7.categories[0].subs[0];
t.eq(v7.version, 8, 'migrated forward');
t.eq(conv.scale, 'tier', 'v8 stamps the section scale');
t.eq(conv.tierId, 'ht4', '6800 exp reads as HT4');
t.eq(conv.startTierId, 'ht4', 'where it stands becomes its starting tier, so there is no back-pay');
t.eq(conv.peakTierId, 'ht4', 'peak matches');
t.eq(conv.exp, 0, 'the EXP track is cleared');
t.eq(conv.tr >= 1 && conv.tr <= 100, true, 'TR is seeded inside range');
t.eq(Math.round(conv.tr), 43, 'and carries its old position within the tier');
t.eq(v7.categories[0].level, 2, 'the parent attribute is untouched by the conversion');
t.eq(Tiers.setTier(conv, 'ht4').ok, false, 'it is already where it was');
t.eq(Tiers.setTier(conv, 'lt3').award, Tiers.perRung(Tiers.byId('ht4')),
     'and climbing from here pays a rung scaled to that start');

t.group('engine: removing exp is the true inverse of awarding it');
var rmv = { level: 0, exp: 0 };
Engine.awardExp(rmv, 1000);
t.eq(Engine.totalExp(rmv), 1000, 'awarded');
t.eq(Engine.removeExp(rmv, 300), 300, 'reports what came off');
t.eq(Engine.totalExp(rmv), 700, 'and lifetime drops by exactly that');

// The distinction that matters: a correction de-levels, a penalty does not.
var lv = { level: 0, exp: 0 };
Engine.awardExp(lv, 1000);
var levelBefore = lv.level;
Engine.removeExp(lv, 900);
t.eq(lv.level < levelBefore, true, 'removeExp de-levels, because that EXP was never earned');
var pen = { level: 0, exp: 0 };
Engine.awardExp(pen, 1000);
Engine.deductExp(pen, 900);
t.eq(pen.level, levelBefore, 'deductExp never de-levels, because a penalty must not cost a level');

var floorRm = { level: 0, exp: 0 };
Engine.awardExp(floorRm, 50);
t.eq(Engine.removeExp(floorRm, 999), 50, 'removing more than exists takes only what is there');
t.eq([floorRm.level, floorRm.exp], [0, 0], 'and floors at zero');

var roundTrip = { level: 0, exp: 0 };
Engine.awardExp(roundTrip, 4321);
Engine.removeExp(roundTrip, 4321);
t.eq([roundTrip.level, roundTrip.exp], [0, 0], 'award then remove the same amount is a clean round trip');

// Trends --------------------------------------------------------------------

function logState(entries) {
  var s = availState();
  s.log = entries.map(function (e, i) {
    return {
      id: 'lg' + i, ts: i, forDate: e[0], categoryId: e[1], subId: null,
      activityId: 'x', activityName: e[3] || 'Session', amount: 30, unit: 'min',
      intensity: 'normal', note: e[4] || '', exp: e[2], gold: Math.round(e[2] * 0.2), backdated: false
    };
  });
  return s;
}

t.group('trends: summary');
var TD = '2026-08-14';
var tr = logState([
  [TD, 'physical', 100], [TD, 'academic', 50],
  [Cal.addDays(TD, -1), 'physical', 200],
  [Cal.addDays(TD, -6), 'personal', 30],
  [Cal.addDays(TD, -8), 'physical', 500],   // in the previous week
  [Cal.addDays(TD, -40), 'physical', 999]   // long ago, outside both windows
]);
var sm = Trends.summary(tr, TD);
t.eq(sm.last7, 380, 'last seven days sums the right window');
t.eq(sm.prev7, 500, 'the week before is its own window');
t.eq(sm.delta, -120, 'delta is signed');
t.eq(sm.changePct, -24, 'and reported as a percentage');
t.eq(sm.best.exp, 999, 'best day found across all of history, not just the window');
t.eq(sm.best.date, Cal.addDays(TD, -40), 'with its date');
t.eq(sm.activeDays, 5, 'active days counts distinct dates, not entries');
t.eq(sm.totalExp, 1879, 'lifetime total spans everything');

t.eq(Trends.summary(logState([]), TD).changePct, null, 'no baseline reports null, not a fake 0%');
t.eq(Trends.summary(logState([]), TD).best, null, 'and no best day');
t.eq(Trends.summary(logState([[TD, 'physical', 90]]), TD).changePct, null,
     'a first week has no percentage change to report');

t.group('trends: daily and weekly');
var dl = Trends.daily(tr, 3, TD);
t.eq(dl.length, 3, 'daily returns the window length');
t.eq(dl[2].date, TD, 'newest last');
t.eq(dl[2].exp, 150, 'today sums its entries');
t.eq(dl[1].exp, 200, 'yesterday too');
t.eq(dl[0].exp, 0, 'an empty day is present and zero, so a gap reads as a gap');

var wkly = Trends.weekly(tr, 3, TD);
t.eq(wkly.length >= 2, true, 'weekly buckets the window');
t.eq(wkly[0].weekKey, Cal.weekKey(TD), 'newest week first');
t.eq(wkly[0].byCat.physical, 300, 'split by attribute');
t.eq(wkly[0].byCat.academic, 50, 'across every attribute present');
var weekSum = 0;
for (var wi = 0; wi < wkly.length; wi++) weekSum += wkly[wi].total;
t.eq(weekSum, 880, 'weeks total the window and exclude what falls outside it');

t.group('trends: what has gone quiet');
var idl = Trends.idle(tr, TD);
t.eq(idl.length, tr.categories.length, 'every attribute is reported');
t.eq(idl[0].days, 0, 'physical was logged today');
t.eq(idl[2].days, 6, 'personal six days ago');
t.eq(idl[3].days, null, 'never logged reports null, not a huge number');

var cold = Trends.neglected(tr, 7, TD);
t.eq(cold.map(function (x) { return x.id; }), ['mcpvp'], 'only the untouched one is flagged');
t.eq(Trends.neglected(tr, 5, TD).map(function (x) { return x.id; }), ['personal', 'mcpvp'],
     'the threshold is what decides');
tr.categories[3].frozen = true;
t.eq(Trends.neglected(tr, 7, TD).length, 0, 'a frozen attribute is silent on purpose, not neglected');
tr.categories[3].frozen = false;

t.group('trends: filtering the log');
var fl = logState([
  ['2026-08-14', 'physical', 100, 'Lifting'],
  ['2026-08-13', 'academic', 50, 'Studying', 'calculus'],
  ['2026-08-10', 'physical', 70, 'Cardio'],
  ['2026-07-30', 'personal', 20, 'Reading']
]);
t.eq(Trends.filterLog(fl, {}).length, 4, 'no filter returns everything');
t.eq(Trends.filterLog(fl, {}).map(function (x) { return x.forDate; }),
     ['2026-08-14', '2026-08-13', '2026-08-10', '2026-07-30'], 'newest first');

// Backdating appends to the end of the log but belongs earlier, so order has
// to come from the date rather than from position in the array.
var back = logState([['2026-08-10', 'physical', 10], ['2026-08-14', 'physical', 20]]);
back.log.push({ id: 'late', ts: 99, forDate: '2026-08-01', categoryId: 'physical', subId: null,
                activityId: 'x', activityName: 'Backdated', amount: 1, unit: 'min',
                intensity: 'normal', note: '', exp: 5, gold: 1, backdated: true });
t.eq(Trends.filterLog(back, {}).map(function (x) { return x.forDate; }),
     ['2026-08-14', '2026-08-10', '2026-08-01'], 'a backdated entry sorts by when it happened, not when it was typed');
t.eq(Trends.filterLog(fl, { categoryId: 'physical' }).length, 2, 'filter by attribute');
t.eq(Trends.filterLog(fl, { text: 'cardio' }).length, 1, 'search is case-insensitive');
t.eq(Trends.filterLog(fl, { text: 'calculus' }).length, 1, 'search covers the note');
t.eq(Trends.filterLog(fl, { from: '2026-08-11' }).length, 2, 'from date');
t.eq(Trends.filterLog(fl, { to: '2026-08-10' }).length, 2, 'to date');
t.eq(Trends.filterLog(fl, { from: '2026-08-10', to: '2026-08-13' }).length, 2, 'both ends');
t.eq(Trends.filterLog(fl, { categoryId: 'physical', from: '2026-08-11' }).length, 1, 'filters combine');
t.eq(Trends.filterLog(fl, { text: 'nothing here' }).length, 0, 'no match is empty, not everything');
t.eq(Trends.totals(Trends.filterLog(fl, { categoryId: 'physical' })), { count: 2, exp: 170, gold: 34, amount: 60 },
     'totals cover the filtered set');

t.group('store: comparing two saves');
function saveWith(exp, entries, last) {
  var s = Store.defaults();
  s.stats.totalExp = exp;
  s.log = [];
  for (var i = 0; i < entries; i++) s.log.push({ id: 'e' + i, forDate: '2026-08-01', categoryId: 'physical', exp: 1, gold: 0, amount: 1 });
  s.player.lastActiveDate = last || '2026-08-14';
  return s;
}
var mine = saveWith(5000, 100, '2026-08-14');
t.eq(Store.compareSaves(mine, saveWith(9000, 180, '2026-08-15')).verdict, 'newer', 'more EXP is newer');
t.eq(Store.compareSaves(mine, saveWith(1200, 40, '2026-08-02')).verdict, 'older', 'less EXP is older');
t.eq(Store.compareSaves(mine, saveWith(5000, 100, '2026-08-14')).verdict, 'same', 'identical is same');
t.eq(Store.compareSaves(mine, saveWith(5000, 140, '2026-08-14')).verdict, 'newer', 'equal EXP breaks on log length');
t.eq(Store.compareSaves(mine, saveWith(5000, 60, '2026-08-14')).verdict, 'older', 'a shorter log is older');
var why = Store.compareSaves(mine, saveWith(1200, 40, '2026-08-02'));
t.eq(why.reasons.length, 3, 'the warning names every difference');
t.eq(/lifetime EXP drops/.test(why.reasons[0]), true, 'in concrete figures, not a vague warning');

t.group('store: csv');
var csvState = logState([['2026-08-14', 'physical', 100, 'Lifting', 'felt good']]);
var csv = Store.toCsv(csvState, csvState.log);
t.eq(csv.split('\n').length, 2, 'header plus a row');
t.eq(csv.split('\n')[0].indexOf('date,attribute'), 0, 'header first');
t.eq(csv.indexOf('Physical') !== -1, true, 'the attribute name, not its id');
t.eq(csv.indexOf('felt good') !== -1, true, 'notes included');
var quoted = logState([['2026-08-14', 'physical', 10, 'Lifting', 'said "go", then left']]);
var qcsv = Store.toCsv(quoted, quoted.log);
t.eq(qcsv.indexOf('"said ""go"", then left"') !== -1, true, 'quotes and commas escaped properly');

t.group('history: undo by snapshot');
History.clear();
t.eq(History.canUndo(), false, 'nothing to undo on a fresh stack');
t.eq(History.undo(), null, 'undoing an empty stack is null, not a crash');
t.eq(History.peekLabel(), null, 'and has no label');

var h1 = { n: 1, deep: { list: [1, 2] } };
t.eq(History.push(h1, 'first'), true, 'a snapshot is taken');
t.eq(History.canUndo(), true, 'and can be undone');
t.eq(History.peekLabel(), 'first', 'the label is kept for the button');
t.eq(History.push(h1, 'same'), false, 'an action that changed nothing takes no slot');
t.eq(History.depth(), 1, 'so the depth holds');

History.push({ n: 2 }, 'second');
var back = History.undo();
t.eq(back.state.n, 2, 'undo returns the state as it was before the action');
t.eq(back.label, 'second', 'with the label of what is being undone');
t.eq(History.depth(), 1, 'and pops the stack');

// Snapshots must be deep copies, or undo hands back a live reference and
// restores nothing.
var live = { n: 3, deep: { list: [1, 2] } };
History.push(live, 'deep');
live.deep.list.push(3);
live.n = 99;
var restored = History.undo();
t.eq(restored.state.deep.list, [1, 2], 'the snapshot is a deep copy, not a reference');
t.eq(restored.state.n, 3, 'and holds the old scalar too');

History.clear();
for (var hp = 0; hp < History.LIMIT + 10; hp++) History.push({ n: hp }, 'step ' + hp);
t.eq(History.depth(), History.LIMIT, 'the stack is bounded');
t.eq(History.undo().state.n, History.LIMIT + 9, 'the newest snapshot survives');
History.clear();
t.eq(History.canUndo(), false, 'clear empties it');

t.group('store: rolling backups');
if (Store.available) {
  for (var bw = 0; bw < Store.BACKUP_KEYS.length; bw++) localStorage.removeItem(Store.BACKUP_KEYS[bw]);
  var bState = Store.defaults();
  bState.player.name = 'Backup probe';
  t.eq(Store.listBackups().length, 0, 'no backups to begin with');
  t.eq(Store.rotateBackups(bState, '2026-08-14'), true, 'the first rotation takes');
  t.eq(Store.listBackups().length, 1, 'one slot filled');
  t.eq(Store.rotateBackups(bState, '2026-08-14'), false, 'a second rotation the same day does nothing');
  t.eq(Store.listBackups().length, 1, 'so the slot count holds');

  Store.rotateBackups(bState, '2026-08-15');
  Store.rotateBackups(bState, '2026-08-16');
  Store.rotateBackups(bState, '2026-08-17');
  var slots = Store.listBackups();
  t.eq(slots.length, 3, 'the ring is capped at three slots');
  t.eq(slots.map(function (x) { return x.savedAt; }), ['2026-08-17', '2026-08-16', '2026-08-15'],
       'newest first, oldest pushed out');

  t.eq(Store.rotateBackups({ nope: 1 }, '2026-08-18'), false, 'a save that does not validate is refused');
  t.eq(Store.listBackups()[0].savedAt, '2026-08-17', 'so it cannot displace a good backup');

  var restored = Store.restoreBackup(Store.BACKUP_KEYS[0]);
  t.eq(restored.ok, true, 'a backup restores');
  t.eq(restored.state.player.name, 'Backup probe', 'with its contents intact');
  t.eq(restored.state.version, Store.VERSION, 'and migrated forward if it was older');
  t.eq(Store.restoreBackup('rl_lvl_backup_nope').ok, false, 'a missing slot is refused');

  for (var bc = 0; bc < Store.BACKUP_KEYS.length; bc++) localStorage.removeItem(Store.BACKUP_KEYS[bc]);
} else {
  t.eq(Store.listBackups(), [], 'no storage means no backups, and no crash');
  t.eq(Store.rotateBackups(Store.defaults(), '2026-08-14'), false, 'rotation is a no-op without storage');
}

t.group('store: retiring Mind');
var untouched = { version: 3, player: {}, log: [], categories: [
  { id: 'physical', level: 3, exp: 0, frozen: false, subs: [] },
  { id: 'mind', level: 0, exp: 0, frozen: false, subs: [] }
]};
t.eq(Store.migrate(untouched).categories.some(function (x) { return x.id === 'mind'; }), false,
     'an untouched Mind is dropped on migration');

var levelled = { version: 3, player: {}, log: [], categories: [
  { id: 'physical', level: 3, exp: 0, frozen: false, subs: [] },
  { id: 'mind', level: 7, exp: 40, frozen: false, subs: [] }
]};
var levelledOut = Store.migrate(levelled);
var keptMind = levelledOut.categories.filter(function (x) { return x.id === 'mind'; })[0];
t.eq(!!keptMind, true, 'a levelled Mind is never deleted by a migration');
t.eq(keptMind.level, 7, 'its progress is untouched');

var logged = { version: 3, player: {}, categories: [
  { id: 'physical', level: 3, exp: 0, frozen: false, subs: [] },
  { id: 'mind', level: 0, exp: 0, frozen: false, subs: [] }
], log: [{ categoryId: 'mind', exp: 30 }] };
t.eq(Store.migrate(logged).categories.some(function (x) { return x.id === 'mind'; }), true, 'a Mind with log history is kept');

t.group('nothing depends on a retired Mind category');
var live = mkState([1, 1, 1]);
t.eq(Perks.DEFS.some(function (x) { return x.req.categoryId === 'mind'; }), false, 'no perk targets mind');
t.eq(Perks.visibleDefs(live).length, Perks.DEFS.length, 'every perk is reachable with the shipped categories');
t.eq(Quests.TEMPLATES.some(function (x) { return x.categoryId === 'mind'; }), false, 'no quest template targets mind');
t.eq(Awards.DEFS.some(function (x) { return x.needs === 'mind'; }), false, 'no achievement targets mind');
t.eq(Quests.TEMPLATES.some(function (x) { return x.id === 'x-bed'; }), false, 'the make-your-bed habit is gone');
t.eq(Perks.streakCap(mkState([25, 1, 1])), 0.65, 'discipline still reachable');
t.eq(Perks.monthlyStreakSaves(mkState([1, 1, 25])), 1, 'unbreakable still reachable');
t.eq(Perks.dailyQuestCount(mkState([1, 1, 30])), 6, 'second wind still reachable');

t.group('perks and awards survive a deleted category');
var ghost = mkState([1, 1, 1]);
ghost.categories = ghost.categories.filter(function (x) { return x.id !== 'physical'; });
t.eq(Perks.visibleDefs(ghost).some(function (x) { return x.req.categoryId === 'physical'; }), false,
     'perks for a removed category are hidden, not left locked');
t.eq(Awards.visibleDefs(ghost).some(function (x) { return x.needs === 'physical'; }), false,
     'achievements for a removed category are hidden');
t.eq(Quests.allTemplates(ghost, 'daily').some(function (x) { return x.categoryId === 'physical'; }), false,
     'templates for a removed category drop out of the pool');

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

// Sentinel: proves the whole suite ran. tests.html reports ABORTED without it.
window.__TESTS_COMPLETED__ = true;

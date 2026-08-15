// The Minecraft PvP community tier ladder, used by sections of an attribute
// marked scale: 'tier'.
//
// Tiered sections do not accrue EXP. They are self-reported competitive
// standing: a tier you declare and a TR from 1 to 100 that you set. The EXP
// track lives on the parent attribute, which represents the work you put in.
//
// Note the shape of the ladder: tiers 5 through 3 have Low/Mid/High, but 2 and
// 1 have only Low/High. That is the community's convention, not a mistake.
//
// `min` is no longer a progress threshold and no longer sets what a rung pays.
// It survives only so an old save's EXP can be read back as a tier during
// migration.
var Tiers = (function () {
  'use strict';

  var TIERS = [
    { id: 'lt5', label: 'LT5', name: 'Low Tier 5',  min: 0 },
    { id: 'mt5', label: 'MT5', name: 'Mid Tier 5',  min: 400 },
    { id: 'ht5', label: 'HT5', name: 'High Tier 5', min: 1000 },
    { id: 'lt4', label: 'LT4', name: 'Low Tier 4',  min: 2000 },
    { id: 'mt4', label: 'MT4', name: 'Mid Tier 4',  min: 3500 },
    { id: 'ht4', label: 'HT4', name: 'High Tier 4', min: 5500 },
    { id: 'lt3', label: 'LT3', name: 'Low Tier 3',  min: 8500 },
    { id: 'mt3', label: 'MT3', name: 'Mid Tier 3',  min: 12500 },
    { id: 'ht3', label: 'HT3', name: 'High Tier 3', min: 18000 },
    { id: 'lt2', label: 'LT2', name: 'Low Tier 2',  min: 26000 },
    { id: 'ht2', label: 'HT2', name: 'High Tier 2', min: 38000 },
    { id: 'lt1', label: 'LT1', name: 'Low Tier 1',  min: 55000 },
    { id: 'ht1', label: 'HT1', name: 'High Tier 1', min: 80000 }
  ];

  var TR_MIN = 1, TR_MAX = 100;

  // The gamemodes the community actually tiers, so a kit can be picked rather
  // than typed. Not exhaustive on purpose - custom stays available.
  var GAMEMODES = [
    'Crystal', 'Sword', 'Axe', 'Mace', 'SMP', 'DiaSMP',
    'Vanilla', 'UHC', 'Pot', 'NethPot', 'Elytra', 'Bedwars'
  ];

  // What the whole climb ahead of you is worth, in attribute EXP, however far
  // up the ladder you joined it. Split evenly across the rungs you have left.
  //
  // Paying the raw gap between rungs does not work: those gaps are wildly
  // uneven (400 at the bottom, 25,000 at the top), so someone entering at their
  // real tier of LT2 would be handed 12,000 EXP for a single promotion and
  // outrun the rest of the app in one move. Scaling by where you started keeps
  // one rung worth roughly one rung.
  var PROMOTION_BUDGET = 9000;

  function byId(id) {
    for (var i = 0; i < TIERS.length; i++) if (TIERS[i].id === id) return TIERS[i];
    return null;
  }

  function rankOf(tier) { return TIERS.indexOf(tier); }

  function tierOf(section) { return byId(section && section.tierId) || TIERS[0]; }
  function peakOf(section) { return byId(section && section.peakTierId) || tierOf(section); }
  function startOf(section) { return byId(section && section.startTierId) || tierOf(section); }

  function clampTr(value) {
    var n = Math.round(Number(value));
    if (!isFinite(n)) return TR_MIN;
    return Math.max(TR_MIN, Math.min(TR_MAX, n));
  }

  function newSection(id, name, tierId, tr) {
    var tier = byId(tierId) || TIERS[0];
    return {
      id: id, name: name, frozen: false, scale: 'tier',
      tierId: tier.id, startTierId: tier.id, peakTierId: tier.id,
      tr: clampTr(tr === undefined ? 50 : tr),
      // Kept so a section converted to a level track has somewhere to start.
      level: 0, exp: 0
    };
  }

  function newLevelSection(id, name) {
    return { id: id, name: name, frozen: false, scale: 'level', level: 0, exp: 0 };
  }

  // Rungs between a starting tier and the top of the ladder.
  function rungsAhead(startTier) {
    return Math.max(0, (TIERS.length - 1) - rankOf(startTier));
  }

  // EXP a section has banked by standing at `tier`, given where it started.
  // Awards are the difference of two of these, so they telescope exactly:
  // climbing rung by rung pays the same total as jumping straight up.
  function ladderValue(startTier, tier) {
    var ahead = rungsAhead(startTier);
    if (ahead <= 0) return 0;
    var climbed = Math.max(0, rankOf(tier) - rankOf(startTier));
    return Math.round(PROMOTION_BUDGET * climbed / ahead);
  }

  // What one more rung is worth to a section, for display.
  function perRung(startTier) {
    var ahead = rungsAhead(startTier);
    return ahead > 0 ? Math.round(PROMOTION_BUDGET / ahead) : 0;
  }

  // Move a section to a tier. Climbing past your peak pays the parent; the tier
  // you started at is free, and ground you have already been paid for is never
  // paid twice.
  function setTier(section, tierId) {
    var target = byId(tierId);
    if (!target) return { ok: false, error: 'Unknown tier.', award: 0 };
    var current = tierOf(section);
    if (current.id === target.id) {
      return { ok: false, same: true, error: 'Already at ' + target.label + '.', award: 0 };
    }
    var peak = peakOf(section);
    var award = 0;
    if (rankOf(target) > rankOf(peak)) {
      var start = startOf(section);
      award = Math.max(0, ladderValue(start, target) - ladderValue(start, peak));
      section.peakTierId = target.id;
    }
    section.tierId = target.id;
    return {
      ok: true, tier: target, from: current, award: award,
      demoted: rankOf(target) < rankOf(current)
    };
  }

  function setTr(section, value) {
    section.tr = clampTr(value);
    return section.tr;
  }

  function isTierScaled(category) { return !!(category && category.scale === 'tier'); }

  // A section can opt out of its parent's scale. Practice under Minecraft PvP
  // is training time, not a rank, so it keeps a normal level track.
  function isTierSection(category, section) {
    if (section && section.scale) return section.scale === 'tier';
    return isTierScaled(category);
  }

  // Switch a section between the two tracks. Each starts the new one fresh
  // rather than inventing a conversion between EXP and rank.
  function setScale(section, scale) {
    if (scale === 'tier') {
      var fresh = newSection(section.id, section.name, 'lt5', 50);
      fresh.frozen = section.frozen;
      for (var k in fresh) if (Object.prototype.hasOwnProperty.call(fresh, k)) section[k] = fresh[k];
    } else {
      section.scale = 'level';
      section.level = 0;
      section.exp = 0;
      delete section.tierId;
      delete section.startTierId;
      delete section.peakTierId;
      delete section.tr;
    }
    return section;
  }

  return {
    TIERS: TIERS, TR_MIN: TR_MIN, TR_MAX: TR_MAX, PROMOTION_BUDGET: PROMOTION_BUDGET,
    GAMEMODES: GAMEMODES,
    byId: byId, rankOf: rankOf, rungsAhead: rungsAhead, ladderValue: ladderValue, perRung: perRung,
    tierOf: tierOf, peakOf: peakOf, startOf: startOf,
    clampTr: clampTr, newSection: newSection, newLevelSection: newLevelSection,
    setTier: setTier, setTr: setTr, setScale: setScale,
    isTierScaled: isTierScaled, isTierSection: isTierSection
  };
})();

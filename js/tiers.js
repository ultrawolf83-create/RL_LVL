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
// `min` is no longer a progress threshold. It survives as the ladder's value
// scale: promoting past your peak pays the parent attribute the difference,
// so a rung near the top is worth far more than one near the bottom.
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
      id: id, name: name, frozen: false,
      tierId: tier.id, startTierId: tier.id, peakTierId: tier.id,
      tr: clampTr(tr === undefined ? 50 : tr),
      // Kept so a section moved to a non-tiered attribute still has a track.
      level: 0, exp: 0
    };
  }

  // Move a section to a tier. Climbing past your peak pays the parent the
  // difference between the two rungs; the tier you started at is free, and
  // ground you have already been paid for is never paid twice.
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
      award = target.min - peak.min;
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

  return {
    TIERS: TIERS, TR_MIN: TR_MIN, TR_MAX: TR_MAX,
    byId: byId, rankOf: rankOf,
    tierOf: tierOf, peakOf: peakOf, startOf: startOf,
    clampTr: clampTr, newSection: newSection, setTier: setTier, setTr: setTr,
    isTierScaled: isTierScaled
  };
})();

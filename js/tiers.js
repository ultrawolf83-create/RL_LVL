// The Minecraft PvP community tier ladder, used instead of numeric levels for
// sections under an attribute marked scale: 'tier'.
//
// Note the shape of the ladder: tiers 5 through 3 have Low/Mid/High, but 2 and
// 1 have only Low/High. That is the community's convention, not a mistake.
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

  function indexFor(exp) {
    var at = 0;
    for (var i = 0; i < TIERS.length; i++) if (exp >= TIERS[i].min) at = i;
    return at;
  }

  function tierFor(exp) { return TIERS[indexFor(exp)]; }

  // Progress toward the next rung. At the top rung there is nothing left to
  // fill, so the bar reads full rather than empty.
  function progress(exp) {
    var i = indexFor(exp);
    var tier = TIERS[i], next = TIERS[i + 1] || null;
    if (!next) return { tier: tier, next: null, into: exp - tier.min, need: 0, pct: 100 };
    var span = next.min - tier.min;
    var into = exp - tier.min;
    return {
      tier: tier, next: next, into: into, need: span,
      pct: span > 0 ? Math.max(0, Math.min(100, (into / span) * 100)) : 0
    };
  }

  function isTierScaled(category) { return !!(category && category.scale === 'tier'); }

  function byId(id) {
    for (var i = 0; i < TIERS.length; i++) if (TIERS[i].id === id) return TIERS[i];
    return null;
  }

  // Declare a section's tier outright, for a holder who already has one.
  // Lands exactly on the rung's threshold: entering a tier means entering it,
  // not arriving part-way up.
  function setTier(section, tierId) {
    var tier = byId(tierId);
    if (!tier) return { ok: false, error: 'Unknown tier.' };
    var wasIndex = indexFor(Engine.totalExp(section));
    var nowIndex = TIERS.indexOf(tier);
    if (wasIndex === nowIndex) return { ok: false, error: 'Already at ' + tier.label + '.', same: true };
    Engine.setTotalExp(section, tier.min);
    return { ok: true, tier: tier, from: TIERS[wasIndex], demoted: nowIndex < wasIndex };
  }

  return { TIERS: TIERS, tierFor: tierFor, progress: progress, indexFor: indexFor,
           isTierScaled: isTierScaled, byId: byId, setTier: setTier };
})();

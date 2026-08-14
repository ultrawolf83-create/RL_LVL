# RL_LVL — Real Life Leveling System

**Date:** 2026-08-14
**Status:** Approved design

A browser-based gamified progression tracker. Real-life actions earn EXP in four
life categories. Daily quests are rolled automatically and penalize failure. Long
main quests culminate in boss fights. The interface is styled as the "System
window" from Solo Leveling.

---

## 1. Constraints

- **No build step, no server.** The user has no Node or npm. The app must run by
  double-clicking `index.html` from the filesystem.
- **No ES modules.** Browsers block `import` over `file://`. All scripts load via
  plain `<script src>` tags and communicate through a small number of globals.
- **No network.** No CDNs, no fonts, no analytics. Everything is local.
- **Persistence is `localStorage`.** This is the app's weakest point, so JSON
  export/import is a first-class feature, not an afterthought.

## 2. File layout

```
RL_LVL/
  index.html          shell, screen containers, script tags
  tests.html          in-browser test runner for the pure modules
  css/system.css      the System-window theme
  js/state.js         defaults, load/save, schema version, import/export
  js/engine.js        EXP curve, level-ups, gold, rank, streak bonus
  js/quests.js        daily roll, target scaling, penalty resolution, main quests
  js/awards.js        title + achievement definitions and evaluation
  js/ui.js            render functions (DOM out only)
  js/app.js           event wiring, focus timer, daily reset, boot
```

**Boundaries.** `engine.js`, `quests.js`, and `awards.js` are pure: they take
state and arguments, return new values or descriptions of changes, and never
touch the DOM or `localStorage`. `state.js` owns persistence. `ui.js` owns the
DOM. `app.js` is the only file that wires the three together. This is what makes
`tests.html` possible without any tooling.

Load order in `index.html`: `state → engine → quests → awards → ui → app`.

## 3. Data model

Single save object under `localStorage` key `rl_lvl_save`.

```js
{
  version: 1,
  player: {
    name: "Hunter",
    gold: 0,
    equippedTitle: null,      // achievement id
    streak: 0,                // consecutive fully-cleared days
    bestStreak: 0,
    lastActiveDate: "2026-08-14"   // local YYYY-MM-DD
  },
  categories: [
    { id, name, icon, level, exp, activities: [ ... ] }
  ],
  daily: {
    date: "2026-08-14",
    quests: [ { id, templateId, categoryId, text, target, progress, mode, unit, exp, done } ],
    penaltyQuest: null | { ...same shape, isPenalty: true }
  },
  mainQuests: [ { id, name, categoryId, description, milestones, deadline, exp, gold, boss, status } ],
  log: [ { id, ts, categoryId, activityId, amount, intensity, note, exp, gold } ],
  shop: { items: [ { id, name, cost, note } ], purchases: [ { id, itemId, ts, cost } ] },
  unlocked: [ achievementId, ... ],
  stats: { totalExp, sessionsLogged, bossesCleared, daysPerfect, longestFocusMin }
  // totalExp is gross lifetime EXP earned; penalties never reduce it
}
```

### Categories and activities

Four categories, each with activity types. An activity is either `mode: "time"`
(rate is EXP per minute) or `mode: "count"` (rate is EXP per unit).

| Category | Activity | Mode | Rate |
|---|---|---|---|
| Physical | Lifting | time | 1.0 /min |
| | Cardio | time | 0.9 /min |
| | Sports / play | time | 0.8 /min |
| | Mobility | time | 0.7 /min |
| Academic | Studying | time | 1.0 /min |
| | Problem sets | time | 1.2 /min |
| | Lecture / class | time | 0.6 /min |
| | Review / flashcards | time | 0.9 /min |
| Mind | Meditation | time | 1.2 /min |
| | Journaling | time | 1.0 /min |
| | Deep focus block | time | 1.0 /min |
| | Slept on schedule | count | 40 /night |
| Personal | Reading | time | 0.9 /min |
| | Book notes | time | 1.1 /min |
| | Minecraft PvP practice | time | 0.7 /min |
| | PvP match won | count | 15 /win |

Categories and activities are editable in-app: rename, add, remove, retune rates.
Removing a category never deletes its log history.

## 4. Progression

**EXP required for the next level:**

```
expToNext(level) = round(100 * 1.12^(level - 1))
```

Lv1 → 100, Lv10 → 310, Lv25 → 1,502, Lv50 → 25,700. `BASE` and `GROWTH` are
exported constants so the curve can be retuned in one place.

**Awarding EXP.** `awardExp(category, amount)` adds EXP and cascades level-ups in
a loop — a single large award can grant multiple levels. It returns a result
object listing every level gained so the UI can queue overlays.

**Multipliers.** Logged EXP = `baseRate × amount × intensity × streakBonus`.

- Intensity: Light ×0.75, Normal ×1.0, Hard ×1.4
- Streak bonus: `1 + min(0.05 × streak, 0.50)` — +5% per consecutive day, capped
  at +50%
- All EXP values are rounded to integers at award time.

**Gold** = `round(exp × 0.2)`, pooled globally. Gold is **not** awarded while a
penalty quest is unresolved.

**Hunter Rank** is derived from the sum of all category levels:

| Rank | Total levels |
|---|---|
| E | 0 |
| D | 10 |
| C | 20 |
| B | 35 |
| A | 55 |
| S | 80 |

## 5. Daily quests

**The roll.** On the first load of a new local day, the app rolls **5 quests**:
one per category, plus one wildcard from a randomly chosen category. Templates
are picked at random without repeating within a day.

**Scaling** against the owning category's level:

```
target = max(1, round(baseTarget * (1 + 0.06 * (level - 1))))
exp    = round(baseExp    * (1 + 0.04 * (level - 1)))
```

**Starter templates** (all editable in-app):

| Category | Template | Base target | Base EXP |
|---|---|---|---|
| Physical | Complete a {t}-minute workout | 30 min | 60 |
| | Do {t} push-ups | 50 reps | 50 |
| | Get {t} minutes of cardio | 20 min | 45 |
| Academic | Study for {t} minutes | 45 min | 70 |
| | Solve {t} problems | 10 | 60 |
| | Review notes for {t} minutes | 20 min | 40 |
| Mind | Meditate for {t} minutes | 10 min | 40 |
| | Write {t} journal entry | 1 | 35 |
| | Deep focus block of {t} minutes | 25 min | 55 |
| Personal | Read {t} pages | 20 pages | 50 |
| | Take notes on {t} chapter | 1 | 45 |
| | Play {t} PvP matches | 5 | 40 |

**Progress.** Quests can be incremented or completed manually. In addition,
logging a *time-mode* activity auto-advances any incomplete time-mode quest in
the same category by the minutes logged. Count-mode quests are manual only —
guessing which counts map to which quest would be wrong more often than right.

**Penalty resolution** runs when the app detects a new day, against the *previous*
day's quest set:

1. Each unfinished quest deducts `round(0.25 × questExp)` EXP from its category.
2. EXP **floors at 0 of the current level — de-leveling never happens.**
3. If anything was unfinished, `streak` resets to 0 and a **penalty quest** is
   issued: a copy of the failed quest with the **highest EXP reward** (ties broken
   by category order), with `target × 1.5` and the normal EXP reward.
4. While a penalty quest is unresolved, **all Gold income is 0.** EXP still flows,
   so the player is never fully locked out.
5. Only one penalty quest exists at a time. A new failure replaces the old one.

If several days were missed at once, the penalty is applied **once** against the
most recent quest set, not compounded per missed day.

Clearing every quest in a day increments `streak` and `stats.daysPerfect`.

## 6. Main quests and boss fights

A main quest is a long-horizon goal — "Get a six-pack", "Finish Calc II Unit 3".

```js
{
  id, name, categoryId, description,
  milestones: [ { id, text, exp, done } ],
  deadline: null | "YYYY-MM-DD",
  exp, gold,                    // completion payout
  boss: null | { name, exp, gold, attempts, defeated },
  status: "active" | "completed" | "abandoned"
}
```

Milestones award their EXP when checked. Completing the last milestone completes
the quest and pays out — **unless** the quest has a boss, in which case the boss
fight unlocks instead.

**Boss fights.** One decisive challenge: the exam, the max-rep test, the
tournament. The player declares the outcome.

- **Victory** — full boss payout plus the main quest completion payout.
  `stats.bossesCleared` increments.
- **Defeat** — costs `round(0.25 × bossExp)` (floored, no de-level, consistent
  with the softened penalty rule). `attempts` increments and the boss can be
  re-challenged. A win after any defeat pays **60% of the boss payout**; the main
  quest completion payout is unaffected and always pays in full. The reward does
  not decay further on repeated defeats.

Deadlines are advisory: an overdue main quest is flagged red in the UI but
carries no automatic penalty. Automatic punishment for a goal the player set
months ago is the kind of mechanic that makes people abandon the app.

## 7. Focus timer

Select a category and an activity, press start, and the timer counts up. The
start timestamp is persisted, so a refresh or an accidental tab close does not
lose the session.

Stopping converts elapsed time into a normal log entry using the selected
intensity. Sessions under 60 seconds are discarded without an award.
`stats.longestFocusMin` tracks the record.

A restored session whose elapsed time exceeds **6 hours** is assumed to be a
forgotten timer: it is discarded with a notice rather than awarding EXP for a
session that never happened.

## 8. Shop

The player defines their own rewards and prices them in Gold — "one game night,
500g". Purchasing deducts Gold and appends to `shop.purchases` so cash-outs are
visible over time. Purchases are blocked when Gold is insufficient, and the
button states why rather than being disabled silently.

## 9. Titles and achievements

Each definition is `{ id, name, desc, isTitle, check(state) }`. Checks run after
every state mutation; newly satisfied ids append to `unlocked` and raise a toast.
Definitions marked `isTitle` can be equipped and display on the status window.

| Id | Name | Condition |
|---|---|---|
| awakened | Awakened | Reach Lv5 in any category |
| iron-body | Iron Body | Physical Lv20 |
| scholar | Scholar | Academic Lv20 |
| unshaken | Unshaken | Mind Lv20 |
| bookwyrm | Bookwyrm | Personal Lv20 |
| consistent | Consistent | 7-day streak |
| relentless | Relentless | 30-day streak |
| flawless | Flawless | 7 perfect days total |
| boss-slayer | Boss Slayer | Clear 3 boss fights |
| monarch | Monarch | Reach Rank S |
| century | Centurion | Log 100 activities |
| deep-work | Deep Diver | A single focus session ≥ 90 min |

## 10. Interface

Left rail navigation between six screens.

- **Status** — the hero window. Rank badge, player name, equipped title, streak
  counter, and the four category EXP bars with level numbers.
- **Quests** — today's five dailies with progress controls, plus the penalty
  quest banner when one is active.
- **Journey** — main quests as cards with milestone checklists, deadlines, and
  boss fight panels.
- **Log** — activity entry form (category, activity, amount, intensity, note),
  the focus timer, and reverse-chronological history.
- **Shop** — Gold balance, reward items, purchase history.
- **Records** — achievements grid, title selection, category/activity/template
  editors, JSON export and import, and reset.

**Theme.** Near-black background (`#040d1a`), cyan-blue accents (`#3f9df5`),
angular bevelled panels with 1px borders, monospace type, uppercase bracketed
section headers. Level-ups interrupt with a full-screen `[ LEVEL UP ]` overlay
that dismisses on click or after 2.5s. Penalty notices use red (`#e24b4a`).

Motion is CSS-only and respects `prefers-reduced-motion`.

## 11. Error handling

| Situation | Behavior |
|---|---|
| Corrupt or unparseable save | Preserve the raw string at `rl_lvl_save_corrupt`, boot from defaults, show a persistent banner. Never silently wipe. |
| `localStorage` unavailable | Fall back to in-memory state and show a permanent warning urging JSON export before closing the tab. |
| Import of invalid JSON | Validate shape before applying. Reject with a specific message and leave existing state untouched. |
| Import from an older `version` | Run forward migrations; unknown newer versions are rejected with a message. |
| System clock moved backwards | If today is earlier than `lastActiveDate`, skip penalties entirely and just update the date. |
| Quest template deleted mid-day | Live quests keep their denormalized text and reward; they do not break. |

## 12. Testing

`tests.html` is a dependency-free runner: it loads the pure modules, executes
assertions, and renders a pass/fail table. Because `engine.js`, `quests.js`, and
`awards.js` never touch the DOM or storage, they are directly testable.

Coverage:

- `expToNext` at levels 1, 10, 25, 50
- `awardExp` single level-up, multi-level cascade, and exact-boundary award
- EXP loss floors at 0 of the current level and never de-levels
- Intensity and streak-bonus multipliers, including the +50% cap
- Quest target and reward scaling at Lv1 and Lv20
- Penalty resolution: partial failure, total failure, and a fully cleared day
- Multi-day absence applies the penalty exactly once
- Rank thresholds at every boundary
- Gold suppression while a penalty quest is active
- Achievement predicates fire once and are not re-awarded
- Import validation rejects malformed payloads without mutating state

Manual verification in a real browser covers the daily rollover (by overriding
the date), level-up overlay, and export/import round-trip.

## 13. Out of scope

Deliberately excluded, easy to add later: EXP-over-time charts, the calendar
heatmap, and STR/INT/VIT/WIS attribute points. Also excluded: any server,
account, sync, or notification system.

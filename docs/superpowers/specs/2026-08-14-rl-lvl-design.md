# RL_LVL — Real Life Leveling System

**Date:** 2026-08-14
**Status:** Approved design (rev 2 — adds perks, availability calendar, weekly
quests, gates, retroactive logging, System voice)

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
- **No network.** No CDNs, no fonts, no audio files, no analytics.
- **Persistence is `localStorage`.** This is the app's weakest point, so JSON
  export/import is a first-class feature, not an afterthought.

## 2. File layout

```
RL_LVL/
  index.html          shell, screen containers, script tags
  tests.html          in-browser test runner for the pure modules
  css/system.css      the System-window theme
  js/state.js         defaults, load/save, schema version, import/export
  js/engine.js        EXP curve, level-ups, the multiplier stack, gold, rank
  js/perks.js         perk definitions, active-perk resolution
  js/calendar.js      day types, rest-day and unable-day reserves, streak rules
  js/quests.js        daily + weekly rolls, gates, penalties, main quests
  js/awards.js        title + achievement definitions and evaluation
  js/ui.js            render functions (DOM out only)
  js/app.js           event wiring, focus timer, day rollover, boot
```

**Boundaries.** `engine.js`, `perks.js`, `calendar.js`, `quests.js`, and
`awards.js` are pure: they take state and arguments, return new values or
descriptions of changes, and never touch the DOM or `localStorage`. `state.js`
owns persistence. `ui.js` owns the DOM. `app.js` is the only file that wires them
together. This is what makes `tests.html` possible without any tooling.

Load order: `state → engine → perks → calendar → quests → awards → ui → app`.

## 3. Data model

Single save object under `localStorage` key `rl_lvl_save`.

```js
{
  version: 1,
  player: {
    name: "Hunter",
    gold: 0,
    equippedTitle: null,           // achievement id
    streak: 0,                     // consecutive non-failed active days
    bestStreak: 0,
    lastActiveDate: "2026-08-14",  // local YYYY-MM-DD
    restDays:  { periodKey: "2026-08",   remaining: 3 },
    rerolls:   { periodKey: "2026-W33",  free: 1, purchased: 0 },
    streakSaves: { periodKey: "2026-08", remaining: 0 }  // from the Unbreakable perk
  },
  categories: [ { id, name, icon, level, exp, activities: [ ... ] } ],
  calendar: {
    unableRanges: [ { id, start, end, note } ],   // inclusive, planned in advance
    restDaysUsed: [ "2026-07-04", ... ]
  },
  daily:  { date, quests: [ ... ], penaltyQuest: null | { ... } },
  weekly: { weekKey: "2026-W33", quests: [ ... ] },
  gate:   null | { id, name, rank, tasks: [ { text, done } ], expiresAt, exp, gold },
  mainQuests: [ { id, name, categoryId, description, milestones, deadline, exp, gold, boss, status } ],
  log: [ { id, ts, forDate, categoryId, activityId, amount, intensity, note, exp, gold, backdated } ],
  shop: { items: [ { id, name, cost, note } ], purchases: [ { id, itemId, ts, cost } ] },
  unlocked: [ achievementId, ... ],
  settings: { sound: true, systemVoice: true, reducedMotion: false },
  stats: { totalExp, sessionsLogged, bossesCleared, gatesCleared, daysPerfect, longestFocusMin }
  // totalExp is gross lifetime EXP earned; penalties never reduce it
}
```

Perks are **derived**, never stored — computed from category levels and rank on
every read. This makes perk desync structurally impossible.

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

### The multiplier stack

Order matters, so it is fixed and tested:

```
exp = round( baseRate
             × amount
             × intensity                    // 0.75 | 1.0 | 1.4
             × (1 + Σ perkExpBonuses)       // additive within the perk group
             × streakBonus )                // 1 + min(0.05 × streak, cap)
```

Perk bonuses stack **additively** with each other (two +5% perks give +10%, not
+10.25%) and **multiplicatively** against intensity and streak. Additive stacking
inside the group keeps the numbers predictable as perks accumulate.

Streak bonus caps at **+50%**, raised to **+65%** by the Discipline perk.

**Gold** = `round(exp × goldRate)`, where `goldRate` is 0.20 (0.28 with the
Merchant perk). Gold is **not** awarded while a penalty quest is unresolved.

**Hunter Rank** is derived from the sum of all category levels. A fresh save
starts at 4 total levels (four categories at Lv1).

| Rank | Total levels |
|---|---|
| E | 0 |
| D | 10 |
| C | 20 |
| B | 35 |
| A | 55 |
| S | 80 |

## 5. Passive perks

Unlocked automatically at level thresholds — there is nothing to choose or spend.
The point is that a level is worth something beyond a bigger number.

| Unlock | Perk | Effect |
|---|---|---|
| Physical Lv10 | Conditioning | +5% Physical EXP |
| Physical Lv20 | Iron Will | Penalty EXP loss reduced 25% |
| Physical Lv30 | Overdrive | Hard intensity 1.4 → 1.55 |
| Academic Lv10 | Retention | +5% Academic EXP |
| Academic Lv20 | Scholar's Insight | Daily Academic quest rewards +15% |
| Academic Lv30 | Polymath | +5% EXP to all categories |
| Mind Lv10 | Clarity | +5% Mind EXP |
| Mind Lv20 | Discipline | Streak bonus cap +50% → +65% |
| Mind Lv30 | Unbreakable | 1 free streak save per month, auto-consumed |
| Personal Lv10 | Curiosity | +5% Personal EXP |
| Personal Lv20 | Merchant | Gold rate 20% → 28% |
| Personal Lv30 | Focused Mind | +1 daily quest slot (6 instead of 5) |
| Rank C | Gatekeeper | +1 free re-roll per week |
| Rank A | Sovereign | Monthly rest days 3 → 4 |

`perks.js` exposes `activePerks(state)` and typed accessors —
`expBonusFor(state, categoryId)`, `penaltyMultiplier(state)`, `goldRate(state)`,
`streakCap(state)`, `dailyQuestCount(state)`. Callers never inspect the perk list
directly, so adding a perk touches one file.

## 6. Availability: unable days and rest days

Penalties are only fair if there is an honest way to say "not today." There are
two, and the distinction between them is what stops it becoming an undo button.

### Unable days — planned

Declared as an inclusive date range with an optional note. **Unlimited and free.**

**A range may only be declared for days that have not yet begun.** You cannot mark
today or any past day as unable. This single rule is what gives the mechanic its
integrity — without it, every failed day becomes retroactively excusable.

Future ranges can be edited or cancelled freely. Once a day has started, its
unable status is locked in both directions.

### Rest days — unplanned

A reserve of **3 per calendar month** (4 with the Sovereign perk), resetting on
the 1st. Unused days do not carry over.

A rest day may be applied to **today or yesterday only** — the grace window for
waking up sick or realizing at breakfast that yesterday fell apart. Applying one
to yesterday reverses that day's penalty: the EXP is refunded and the streak is
restored to its pre-failure value.

### Effects — identical for both

- No penalty is assessed for that day's quests.
- **The streak freezes.** It is neither incremented nor reset; it resumes at the
  same value on the next active day.
- Quests are still rolled and can still be completed for full EXP — being on
  vacation does not stop you earning if you get a run in.
- The day does not count toward `daysPerfect` or perfect-day achievements.
- Weekly quests are unaffected; a week containing unable days keeps its targets.

The Status screen shows the current period's remaining rest days and any upcoming
unable range.

## 7. Daily quests

**The roll.** On the first load of a new local day, the app rolls **5 quests**
(6 with the Focused Mind perk): one per category, plus wildcards from randomly
chosen categories. Templates are picked without repeating within a day.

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

**Re-rolls.** One free re-roll per week (two with Gatekeeper), resetting Monday,
plus purchasable re-rolls at **150 Gold**, capped at 3 held. A re-roll replaces
one incomplete daily quest with a different template from the same category.
Re-rolling a quest that already has progress is confirmed first, since the
progress is lost.

**Penalty resolution** runs when the app detects a new day, against the *previous*
active day's quest set. It is skipped entirely for unable days and rest days.

1. Each unfinished quest deducts
   `round(0.25 × questExp × penaltyMultiplier)` EXP from its category.
2. EXP **floors at 0 of the current level — de-leveling never happens.**
3. If anything was unfinished, `streak` resets to 0 (unless a monthly streak save
   from the Unbreakable perk is available, which is consumed automatically to
   preserve it) and a **penalty quest** is issued: a copy of the failed quest with
   the **highest EXP reward** (ties broken by category order), with `target × 1.5`
   and the normal EXP reward.
4. While a penalty quest is unresolved, **all Gold income is 0.** EXP still flows,
   so the player is never fully locked out.
5. Only one penalty quest exists at a time. A new failure replaces the old one.

If several days were missed at once, the penalty is applied **once** against the
most recent quest set, not compounded per missed day.

Clearing every quest in a day increments `streak` and `stats.daysPerfect`.

## 8. Weekly quests

Three quests rolled at the start of each local week (Monday). They fill the gap
between "today" and a months-long main quest.

- Targets are **5× the daily base**, then scaled by category level with the same
  0.06 coefficient.
- Rewards are **4× the daily base**, scaled with the same 0.04 coefficient.
- Progress accrues the same way as dailies, including auto-advance from logged
  time-mode activity.
- Unfinished weeklies deduct `round(0.25 × questExp × penaltyMultiplier)` at the
  week rollover. **They do not touch the daily streak and do not create a penalty
  quest** — one penalty-quest mechanic is enough.
- Re-rolls do not apply to weekly quests.

## 9. Gates

An optional random event. On each daily roll, if no gate is active, there is a
**12% chance** a gate opens.

```js
{ id, name, rank, tasks: [ { text, done } ], expiresAt, exp, gold }
```

A gate presents **3 linked tasks** within a **24-hour** window. Gate rank scales
with Hunter Rank, and the payout is roughly **3× a full day of dailies**.

Gates are pure upside: declining or letting one expire costs nothing — no EXP
loss, no streak effect, no penalty quest. An expired gate simply disappears.
Clearing all three tasks pays out and increments `stats.gatesCleared`.

No gate opens on an unable day or a rest day.

## 10. Main quests and boss fights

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
- **Defeat** — costs `round(0.25 × bossExp × penaltyMultiplier)` (floored, no
  de-level). `attempts` increments and the boss can be re-challenged. A win after
  any defeat pays **60% of the boss payout**; the main quest completion payout is
  unaffected and always pays in full. The reward does not decay further on
  repeated defeats.

Deadlines are advisory: an overdue main quest is flagged red in the UI but
carries no automatic penalty. Automatic punishment for a goal the player set
months ago is the kind of mechanic that makes people abandon the app.

## 11. Logging

### Focus timer

Select a category and an activity, press start, and the timer counts up. The
start timestamp is persisted, so a refresh or an accidental tab close does not
lose the session.

Stopping converts elapsed time into a normal log entry using the selected
intensity. Sessions under 60 seconds are discarded without an award.
`stats.longestFocusMin` tracks the record.

A restored session whose elapsed time exceeds **6 hours** is assumed to be a
forgotten timer: it is discarded with a notice rather than awarding EXP for a
session that never happened.

### Retroactive logging

The log form has a date field defaulting to today, accepting any date within the
**last 7 days**. Backdated entries are flagged `backdated: true` in the log.

**A backdated entry awards EXP normally but never advances a past daily quest and
never reverses a penalty that has already been assessed.** Rewriting resolved
history is what rest days are for; this is just for the workout you forgot to
record. Backdated entries do not contribute to streak calculations.

## 12. Shop

The player defines their own rewards and prices them in Gold — "one game night,
500g". Purchasing deducts Gold and appends to `shop.purchases` so cash-outs are
visible over time. Purchases are blocked when Gold is insufficient, and the
button states why rather than being disabled silently.

Re-roll tokens are a built-in shop item at 150 Gold, capped at 3 held.

## 13. Titles and achievements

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
| gate-runner | Gate Runner | Clear 5 gates |
| monarch | Monarch | Reach Rank S |
| century | Centurion | Log 100 activities |
| deep-work | Deep Diver | A single focus session ≥ 90 min |

## 14. Interface

Left rail navigation between six screens.

- **Status** — the hero window. Rank badge, player name, equipped title, streak
  counter, the four category EXP bars with level numbers, active perks, remaining
  rest days, and any upcoming unable range.
- **Quests** — today's dailies with progress controls and re-roll buttons, the
  weekly quest panel, the active gate panel with its countdown, and the penalty
  quest banner when one is active.
- **Journey** — main quests as cards with milestone checklists, deadlines, and
  boss fight panels.
- **Log** — activity entry form (date, category, activity, amount, intensity,
  note), the focus timer, and reverse-chronological history.
- **Shop** — Gold balance, reward items, re-roll tokens, purchase history.
- **Records** — achievements grid, title selection, the availability calendar
  (declare unable ranges, spend rest days), category/activity/template editors,
  settings, JSON export and import, and reset.

**Theme.** Near-black background (`#040d1a`), cyan-blue accents (`#3f9df5`),
angular bevelled panels with 1px borders, monospace type, uppercase bracketed
section headers. Level-ups interrupt with a full-screen `[ LEVEL UP ]` overlay
that dismisses on click or after 2.5s. Penalty notices use red (`#e24b4a`).

**System voice.** Notifications are written in the System's register — terse,
impersonal, bracketed. "You have received a daily quest." / "A gate has opened."
/ "Penalty applied. Gold income suspended." Toggleable in settings; turning it off
falls back to plain descriptive text.

**Sound.** Synthesized with WebAudio — no audio files, so the no-network
constraint holds. Three cues: a rising two-note chime on level-up, a short blip
on quest completion, a low descending tone on penalty. Muted via a settings
toggle, and never played on the first render after boot.

Motion is CSS-only and respects `prefers-reduced-motion`.

## 15. Error handling

| Situation | Behavior |
|---|---|
| Corrupt or unparseable save | Preserve the raw string at `rl_lvl_save_corrupt`, boot from defaults, show a persistent banner. Never silently wipe. |
| `localStorage` unavailable | Fall back to in-memory state and show a permanent warning urging JSON export before closing the tab. |
| Import of invalid JSON | Validate shape before applying. Reject with a specific message and leave existing state untouched. |
| Import from an older `version` | Run forward migrations; unknown newer versions are rejected with a message. |
| System clock moved backwards | If today is earlier than `lastActiveDate`, skip penalties entirely and just update the date. |
| Quest template deleted mid-day | Live quests keep their denormalized text and reward; they do not break. |
| Overlapping unable ranges | Merged on save into a single normalized range. |
| Unable range declared for today or a past date | Rejected at the form with an explanation pointing at rest days. |
| Rest day applied with an empty reserve | Rejected with the reset date stated. |
| Gate expiring while the tab is open | Reconciled on the next render tick, not only on reload. |
| WebAudio unavailable or blocked | Sound silently disabled; the rest of the app is unaffected. |

## 16. Testing

`tests.html` is a dependency-free runner: it loads the pure modules, executes
assertions, and renders a pass/fail table. Because the pure modules never touch
the DOM or storage, they are directly testable.

Coverage:

- `expToNext` at levels 1, 10, 25, 50
- `awardExp` single level-up, multi-level cascade, and exact-boundary award
- EXP loss floors at 0 of the current level and never de-levels
- The multiplier stack in the specified order, with perks additive inside the
  group and multiplicative against intensity and streak
- Streak bonus cap at +50%, and at +65% with Discipline active
- Perk resolution: thresholds fire exactly at the boundary level, and
  `activePerks` is a pure function of levels and rank
- Quest target and reward scaling at Lv1 and Lv20
- Penalty resolution: partial failure, total failure, and a fully cleared day
- Multi-day absence applies the penalty exactly once
- Unable days and rest days both suspend penalties and freeze the streak
- An unable range for today or a past date is rejected
- A rest day applied to yesterday refunds EXP and restores the streak
- Rest-day and re-roll reserves reset on the correct period boundary
- Weekly rollover deducts EXP without touching the daily streak
- Gates never open on unable or rest days, and expiry costs nothing
- Backdated entries award EXP but do not advance past quests or reverse penalties
- Rank thresholds at every boundary
- Gold suppression while a penalty quest is active, and the Merchant gold rate
- Achievement predicates fire once and are not re-awarded
- Import validation rejects malformed payloads without mutating state

Manual verification in a real browser covers the daily and weekly rollovers (by
overriding the date), the level-up overlay, sound cues, and an export/import
round-trip.

## 17. Out of scope

Deliberately excluded, easy to add later: EXP-over-time charts, the calendar
heatmap, STR/INT/VIT/WIS attribute points, the Balanced Growth cross-category
bonus, and the daily EXP soft cap. Also excluded: any server, account, sync, or
notification system.

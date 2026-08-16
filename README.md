# RL_LVL — Real Life Leveling

A Solo Leveling style progression tracker for real life. Four categories earn EXP
from what you actually do, daily quests are rolled for you and penalize failure,
and long main quests end in boss fights.

## Getting it on your phone

The app installs to a phone home screen as a PWA — its own icon, opens
fullscreen with no browser bars, and works offline once loaded.

### Same Wi-Fi, no accounts, right now

Double-click **`Start RL_LVL (phone).bat`** on the laptop. It prints an address
like `http://192.168.1.22:8777` — type that into your phone's browser. Windows
may ask to allow Python through the firewall the first time; say yes for
private networks or the phone cannot reach it.

Keep the console window open while you use it. The laptop has to be awake and
on the same network, so this is for trying it out rather than daily use.

### Properly, from anywhere: GitHub Pages

Free, permanent, HTTPS — which the offline support needs.

1. Make a new repository at **github.com/new**. Public is fine; your progress
   lives in the browser, not in the repo.
2. Push this folder to it:

```bash
git remote add origin https://github.com/YOUR-USERNAME/RL_LVL.git
git push -u origin main
```

3. In the repo, go to **Settings → Pages**, set Source to *Deploy from a
   branch*, branch `main`, folder `/ (root)`, and Save.
4. Wait about a minute, then open `https://YOUR-USERNAME.github.io/RL_LVL/`
   on your phone.

### Install it

- **Android / Chrome** — menu (⋮) → *Add to Home screen* → *Install*.
- **iPhone / Safari** — Share → *Add to Home Screen*. Safari only; Chrome on
  iOS cannot install PWAs.

### Moving a character between devices

Progress is stored per-browser, so **your phone starts a separate save**. There
is no server and no account, by design.

To move one across: **Records → Save data → Copy save** on one device,
**Paste save** on the other.

An import that would set you back is **refused until you confirm**, and it tells
you exactly what you would lose — *"lifetime EXP drops 4790 → 1597, log loses 54
entries"*. So a stale phone save cannot quietly overwrite weeks of laptop
progress. An import that is clearly ahead goes straight through; an identical
one does nothing. And it is undoable either way.

The check compares lifetime EXP first, since that only ever goes up, then log
length and last-active date.

Running both devices as live saves will still diverge — the guard makes that
safe to notice, not impossible to do.

## Opening it

Double-click **`Start RL_LVL.bat`**. It serves the app with caching switched
off and opens your browser on a fresh copy, which is the reliable way in — a
plain `index.html` can be served to you from the browser cache and quietly show
you an older version. Keep the console window open while you use it.

You can still double-click **`index.html`** directly if you prefer; just be
aware that if a screen you expect is missing, that is why. The **Dev** tab
shows a Build stamp so you can tell.

To get a shortcut: right-click `index.html` → Send to → Desktop (create shortcut).

**If your progress does not survive closing the browser**, some setups restrict
storage for pages opened directly from disk. In that case use
**`Start RL_LVL.bat`** instead — it serves the folder locally and opens the same
app. Leave the black console window open while you use it.

Keep the whole folder together when you move it. `index.html` needs `css/` and
`js/` beside it.

## While you are still calibrating it

Everything for that lives on the **Dev** tab, last in the nav. It opens with a
read-only inspector — rank, total level, streak, perks unlocked, records
unsealed, save size, schema version, undo depth — then the tools:

- **Pause the System.** Nothing can be lost: no penalties, no streak breaks, no
  gates. Quests still roll and still pay out. A gold banner sits on every screen
  and the Dev tab carries a `II` badge, so you cannot forget it is on.
- **Clear punishment.** Undoes a penalty that already landed: drops the penalty
  quest, hands back the EXP it took, restores the streak. The panel states what
  is owed before you press it.
- **Skip days.** Runs the real rollover rather than faking it — yesterday
  resolves, penalties land, today rolls fresh, the week and any gate are
  checked. It moves the save's idea of when it last saw you, not your clock.
- **Re-roll today** and **Open a gate**, for testing content without waiting for
  a 12% random roll.
- **Grant EXP**, and set your **streak** and **gold** directly.

Everything there is undoable. Be aware that granting EXP raises your total
level, which unseals lore records — so EXP you hand yourself spends part of the
story.

## Categories

Four ship by default: **Physical, Academic, Personal, Minecraft PvP**.

Add, remove, and edit categories and their activities in Records → Categories.
Removing one deletes its level, EXP, and sections; your log history is kept.
Perks and achievements tied to a removed category disappear rather than sitting
locked forever, so nothing is left dangling.

Hunter Rank is the sum of category levels, so running three categories instead
of four means a slower climb to each rank. That is the honest trade for a
narrower focus.

## Sections

A category can be split into the things you actually work on — Math and Science
under Academic, Lifting and Running under Physical. Add them from the Status
screen.

A section keeps **its own level and EXP**. Logging 45 minutes to Math credits
both Math and Academic, so a section is a second view of the same work rather
than a competitor for it. Miss a section quest and both tracks pay the penalty.

**This is a rollup, not double-dipping.** An attribute's EXP always equals the
sum of everything logged under it — its sections plus any un-sectioned work.
Nothing is inflated; the same effort is simply counted in two groupings, the way
a subtotal sits inside a total.

Because the level curve compounds, an attribute's *level* is not the sum of its
section levels. Two sections at LV10 are 3,506 EXP between them, which puts the
parent at LV14 — not LV20. That is expected: the parent measures total effort,
a section measures focused effort.

Under each attribute with sections, a **balance bar** shows how its EXP splits —
so you can see one section running away from another at a glance, without the
level maths punishing you for adding a section in the first place.

Hunter Rank is derived from top-level attributes only, so adding sections can
never inflate your rank.

Sections can be frozen individually, and a frozen parent freezes all of its
sections. Point a custom quest template at a section to make it a section quest.

## Create

One screen for authoring everything: main quests, and the templates your daily
and weekly quests are rolled from. It opens with a guide on **how much a quest
should be worth**, anchored to the app's real economy — most time activities pay
about 1 EXP a minute, so a quest is worth roughly the minutes of focused effort
it costs.

The part worth internalising: pay **more** for what you dread and **less** for
what you'd do anyway. The number isn't a description of the task, it's a bribe.
Whatever you overpay for is what you'll end up doing.

## Trends

Reads your log back. Last seven days against the seven before it, your best day,
how many days you were actually active, EXP per week stacked by attribute over a
window you choose, and each attribute's share of everything you have logged
alongside **when you last touched it**.

That last column is the point. A tracker is good at showing what you did and bad
at showing what you stopped doing — an attribute sitting at nine days of silence
is the thing worth seeing.

The same signal appears on **Status** under *Today*: what you have earned, what
is still open, and a **Gone quiet** row for anything untouched for a week.
Frozen attributes never appear there; silence from those is deliberate.

## Searching the log

The Log screen filters by text, attribute, and date range, with running totals
for whatever you filtered to, and an **Export CSV** button that exports the
filtered set — so "how much did I actually study in September" is one filter
away.

## The Threshold Program

There is a story buried in this thing, and it does not come out willingly.

**Records** unseal as your **total level** rises — the first on your very first
level-up, then steadily further apart, twenty-four in all. When one unseals it
interrupts you and you read it, then it lives in the **Archive** screen.

They are written as recovered fragments: session logs, notes from an institute
that no longer exists, pages from the holder who used this before you. Each one
answers a question you had and hands you two you didn't.

There is no ending. That is deliberate, and record 024 says so.

## The tier ladder

Sections under **Minecraft PvP** do not use numeric levels. They use the
community ladder:

`LT5 · MT5 · HT5 · LT4 · MT4 · HT4 · LT3 · MT3 · HT3 · LT2 · HT2 · LT1 · HT1`

Thirteen rungs, and note that tiers 2 and 1 have no mid rung — that is the
community's convention, not an oversight.

Sections of Minecraft PvP come in two kinds, chosen when you create one:

Creating a kit gives you a **gamemode** dropdown — Crystal, Sword, Axe, Mace,
SMP, DiaSMP, Vanilla, UHC, Pot, NethPot, Elytra, Bedwars, or a custom name —
alongside the **starting tier** and TR.

- A **kit** — Crystal, Sword, Axe. Holds no EXP. It is two things you set
  yourself: the tier you hold and a **TR from 1 to 100**. No progress bar
  creeping toward the next rung, because that is not how tiers work; the bar
  shows your TR.
- A **practice** section — training that is not a rank. An ordinary level track
  with EXP, exactly like a section under any other attribute.

The `⇄` button on a section converts it between the two. Converting starts the
new track from scratch, since there is no honest conversion between EXP and rank.

**The attribute is the practice track.** Minecraft PvP's level is the work you
put in — training, matches, aim, VOD review — plus every rung you climb.

**Starting tier is free; climbing pays.** Set the tier you actually hold when you
create the section and it costs nothing. Every rung you then climb **past your
peak** pays EXP into the attribute.

**The award scales to the tier you started at.** The climb ahead of you is worth
9,000 EXP wherever you join the ladder, split evenly across the rungs you have
left — so a rung is worth roughly a rung, not whatever the raw gap happens to be.
Each section shows its own rate next to it.

| Start | Rungs left | Per rung |
|---|---|---|
| LT5 | 12 | 750 |
| HT4 | 7 | 1,286 |
| LT2 | 3 | 3,000 |
| LT1 | 1 | 9,000 |

Without this an LT2 starter would be handed 12,000 EXP for one promotion — the
raw gaps run from 400 at the bottom of the ladder to 25,000 at the top — and a
single click would outrun everything else in the app. A full climb is now about
LV21 on the attribute, so logged practice stays the bulk of it.

Drop back down and nothing is taken; your peak stands, and re-climbing ground you
were already paid for pays nothing. Only new height earns.

The attribute itself still uses numeric levels, because Hunter Rank and the
perks are built on them. Only its sections are tiered. Any attribute can be
switched to the ladder by setting `scale: 'tier'` in `js/state.js`.

## Calendar

Its own screen. Every day is coloured by what happened: green for all quests
cleared, blue for partly cleared, red for missed, gold for a rest day, cyan for
an unable day. Click any day to see what you logged and how the day resolved.

The calendar is also where you manage availability. Click a future day to mark it
unable; click today or yesterday to spend a rest day.

## Frozen categories

**Academic starts frozen**, because school has not started. A frozen category
rolls no quests, takes no penalties, and cannot break your streak — but it keeps
the levels you earned, and you can still log to it if you study over summer.

Unfreeze it from the Status screen when term begins. It adds a quest for the
current day immediately rather than making you wait for midnight.

## How it works

**EXP** comes from two places: logging what you did, and clearing quests.
Logged EXP is `rate × amount × intensity × perks × streak bonus`. Gold is 20% of
EXP earned (28% with the Merchant perk).

Every category starts at **LV 0** and needs 100 EXP to reach LV 1.

**Daily quests** roll fresh each day — one per unfrozen category plus a wildcard,
with targets that scale as you level. Each one states exactly what counts, so
there is never a question of whether something qualifies. Leaving one unfinished
costs 25% of its reward, breaks your streak, and issues a penalty quest that
suspends Gold income until cleared. You never de-level.

**Quests are grouped by category** into collapsible panels, each showing its own
cleared count and progress bar. Click a header to fold a group away; the state
sticks between sessions, and the daily and weekly panels fold independently.

Order them however you like:

- **Arrows on a quest** move it within its own category. This lasts the day.
- **Arrows on a category header** move the whole group — and because groups
  follow category order, this reorders the category everywhere, including the
  Status bars. This sticks permanently.
- **The Order dropdown** switches to automatic sorting: unfinished first,
  biggest reward first, or smallest first. Manual arrows hide while an automatic
  sort is active; switch back to *My order* to hand-arrange again.

**Upkeep habits** — brushing your teeth and showering are issued **every single
day** rather than entering the random draw. A habit you only sometimes get asked
about is not a habit. They are cheap (15–20 EXP) and cannot be re-rolled, and
they sit outside the five drawn quests so they never crowd them out. Clear both
every day to work toward the Immaculate title.

**Write your own quests** in Records → Quest templates. Set the text, category,
target, unit, reward, and whether it appears in the daily pool, the weekly pool,
or both. You can also switch off any built-in you never want to see. Weekly
versions default to 5× the target and 4× the reward.

**Unable days vs rest days.** Unable days are planned — click a future day on the
Calendar before you travel, unlimited and free. Rest days are unplanned — three a
month, usable on today or yesterday. Spending one on yesterday refunds the EXP
and restores your streak. Both freeze the streak rather than resetting it.

Unable days must be declared *before* the day starts. That is deliberate: if you
could mark a day unable after the fact, the penalties would mean nothing.

**Main quests** are yours to write, on the Journey screen. Give one milestones
with their own EXP, an optional deadline, and optionally a boss fight to finish
it. Losing a boss costs 25% of its EXP; winning after a loss pays 60% of the boss
reward, but the quest completion payout is always full.

**Gates** open at random, about one day in eight. Three linked tasks, 24 hours,
a large payout. Ignoring one costs nothing.

**Perks** unlock automatically at Lv10/20/30 in each category and at Ranks C and
A. They are derived from your levels, so they can never fall out of sync.

## Undo

There is an **Undo** button in the header, and **Ctrl+Z**. It reverses the last
thing you did — a misclicked quest clear, a tier change, a purchase, a wipe —
and it goes back up to 25 steps.

It works by snapshotting the whole save before each action rather than by
reversing each one by hand. Logging a single activity can award attribute EXP,
section EXP and Gold, auto-advance two quests, pay their rewards, unseal a
record and unlock a title; an inverse that got one of those subtly wrong would
corrupt your save quietly. The stack lives in memory, so undo covers the session
you are in and does not survive a reload.

## Fixing the log

Every entry in your history has an editable amount and a delete button.
Correcting an amount scales its EXP and Gold by the same ratio, so whatever
multipliers applied on the day survive.

Corrections come off **in full, levels included** — that EXP was never earned, so
it can take a level back. This is deliberately different from a penalty, which
stops at the floor of your current level and never de-levels you.

## Backups

The save is rotated into one of three slots once a day, taken **before** the
daily rollover runs, so a bad day of penalties is always one restore away.
Restore them from Records; restoring is itself undoable. A save that fails
validation is refused, so a corrupt state cannot displace a good backup.

Backups live in the same browser storage as the save, so they protect you from
bad days and misclicks, not from clearing your browser data. Export still does
that job.

## Saving

The app writes to storage **every second**, plus immediately when you close or
switch away from the tab. It compares against the last write, so it only actually
saves when something changed. Closing the browser will not cost you progress.

That said, storage lives in your browser and can be wiped by a reset or a privacy
cleanup. Go to **Records → Export save** now and then and keep a copy somewhere.
Import pastes it back.

## Tuning it

Everything is plain files you can edit.

| Want to change | File |
|---|---|
| How fast levels get harder | `js/engine.js` — `BASE` and `GROWTH` |
| Perk effects and thresholds | `js/perks.js` — `DEFS` |
| Quest wording, targets, rewards | Records → Quest templates, or `js/quests.js` — `TEMPLATES` |
| Autosave interval | `js/app.js` — `startAutosave` |
| Penalty severity, gate odds | `js/quests.js` — `resolveDay`, `GATE_CHANCE` |
| Categories, activities, EXP rates | Records → Categories, or `js/state.js` — `defaults()` |
| Achievements | `js/awards.js` — `DEFS` |
| The lore, and when it unseals | `js/lore.js` — `ENTRIES`, the `at` field |
| Tier names | `js/tiers.js` — `TIERS` |
| What a full tier climb is worth | `js/tiers.js` — `PROMOTION_BUDGET` |
| Colors and layout | `css/system.css` |
| The home-screen icon | `tools/make_icons.py`, then re-run it |
| Offline file list | `sw.js` — bump `CACHE` after any change |
| Screen markup | `js/screens.js` |

## Tests

Open **`tests.html`** in the same browser. It runs 610 assertions against the
logic modules and prints `PASS n / FAIL n`. Run it after any edit to the files
above — it will catch a mistuned curve or a broken penalty rule immediately.

If an edit throws part-way through, the summary says **SUITE ABORTED** and turns
red rather than cheerfully reporting zero failures on a half-finished run. Check
the browser console for the exception.

If you are editing and re-testing repeatedly, browsers will happily serve you a
cached copy of a file you just changed. `devserver.py` exists for that reason —
it is `python -m http.server` with caching switched off. Run it with
`python devserver.py 8777` and open `http://localhost:8777/tests.html`. You do
not need it to use the app.

## The app looks out of date

If a screen you expect is missing after an update, you are being served a
cached copy. The **Dev** tab shows a **Build** stamp — if it is not the current
one, that is what happened.

Two fixes, either works:

- **Records → Save data → Force refresh.** Throws away the offline copy and
  reloads from source. Your save is not touched.
- **Ctrl+Shift+R** (Cmd+Shift+R on a Mac).

The service worker is network-first, so this should not happen while you are
online — it fetches the current files and only falls back to the cache when the
network fails. It was cache-first once, which trapped an installed device on old
code until the cache version was bumped by hand. That was a mistake.

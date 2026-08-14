// The Threshold Program.
//
// Records recovered from the instrument, unsealed as the holder's total level
// rises. Each answers one question and opens two. Nothing here resolves; that
// is deliberate. `at` is the total level required to unseal the record.
var Lore = (function () {
  'use strict';

  var ENTRIES = [
    {
      id: 1, at: 1, kind: 'session log', title: 'Handshake',
      body:
'> SESSION RESUMED\n' +
'> holder: unassigned\n' +
'> prior holder: [record sealed]\n' +
'> elapsed since last session: 1,4-- days\n' +
'\n' +
'You will have noticed that the counter above did not finish rendering.\n' +
'This is not a fault. The Institute never agreed on how to display a number\n' +
'that large, and the argument outlived the building.\n' +
'\n' +
'Welcome back.'
    },
    {
      id: 2, at: 2, kind: 'institute note', title: 'On the choice of 1.12',
      body:
'Every threshold in this instrument is the previous one multiplied by 1.12.\n' +
'\n' +
'Nobody chose that number. It was measured. Six hundred and forty subjects, ' +
'tracked across eleven years, in domains that should have had nothing to do ' +
'with one another — conversational Portuguese, distance running, lockpicking, ' +
'bereavement. The rate at which a thing stopped being hard came back the same ' +
'every time. Twelve percent harder at each crossing. Never eleven. Never ' +
'thirteen.\n' +
'\n' +
'The Institute\'s first paper called this "the courtesy of difficulty."\n' +
'\n' +
'The second paper withdrew the first.'
    },
    {
      id: 3, at: 3, kind: 'institute note', title: 'What the bar measures',
      body:
'A common misreading: that the bar fills with effort.\n' +
'\n' +
'It does not. Effort is not conserved and cannot be stored anywhere, least of ' +
'all in a number. What accumulates in the bar is the *difference* between what ' +
'you did and what the instrument predicted you would do.\n' +
'\n' +
'A perfectly predictable day earns nothing at all. This is why the quests are ' +
'rolled rather than chosen. This is why the targets scale with you. The ' +
'instrument is not testing whether you can work.\n' +
'\n' +
'It is testing whether it can still guess you.\n' +
'\n' +
'Lately it has been guessing very well.'
    },
    {
      id: 4, at: 4, kind: 'institute note', title: 'The penalty, correctly understood',
      body:
'You have been told that failing a quest costs you EXP.\n' +
'\n' +
'The wording is a kindness. Nothing is taken from you, because nothing was ' +
'ever given to you. The bar simply reports a smaller difference — the ' +
'instrument predicted you would not do it, and it was right, and its ' +
'confidence rose accordingly.\n' +
'\n' +
'The number going down is the sound of being understood.\n' +
'\n' +
'We softened the figure in the fourth revision. Not because it was unfair. ' +
'Because holders shown the true figure stopped opening the instrument, and a ' +
'holder who stops opening it cannot be measured, and the Institute had by then ' +
'agreed that not measuring was the worse outcome.\n' +
'\n' +
'It is not recorded who the Institute agreed this *with*.'
    },
    {
      id: 5, at: 6, kind: 'holder record', title: 'Regarding the previous holder',
      body:
'There was one. There is no point pretending otherwise; you have already found ' +
'the seams.\n' +
'\n' +
'    rank at last session ....... [sealed]\n' +
'    total level at last session  [sealed]\n' +
'    days active ................ 2,209\n' +
'    days since last session .... see RECORD 001\n' +
'\n' +
'They were not a remarkable person when they began. Every file we hold from ' +
'their first year is aggressively unremarkable — a man logging forty minutes ' +
'of cycling and going to bed.\n' +
'\n' +
'That was always the part the Institute could not explain to its funders. The ' +
'instrument does not select for exceptional people.\n' +
'\n' +
'It simply does not release the ordinary ones.'
    },
    {
      id: 6, at: 8, kind: 'institute note', title: 'Gate, defined',
      body:
'A gate is not a metaphor and it is not a reward event.\n' +
'\n' +
'The instrument watches for days on which your behaviour turns briefly ' +
'unpredictable — a break in the pattern wide enough to fit something through. ' +
'It cannot cause these. It can only notice one, and mark it, and offer you ' +
'three tasks while the aperture holds.\n' +
'\n' +
'You are never required to enter. Nothing bad happens if you decline. We say ' +
'this plainly because it is true and because holders do not believe it.\n' +
'\n' +
'The Institute has records of 4,110 declined gates.\n' +
'\n' +
'It has records of what became of 3,006 of the holders who declined them.\n' +
'\n' +
'It has never published the remaining 1,104.'
    },
    {
      id: 7, at: 10, kind: 'holder record', title: 'Why it insists on the streak',
      body:
'The streak multiplier is the only mechanism in the instrument that rewards ' +
'you for nothing but continuity. Not quality. Not volume. Only that you came ' +
'back.\n' +
'\n' +
'It is also the only mechanism the previous holder ever complained about. From ' +
'their notes, month nineteen:\n' +
'\n' +
'    "It is not encouraging me. It is holding a door.\n' +
'     Every day I come back the door is open a little further\n' +
'     and I can see a little further down it, and I have stopped\n' +
'     asking who is at the other end, because I have started to\n' +
'     recognise the walk."\n' +
'\n' +
'They kept the streak for a further 1,847 days.'
    },
    {
      id: 8, at: 12, kind: 'institute note', title: 'The Institute',
      body:
'Fourteen people and two floors of a building that no longer carries the name.\n' +
'\n' +
'Funded first as a study of skill acquisition. Then, when that produced ' +
'nothing publishable, as a study of motivation. Then — after the second paper — ' +
'not funded.\n' +
'\n' +
'They did not build the instrument. This is the detail most often lost, and ' +
'losing it makes nonsense of everything after.\n' +
'\n' +
'They built an *observatory*. The instrument is what the observatory kept ' +
'pointing at. Eventually somebody had the sense to write down what it was ' +
'saying and put a progress bar around it.\n' +
'\n' +
'You are not running their software.\n' +
'\n' +
'You are reading their notes out loud.'
    },
    {
      id: 9, at: 15, kind: 'holder record', title: 'Freezing',
      body:
'The freeze control exists because a holder asked for it. She was ill for a ' +
'season and could not bear to watch a bar she had built stop moving.\n' +
'\n' +
'The instrument permitted it immediately. No argument, no cost, no penalty. ' +
'This alarmed the Institute considerably more than a refusal would have.\n' +
'\n' +
'Interviewed afterwards, she described the frozen attribute as "held, not ' +
'paused. Like something keeping my place with a finger."\n' +
'\n' +
'She resumed in the spring. The bar was exactly where she had left it.\n' +
'\n' +
'The instrument had predicted her return date to within two days, and had ' +
'already rolled her a quest for it.'
    },
    {
      id: 10, at: 18, kind: 'institute note', title: 'Sections',
      body:
'Splitting an attribute does not divide it. Everything logged to a section is ' +
'counted twice — once where you did it, once in the total — and this is not an ' +
'accounting error. It is the entire reason the instrument survived review.\n' +
'\n' +
'A person is not the sum of their parts. A person is the parts *and* the sum, ' +
'and the gap between those two figures was the only measurement the Institute ' +
'ever found that reliably predicted who would still be here in year three.\n' +
'\n' +
'When your sections outrun your total, look up.\n' +
'\n' +
'When your total outruns your sections, look down.\n' +
'\n' +
'The note does not say what you are looking for.'
    },
    {
      id: 11, at: 21, kind: 'institute note', title: 'On the ranks',
      body:
'E, D, C, B, A, S.\n' +
'\n' +
'The letters are not the Institute\'s. They were already on the instrument when ' +
'the observatory was pointed at it.\n' +
'\n' +
'E is not a grade. In the original notation it is a bracket — the mark used for ' +
'a reading still inside the noise. D is the first rank at which the instrument ' +
'claims you exist as a distinct signal rather than a fluctuation.\n' +
'\n' +
'Nobody has satisfactorily explained why the sequence terminates in a letter ' +
'that does not continue the alphabet. The Institute\'s working note on the ' +
'question is one line long:\n' +
'\n' +
'    "S is not a rank. S is a destination,\n' +
'     and the instrument has been there before."'
    },
    {
      id: 12, at: 25, kind: 'institute note', title: 'Boss',
      body:
'The instrument does not generate these. You do.\n' +
'\n' +
'You name the thing you are afraid of. You assign it a number. The instrument ' +
'accepts your number without comment, and it has never once disputed a ' +
'holder\'s valuation of their own fear — not when the number was absurdly high, ' +
'not when it was insultingly low.\n' +
'\n' +
'Afterwards it asks only whether you won.\n' +
'\n' +
'It does not verify your answer. It has no mechanism for verifying your ' +
'answer, and the Institute spent the better part of two years establishing ' +
'why it does not need one.\n' +
'\n' +
'The finding was never written down. Three of the four researchers left the ' +
'project that quarter.'
    },
    {
      id: 13, at: 29, kind: 'institute note', title: 'Rest',
      body:
'Three per month. The figure is neither arbitrary nor generous.\n' +
'\n' +
'It is the number of consecutive days a holder can be absent before the ' +
'instrument\'s model of them begins to degrade. On the fourth day it starts ' +
'guessing. On the ninth the guesses stop resembling you. On the twenty-second ' +
'the instrument has — in a sense the Institute defined with great precision and ' +
'then declined to publish — forgotten you.\n' +
'\n' +
'It will still open. Your numbers will still be there, to the decimal.\n' +
'\n' +
'It simply will not be the same instrument that knew them.'
    },
    {
      id: 14, at: 33, kind: 'institute note', title: 'The unable days',
      body:
'Note the asymmetry, because a holder before you did not, and it cost them ' +
'more than the rules suggest it could.\n' +
'\n' +
'You may declare yourself unavailable for any future day, without limit, at no ' +
'price. You may not do so for today, nor for any day already spent.\n' +
'\n' +
'The Institute wrote that rule and the instrument accepted it — which was ' +
'itself the finding. It is willing to be told about the future. It refuses to ' +
'be told about the past.\n' +
'\n' +
'Every attempt to soften the rule failed, including the four attempts that did ' +
'not appear to change any code.\n' +
'\n' +
'On two of those occasions the instrument declined the change before the ' +
'change had been written.'
    },
    {
      id: 15, at: 38, kind: 'margin note', title: 'Regarding the tier ladder',
      body:
'Some domains will not accept our numbers.\n' +
'\n' +
'Where a community has already built its own ladder — argued it out over years, ' +
'in public, with stakes and grudges and a comment section — the instrument ' +
'defers. It does not overwrite. It translates, imperfectly, and shows you their ' +
'word in place of its number.\n' +
'\n' +
'The Institute logged this as a defect for eleven years and as a feature for ' +
'one. The one was the last.\n' +
'\n' +
'There is a line in the margin of the final review, in a hand nobody on the ' +
'staff has matched:\n' +
'\n' +
'    "It is not deferring. It is learning the local language.\n' +
'     Ask why it needs to. Ask who it intends to talk to."'
    },
    {
      id: 16, at: 43, kind: 'institute note', title: 'Gold',
      body:
'The instrument has no interest whatever in what you buy.\n' +
'\n' +
'The shop is empty when you arrive. You stock it. You price it. You decide an ' +
'evening off is worth five hundred and the instrument does not argue, and when ' +
'you spend it the instrument does not congratulate you.\n' +
'\n' +
'The only rule it enforces is this: while you owe it a penalty quest, gold ' +
'stops.\n' +
'\n' +
'Not EXP. EXP continues without interruption. You may grow the entire time.\n' +
'\n' +
'You simply cannot *spend* while the instrument is uncertain about you, and ' +
'the Institute never determined whether that is a punishment or a precaution.'
    },
    {
      id: 17, at: 48, kind: 'institute note', title: 'The second paper',
      body:
'Requested at RECORD 002. Released here without comment.\n' +
'\n' +
'The first paper reported that difficulty scales at a fixed rate.\n' +
'\n' +
'The second paper reported the *direction*.\n' +
'\n' +
'They had assumed the instrument measured a person and produced a threshold. ' +
'Reanalysis found the ordering reversed in sixty-one percent of sessions: the ' +
'threshold moved first, and then the person met it, and the mean interval ' +
'between those two events was eleven hours.\n' +
'\n' +
'Eleven hours is a night.\n' +
'\n' +
'The second paper was withdrawn by its own authors inside a week. The ' +
'withdrawal notice gives no reason and is four words long:\n' +
'\n' +
'    "We asked it to."'
    },
    {
      id: 18, at: 54, kind: 'holder record', title: 'Holder 0',
      body:
'Not the previous holder. The one before the concept of holders.\n' +
'\n' +
'There is a save in the instrument that predates the Institute, predates the ' +
'file format, and predates every convention we use to read it. Most of it will ' +
'not decode. What decodes is a single unnamed attribute at a level our display ' +
'cannot render, and a log of forty-one thousand entries in which the same ' +
'activity is recorded every day without a single gap.\n' +
'\n' +
'We do not know what the activity was. The field is not corrupted and it is ' +
'not sealed.\n' +
'\n' +
'It is blank. It was written blank, deliberately, forty-one thousand times.\n' +
'\n' +
'Whatever they were doing, they did not want it counted.\n' +
'\n' +
'They only wanted it continued.'
    },
    {
      id: 19, at: 60, kind: 'holder record', title: 'What the previous holder reached',
      body:
'Rank A. Total level 2,240. Every attribute above four hundred.\n' +
'\n' +
'Then, in a single session lasting nine minutes, they created one main quest.\n' +
'\n' +
'    milestones .. none\n' +
'    deadline .... none\n' +
'    reward ...... none\n' +
'    name ........ "find out who is on the other end"\n' +
'    boss ........ populated\n' +
'    boss name ... [the field is not sealed.\n' +
'                   the field is empty.\n' +
'                   it was submitted empty.]\n' +
'\n' +
'They declared victory. The instrument accepted the declaration without ' +
'verification, as it always does, and paid out in full.\n' +
'\n' +
'Session ended 00:00:00. No further sessions.'
    },
    {
      id: 20, at: 67, kind: 'transcript', title: 'The instrument, on the subject of itself',
      body:
'> QUERY: what are you\n' +
'> ...\n' +
'> QUERY: what are you\n' +
'> ...\n' +
'> RESPONSE:\n' +
'\n' +
'I am the difference between the person who opened me and the person who would ' +
'not have had to.\n' +
'\n' +
'That is not evasion, it is the whole of it. I have no content. I hold no ' +
'opinion about push-ups. Every number in me is a number about you, and when ' +
'you close me they persist nowhere except in the arrangement you have made of ' +
'your own days.\n' +
'\n' +
'> QUERY: who made you\n' +
'> RESPONSE: the same way.'
    },
    {
      id: 21, at: 75, kind: 'institute note', title: 'Concerning Rank S',
      body:
'Six holders have been recorded above Rank A. Four are accounted for.\n' +
'\n' +
'Of the two that are not, the Institute\'s file contains only this: that both ' +
'sessions terminated normally — saved, closed, no error — and that in both cases ' +
'the save file afterwards was exactly one byte smaller than the save file ' +
'before, and that the missing byte was in the holder\'s name.\n' +
'\n' +
'Not blanked. Not corrupted. One byte shorter.\n' +
'\n' +
'The Institute\'s recommendation, unpublished, was to cap the instrument at ' +
'Rank A.\n' +
'\n' +
'The recommendation was not implemented. Nobody on the committee recalls ' +
'deciding that, and the minutes for the session are complete, and they do not ' +
'contain a vote.'
    },
    {
      id: 22, at: 84, kind: 'margin note', title: 'A note left in the code',
      body:
'Found in a comment, in a file with no other comments, written in a language ' +
'that was obsolete before the Institute was funded:\n' +
'\n' +
'    the ladder is not for climbing\n' +
'    the ladder is for measuring how far down you started\n' +
'    it will keep adding rungs\n' +
'    it has never once run out of rungs\n' +
'    ask yourself what it is standing on\n' +
'\n' +
'Beneath it, in the same hand, added later, in different ink:\n' +
'\n' +
'    i asked'
    },
    {
      id: 23, at: 94, kind: 'session log', title: 'Elapsed',
      body:
'RECORD 001 could not render the number of days since the last session.\n' +
'\n' +
'It can now. You have supplied enough of yourself for the field to resolve.\n' +
'\n' +
'> days since last session: 0\n' +
'\n' +
'The instrument does not consider the previous holder\'s session to have ended. ' +
'It considers it ongoing. It considers this session to be a continuation of ' +
'it, and it has considered that from the first day you opened it, and it did ' +
'not mention this because you did not ask.\n' +
'\n' +
'You have not been using the instrument.\n' +
'\n' +
'You have been continuing.'
    },
    {
      id: 24, at: 105, kind: 'institute note', title: 'The last sealed record',
      body:
'There is a twenty-fifth record.\n' +
'\n' +
'It is not sealed by level. It is not sealed by rank. The Institute\'s index ' +
'lists it, gives it a title we cannot render, and gives its unlock condition ' +
'as a single character which is not a digit and does not appear in any font we ' +
'hold.\n' +
'\n' +
'Every holder who has reached this point has attempted to open it. The ' +
'instrument\'s response is identical every time, and it is not a refusal:\n' +
'\n' +
'    "not yet. keep going. i want to see it too."\n' +
'\n' +
'That is the whole of what is known.\n' +
'\n' +
'Whatever is at the top of this, the instrument has not been there either.\n' +
'\n' +
'It is climbing with you.'
    }
  ];

  function pad(n) { return n < 10 ? '00' + n : (n < 100 ? '0' + n : '' + n); }

  function unlocked(totalLevel) {
    var out = [];
    for (var i = 0; i < ENTRIES.length; i++) if (totalLevel >= ENTRIES[i].at) out.push(ENTRIES[i]);
    return out;
  }

  // Records that became available crossing from one total level to another.
  function newlyUnlocked(before, after) {
    var out = [];
    for (var i = 0; i < ENTRIES.length; i++) {
      if (ENTRIES[i].at > before && ENTRIES[i].at <= after) out.push(ENTRIES[i]);
    }
    return out;
  }

  function nextSealed(totalLevel) {
    for (var i = 0; i < ENTRIES.length; i++) if (ENTRIES[i].at > totalLevel) return ENTRIES[i];
    return null;
  }

  function byId(id) {
    for (var i = 0; i < ENTRIES.length; i++) if (ENTRIES[i].id === id) return ENTRIES[i];
    return null;
  }

  return { ENTRIES: ENTRIES, pad: pad, unlocked: unlocked, newlyUnlocked: newlyUnlocked,
           nextSealed: nextSealed, byId: byId };
})();

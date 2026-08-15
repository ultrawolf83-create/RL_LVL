// Undo, by snapshot.
//
// Every action that can change progress pushes a copy of the whole state
// before it runs, and undo restores one. Hand-written inverses were the
// alternative and they are a trap: logging one activity can award attribute
// EXP, section EXP, gold, auto-advance two quests, pay their rewards, unseal a
// record and unlock a title. An inverse that is subtly wrong is worse than no
// undo, because it corrupts quietly.
//
// The stack lives in memory only. Undo covers the session you are in; it is not
// a version history, and it deliberately does not survive a reload.
var History = (function () {
  'use strict';

  var LIMIT = 25;
  var stack = [];

  function push(state, label) {
    var json;
    try { json = JSON.stringify(state); } catch (e) { return false; }
    // An action that changed nothing should not consume an undo slot.
    if (stack.length && stack[stack.length - 1].json === json) return false;
    stack.push({ json: json, label: label || 'that' });
    while (stack.length > LIMIT) stack.shift();
    return true;
  }

  function undo() {
    if (!stack.length) return null;
    var top = stack.pop();
    try { return { state: JSON.parse(top.json), label: top.label }; }
    catch (e) { return null; }
  }

  function canUndo() { return stack.length > 0; }
  function peekLabel() { return stack.length ? stack[stack.length - 1].label : null; }
  function depth() { return stack.length; }
  function clear() { stack = []; }

  return { LIMIT: LIMIT, push: push, undo: undo, canUndo: canUndo,
           peekLabel: peekLabel, depth: depth, clear: clear };
})();

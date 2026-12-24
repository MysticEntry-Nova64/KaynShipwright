'use strict';
const { parseShip } = require('./ship-format.cjs');
const { decimals } = require('./skin.cjs');
const { randomUUID } = require('node:crypto');

// Third-party data only. Keep the ordinary layout and project parsers strict.
function parseRecord(raw, kind) {
  const text = kind === 'skin' ? decimals(raw) : raw;
  try {
    return parseShip(text);
  } catch (error) {
    if (!(error instanceof SyntaxError) || !['skin', 'variant'].includes(kind)) {
      throw error;
    }
    // Mark bare values so a quoted value elsewhere cannot authorize the repair.
    const marker = randomUUID();
    let pending = 0;
    const marked = text.replace(
      /"(?:\\.|[^"\\])*"|#[^\n]*|\/\/[^\n]*|\/\*[\s\S]*?\*\/|([:\[,]\s*)(HIDE_IN_CODEX|militarized_subsystems|BUILT_IN)(?=\s*[,}\]])/g,
      (match, lead, value) => {
        if (!lead) {
          return match;
        }
        pending++;
        return lead + JSON.stringify(marker + value);
      },
    );
    if (!pending) {
      throw error;
    }
    const record = parseShip(marked);
    function accept(owner, key, token) {
      if (owner?.[key] === marker + token) {
        owner[key] = token;
        pending--;
      }
    }
    const list = kind === 'skin' ? record?.addHints : record?.hullMods;
    if (Array.isArray(list)) {
      for (let index = 0; index < list.length; index++) {
        accept(list, index, kind === 'skin' ? 'HIDE_IN_CODEX' : 'militarized_subsystems');
      }
    }
    const slots = record?.weaponSlotChanges;
    if (kind === 'skin' && slots && typeof slots === 'object' && !Array.isArray(slots)) {
      for (const slot of Object.values(slots)) {
        accept(slot, 'type', 'BUILT_IN');
      }
    }
    if (pending) {
      throw error;
    }
    return record;
  }
}
module.exports = { parseRecord };

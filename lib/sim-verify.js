'use strict';
// Re-checks the published figures behind the one-year simulation against the live web.
// It never changes a value: for each figure it searches for the source and reports whether the
// number is still found in what came back. "confirmed" means a retrieved page contained the number;
// it does not mean the number is right for you.

const MAX_CHECKS = 8;

async function loadParams() {
  return import('../src/sim-params.mjs');
}

async function publicParams() {
  const {SIM_ENTRIES, SIM_AS_OF} = await loadParams();
  return {
    asOf: SIM_AS_OF,
    entries: SIM_ENTRIES.map(e => ({id: e.id, path: e.path, label: e.label, value: e.value, status: e.status, source: e.source, note: e.note, verifiable: Boolean(e.verify)}))
  };
}

function containsAll(text, needles) {
  const t = String(text || '');
  return needles.every(n => t.includes(n));
}

/**
 * ids – entry ids to check (default: every verifiable one, capped)
 * searcher – (kind, query, options) => {items:[{Title,ContentText,Url}]}; injected so tests need no network
 */
async function verify({ids, searcher, signal} = {}) {
  const {SIM_ENTRIES} = await loadParams();
  const wanted = Array.isArray(ids) && ids.length ? new Set(ids) : null;
  const entries = SIM_ENTRIES.filter(e => e.verify && (!wanted || wanted.has(e.id))).slice(0, MAX_CHECKS);
  const results = await Promise.all(entries.map(async e => {
    try {
      const found = await searcher('global', e.verify.query, {count: 8, signal});
      const hit = (found.items || []).find(i => containsAll(i.Title + ' ' + i.ContentText, e.verify.needles));
      return hit
        ? {id: e.id, status: 'confirmed', url: hit.Url, title: hit.Title, retrieved: found.items.length}
        : {id: e.id, status: 'not_found', retrieved: (found.items || []).length};
    } catch (error) {
      return {id: e.id, status: 'error', error: error?.message || '检索失败'};
    }
  }));
  return {checkedAt: new Date().toISOString(), checked: results.length, results};
}

module.exports = {verify, publicParams, MAX_CHECKS};

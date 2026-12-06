import {accountFetch} from './account-fetch.js';
// One place that holds the simulation's numbers for every component. They are loaded from the
// backend (/api/sim-params) so a data refresh does not need a new frontend build; the copy bundled
// with the page is used until the server answers, and whenever it cannot be reached.
import {computed, reactive} from 'vue'
import {SIM_ENTRIES, SIM_AS_OF, buildParams} from '../sim-params.mjs'

export const simState = reactive({entries: SIM_ENTRIES, asOf: SIM_AS_OF, served: false})
export const simParams = computed(() => buildParams(simState.entries))

let loading = null
export function loadSimParams() {
  loading ??= (async () => {
    try {
      const r = await accountFetch('/api/sim-params', {credentials: 'same-origin'})
      if (!r.ok) return
      const d = await r.json()
      // refuse anything that does not rebuild into a complete parameter set
      const built = buildParams(d.entries)
      if (!Array.isArray(d.entries) || !Number.isFinite(built?.work?.hk?.raiseMean) || !Number.isFinite(built?.work?.sz?.bonusMonths) || !Number.isFinite(built?.work?.sz?.unemployment)) return
      simState.entries = d.entries
      simState.asOf = d.asOf || simState.asOf
      simState.served = true
    } catch { /* keep the bundled numbers */ }
  })()
  return loading
}

// The simulated year starts next month (Hong Kong time), so the first month is the one the user is about to live.
// Every view uses this same start, otherwise the chart and the savings goal would disagree.
export const startMonth = (() => {
  const m = Number(new Intl.DateTimeFormat('en', {timeZone: 'Asia/Hong_Kong', month: 'numeric'}).format(new Date()))
  return m % 12 + 1
})()

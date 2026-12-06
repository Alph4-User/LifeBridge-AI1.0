const hongKongMonth = new Intl.DateTimeFormat('en', {timeZone:'Asia/Hong_Kong', year:'numeric', month:'numeric'});

export function nextSimulationStart(now = new Date()) {
  const parts = hongKongMonth.formatToParts(now);
  const year = Number(parts.find(p => p.type === 'year').value);
  const month = Number(parts.find(p => p.type === 'month').value);
  return {start: month % 12 + 1, startYear: year + (month === 12 ? 1 : 0)};
}

export function simulationMonth({start, startYear}, offset) {
  const index = start - 1 + offset;
  const month = index % 12 + 1;
  return {month, yearMonth: String(startYear + Math.floor(index / 12)).padStart(4, '0') + '-' + String(month).padStart(2, '0')};
}

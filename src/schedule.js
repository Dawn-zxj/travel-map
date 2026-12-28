// Pure itinerary calculations. Route visits refer to path indices, not place IDs:
// a transfer station can occur several times but only one visit has a stay.
(() => {
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, Math.round(n)));
  function dwell(place, fallback = 90, pace = 'balanced') {
    const stay = String(place?.stay || '').replace(/\s+/g, '');
    const range = stay.match(/(\d+(?:\.\d+)?)(?:[至–—~-](\d+(?:\.\d+)?))?(分钟|小时|天)/);
    let low, high;
    if (stay.includes('半天')) {
      low = 180;
      high = stay.includes('1天') ? 360 : 180;
    } else if (stay.includes('全天')) {
      low = high = 360;
    } else if (range) {
      const unit = { 分钟: 1, 小时: 60, 天: 360 }[range[3]];
      low = Number(range[1]) * unit;
      high = Number(range[2] || range[1]) * unit;
    }
    const min = Number(place?.stayMin) || low || fallback;
    const max = Number(place?.stayMax) || (place?.stayMin ? min : high) || min;
    return clamp(pace === 'easy' ? max : pace === 'fast' ? min :
      Number(place?.recommendedStay) || (min + max) / 2, 15, 1440);
  }

  // Input is split at actual visits, so a repeated hub never counts as a second visit.
  function calculate({ entries, journeys, returning, start, limit, days, assign, clock, minutes }) {
    const daily = new Map(), legs = [], plan = [];
    const timeLabel = n => (n >= 1439.5 ? `+${Math.floor(Math.round(n) / 1440)}天 ` : '') + clock(n);
    const rowFor = day => {
      if (!daily.has(day)) daily.set(day, {
        day, finish: start, travelMin: 0, distanceKm: 0, stayMin: 0, waitingMin: 0,
        count: 0, conflict: false, availableMin: limit, startTime: clock(start), cost: 0
      });
      return daily.get(day);
    };
    function travel(row, batch) {
      for (const leg of batch) {
        row.distanceKm += leg.distanceKm;
        row.finish += leg.durationMin;
        row.travelMin += leg.durationMin;
        legs.push({ ...leg, day: row.day });
      }
    }
    const duration = batch => batch.reduce((sum, leg) => sum + leg.durationMin, 0);
    let day = 1;
    const nextFixed = new Array(entries.length);
    for (let i = entries.length - 2; i >= 0; i--) {
      nextFixed[i] = entries[i + 1].fixedDay ? entries[i + 1] : nextFixed[i + 1];
    }
    for (const [i, original] of entries.entries()) {
      const entry = { ...original };
      const { incoming, overnight } = journeys[i];
      const last = i === entries.length - 1;
      const rest = !!entries[i - 1]?.sleep;
      if (!assign || entry.fixedDay) day = Math.max(day, entry.day);
      else if (daily.has(day)) {
        const arrival = daily.get(day).finish + duration(incoming);
        const scheduled = entry.locked ? minutes(entry.startTime) : arrival;
        const finish = Math.max(arrival, scheduled) + entry.stayMin + duration(overnight)
          + (last && !entry.sleep ? duration(returning) : 0);
        const nextLock = nextFixed[i];
        if ((rest || finish > start + limit || scheduled < Math.round(arrival)) &&
            day < days && (!nextLock || day < nextLock.day)) day++;
      }
      // An explicit overnight starts the next visit on a new day, or flags a locked conflict.
      if (rest && plan.at(-1).day >= day && !entry.fixedDay && day < days) {
        const lock = nextFixed[i];
        if (!lock || day < lock.day) day++;
      }
      const row = rowFor(day);
      if (rest && plan.at(-1).day >= day) row.conflict = true;
      entry.day = day;
      entry.order = row.count++;
      travel(row, incoming);
      const arrival = row.finish;
      const desired = entry.locked ? minutes(entry.startTime) : arrival;
      entry.conflict = entry.locked && desired < Math.round(arrival);
      if (entry.conflict) row.conflict = true;
      if (!entry.locked) entry.startTime = clock(arrival);
      entry.arrival = timeLabel(arrival);
      entry.startOffset = Math.floor(Math.round(Math.max(desired, arrival)) / 1440);
      entry.incomingMin = Math.round(duration(incoming));
      row.waitingMin += Math.max(0, desired - arrival);
      row.finish = Math.max(arrival, desired) + entry.stayMin;
      row.stayMin += entry.stayMin;
      travel(row, overnight);
      row.cost += entry.cost + entry.fare + (entry.sleep ? entry.room : 0);
      plan.push(entry);
    }
    if (returning.length) {
      if (plan.at(-1)?.sleep) day++;
      const row = rowFor(day);
      travel(row, returning);
      row.returnTrip = true;
    }
    let distance = 0, total = 0;
    let previousFinish = -Infinity;
    for (const row of daily.values()) {
      if (previousFinish > (row.day - 1) * 1440 + start) row.conflict = true;
      previousFinish = Math.max(previousFinish, (row.day - 1) * 1440 + row.finish);
      const prev = Math.round(distance), before = Math.round(total);
      distance += row.distanceKm;
      total += row.travelMin;
      row.distanceKm = Math.round(distance) - prev;
      row.travelMin = Math.round(total) - before;
      row.totalMin = Math.round(row.finish - start);
      row.endTime = timeLabel(row.finish);
      row.outOfRange = row.day > days;
      row.over = row.outOfRange || row.totalMin > limit || row.conflict || row.finish >= 1439.5;
    }
    return { plan, daily, legs, km: Math.round(distance), minutes: Math.round(total) };
  }
  window.TravelSchedule = { calculate, dwell };
})();

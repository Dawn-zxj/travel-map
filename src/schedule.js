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

  function calculate({ entries, path, visits, estimate, start, limit, days, assign, clock, minutes }) {
    const daily = new Map();
    const legs = [];
    const plan = [];
    let day = 1;
    let firstLeg = 1;
    for (const [i, original] of entries.entries()) {
      const entry = { ...original };
      const last = i === entries.length - 1;
      let incoming = 0, returning = 0, distance = 0;
      const end = last ? path.length - 1 : visits[i];
      const batch = [];
      for (; firstLeg <= end; firstLeg++) {
        const from = path[firstLeg - 1], to = path[firstLeg];
        const segment = estimate(from, to);
        batch.push({ from, to, ...segment });
        if (firstLeg <= visits[i]) incoming += segment.durationMin;
        else returning += segment.durationMin;
        distance += segment.distanceKm;
      }
      const required = incoming + entry.stayMin + returning;
      if (!assign || entry.fixedDay) day = Math.max(day, entry.day);
      else if (daily.has(day) && day < days && daily.get(day).finish - start + required > limit) {
        const nextLock = entries.slice(i + 1).find(e => e.fixedDay);
        if (!nextLock || day < nextLock.day) day++;
      }
      const row = daily.get(day) || { day, finish: start, travelMin: 0, distanceKm: 0,
        stayMin: 0, count: 0, conflict: false, availableMin: limit, startTime: clock(start) };
      entry.day = day;
      entry.order = row.count++;
      const arrival = row.finish + incoming;
      const desired = entry.locked ? minutes(entry.startTime) : arrival;
      if (entry.locked && desired < Math.round(arrival)) row.conflict = true;
      if (!entry.locked) entry.startTime = clock(arrival);
      row.finish = Math.max(arrival, desired) + entry.stayMin + returning;
      row.travelMin += incoming + returning;
      row.distanceKm += distance;
      row.stayMin += entry.stayMin;
      row.totalMin = Math.round(row.finish - start);
      row.endTime = (row.finish >= 1439.5 ? `+${Math.floor(Math.round(row.finish) / 1440)}天 ` : '') + clock(row.finish);
      row.over = row.totalMin > limit || row.conflict || row.finish >= 1439.5;
      daily.set(day, row);
      plan.push(entry);
      for (const leg of batch) legs.push({ ...leg, day });
    }
    // Round cumulative distance so that displayed days add up to the headline.
    let distance = 0, travel = 0;
    for (const row of daily.values()) {
      const prev = Math.round(distance), before = Math.round(travel);
      distance += row.distanceKm;
      travel += row.travelMin;
      row.distanceKm = Math.round(distance) - prev;
      row.travelMin = Math.round(travel) - before;
    }
    return { plan, daily, legs, km: Math.round(distance), minutes: Math.round(travel) };
  }
  window.TravelSchedule = { calculate, dwell };
})();

  const modeNames = { car: '驾车', walk: '步行', bicycle: '骑行', bus: '公交 / 大巴', train: '火车', flight: '飞机', ferry: '轮渡' };
  const speeds = { walk: 4, bicycle: 15, bus: 35, train: 140, flight: 700, ferry: 26 };
  const transport = mode => Object.hasOwn(modeNames, mode) ? mode : 'car';
  const amount = n => Number.isFinite(Number(n)) ? Math.min(1e8, Math.max(0, Math.round(Number(n) * 100) / 100)) : 0;
  const durationValue = n => Math.min(10080, Math.round(amount(n)));
  const money = value => '¥' + Number(value).toLocaleString('zh-CN', { maximumFractionDigits: 2 });
  const modeOptions = mode => Object.entries(modeNames).map(([key, label]) =>
    `<option value="${key}" ${mode === key ? 'selected' : ''}>${label}</option>`).join('');

  function visitFields(raw, placesById) {
    const night = placesById.get(raw?.hotelId);
    return {
      transportFromPrevious: transport(raw?.transportFromPrevious),
      travelMin: durationValue(raw?.travelMin), fare: amount(raw?.fare), cost: amount(raw?.cost),
      sleep: raw?.sleep === true, hotel: String(raw?.hotel || '').trim().slice(0, 80),
      hotelId: night && !night.hidden ? night.id : '', room: amount(raw?.room),
      pinned: raw?.pinned === true
    };
  }

  function journeySettings(raw) {
    return {
      returnMode: transport(raw?.returnMode), returnMin: durationValue(raw?.returnMin),
      returnFare: amount(raw?.returnFare), budget: amount(raw?.budget), extras: amount(raw?.extras),
      people: Math.max(1, Math.min(999, Math.round(amount(raw?.people)))),
      preserveOrder: raw?.preserveOrder === true, offline: raw?.offline === true
    };
  }

  function budgetTotals({ plan, daily, legs }) {
    const cfg = state.settings;
    const tickets = plan.reduce((sum, e) => sum + e.cost, 0);
    const rooms = plan.reduce((sum, e) => sum + (e.sleep ? e.room : 0), 0);
    const returnFare = daily.get([...daily.keys()].at(-1))?.returnTrip ? cfg.returnFare || 0 : 0;
    const fares = plan.reduce((sum, e) => sum + e.fare, returnFare);
    if (returnFare) daily.get([...daily.keys()].at(-1)).cost += returnFare;
    const total = Math.round((tickets + rooms + fares + (cfg.extras || 0)) * 100) / 100;
    return { total, tickets, rooms, fares, perPerson: total / (cfg.people || 1),
      driving: Math.round(legs.filter(l => l.mode === 'car').reduce((sum, l) => sum + l.durationMin, 0)) };
  }

  // Only driving legs may use the OSRM driving endpoint. A specified duration
  // replaces the entire inbound interval, including any configured transfers.
  function journeyPlan(base) {
    const path = [], journeys = [];
    let last = placeById(state.tripStart);
    if (last) path.push(last);
    function connect(points, mode, override = 0) {
      const batch = [];
      for (const to of points.filter(Boolean)) {
        if (last?.id === to.id) continue;
        if (last) {
          const from = last;
          const segment = mode === 'car'
            ? customRoadSegments.get(roadSegmentKey(from, to)) || fallbackRoadSegment(from, to)
            : { coords: [[from.lat, from.lng], [to.lat, to.lng]], distanceKm: haversineKm(from, to),
                durationMin: haversineKm(from, to) / speeds[mode] * 60, source: 'direct' };
          batch.push({ ...segment, from, to, mode, manual: !!override });
        }
        last = to;
        path.push(to);
      }
      if (override && batch.length) {
        const total = batch.reduce((sum, seg) => sum + seg.durationMin, 0);
        for (const leg of batch) leg.durationMin = override * (total ? leg.durationMin / total : 1 / batch.length);
      }
      return batch;
    }
    let pos = state.tripStart ? 1 : 0;
    for (const [i, entry] of state.itineraryPlan.entries()) {
      const mode = entry.transportFromPrevious;
      const stop = placeById(entry.placeId);
      const planned = base.path.slice(pos, base.visits[i] + 1);
      const points = mode === 'car' && !state.itineraryPlan[i - 1]?.sleep ? planned : [stop];
      const incoming = connect([...points, stop], mode, entry.travelMin);
      pos = base.visits[i] + 1;
      const hotel = entry.sleep && placeById(entry.hotelId);
      const overnight = hotel && !hotel.hidden ? connect([hotel], 'car') : [];
      journeys.push({ incoming, overnight });
    }
    const mode = transport(state.settings.returnMode);
    const end = placeById(state.tripEnd);
    const returnPath = mode === 'car' && !state.itineraryPlan.at(-1)?.sleep
      ? base.path.slice(pos) : [end];
    const returning = journeys.length ? connect(returnPath, mode, state.settings.returnMin) : [];
    return { ...base, path, journeys, returning };
  }

  function travelLabel() {
    if (customRouteStatus === 'loading') return '路线匹配中';
    const modes = new Set(timeline.legs.map(leg => leg.mode));
    if (modes.size > 1) return '混合交通 · 点线为非驾车段';
    if (!modes.has('car')) return modes.size ? modeNames[[...modes][0]] + ' · 直线示意' : '单点行程';
    return customRouteStatus === 'ready' ? '沿公路' : customRouteStatus === 'partial' ? '部分直线估算' : '直线估算';
  }

  function renderBudget() {
    const b = timeline.budget, cfg = state.settings;
    const left = (cfg.budget || 0) - b.total;
    const remaining = cfg.budget ? ` · ${left < 0 ? '超支' : '剩余'} ${money(Math.abs(left))}` : '';
    $('budgetTitle').textContent = `全程 ${money(b.total)} · 人均 ${money(b.perPerson)}${remaining}`;
    $('budgetTitle').classList.toggle('over-budget', !!cfg.budget && left < 0);
    $('budgetBreakdown').textContent = `交通 ${money(b.fares)}　住宿 ${money(b.rooms)}　游玩 ${money(b.tickets)}　其他 ${money(cfg.extras || 0)}`;
    for (const key of ['budget', 'people', 'extras', 'returnMin', 'returnFare']) $(key).value = cfg[key] || (key === 'people' ? 1 : '');
    $('returnMode').innerHTML = modeOptions(cfg.returnMode || 'car');
    $('preserveOrder').checked = !!cfg.preserveOrder;
    $('offline').checked = !!cfg.offline;
    $('returnFields').hidden = !state.tripEnd;
    $('planNumbers').innerHTML = `<div><strong>${state.itinerary.length}</strong> 个地点</div>
      <div><strong>${timeline.km}</strong> km</div><div><strong>${Math.round(timeline.minutes / 6) / 10}</strong> 小时在途</div>`;
  }

  function visitSummary(entry) {
    const night = entry.sleep ? ' · 宿 ' + esc([entry.hotel, placeById(entry.hotelId)?.name].filter(Boolean).join(' · ') || '附近') : '';
    const fee = entry.cost + entry.fare + (entry.sleep ? entry.room : 0);
    const timing = entry.incomingMin ? `${entry.travelMin ? '' : '约'}${formatDuration(entry.incomingMin)}` : '';
    const warn = entry.conflict ? `<small class="alert-text">预计 ${entry.arrival} 才能到达，请调整预约时间。</small>` : '';
    return `<button class="journey-link" data-journey="${esc(entry.placeId)}" type="button">
      <span>${entry.pinned ? '已固定 · ' : ''}${modeNames[entry.transportFromPrevious]} ${timing}${night}${fee ? ' · ' + money(fee) : ''}</span>
      <b>交通与费用 ›</b></button>${warn}`;
  }

  function openJourney(id) {
    const e = planEntryFor(id);
    if (!e) return;
    $('journeyName').textContent = placeById(id).name;
    $('journeyForm').dataset.id = id;
    $('transportFromPrevious').innerHTML = modeOptions(e.transportFromPrevious);
    $('hotelId').innerHTML = '<option value="">住在该站附近</option>' +
      state.places.filter(p => !p.hidden && p.id !== id)
        .map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
    for (const key of ['travelMin', 'cost', 'fare', 'room', 'hotel', 'hotelId']) $(key).value = e[key] || '';
    for (const key of ['sleep', 'pinned']) $(key).checked = e[key];
    $('nightFields').hidden = !e.sleep;
    $('journeyDialog').showModal();
  }

  function bindJourney() {
    $('sleep').onchange = () => { $('nightFields').hidden = !$('sleep').checked; };
    $('journeyClose').onclick = () => $('journeyDialog').close();
    $('journeyForm').onsubmit = event => {
      event.preventDefault();
      const e = planEntryFor(event.currentTarget.dataset.id);
      if (!e) return;
      const fields = Object.fromEntries(new FormData(event.currentTarget));
      fields.sleep = $('sleep').checked;
      fields.pinned = $('pinned').checked;
      Object.assign(e, visitFields(fields, new Map(state.places.map(place => [place.id, place]))));
      $('journeyDialog').close();
      commitOrder();
    };
    $('offline').onchange = $('preserveOrder').onchange = $('budgetPanel').onchange = event => {
      const { id, value, type, checked } = event.target;
      if (!['budget','extras','people','returnMin','returnFare','returnMode','preserveOrder','offline'].includes(id)) return;
      const cfg = { ...state.settings, [id]: type === 'checkbox' ? checked : value };
      state.settings = settingsFrom(cfg);
      if (id === 'offline') syncPrivacy();
      if (id === 'offline') {
        saveState(false);
        renderAll();
        if (dom.itineraryDialog.open) renderItineraryDialog();
        if (state.routeGenerated) loadItineraryRoad(itineraryPath());
      } else if (['returnMin','returnMode'].includes(id)) commitOrder();
      else { saveState(); renderItineraryDialog(); }
    };
  }

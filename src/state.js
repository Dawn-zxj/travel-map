  function itineraryPlanEntry(raw, index, placesById) {
    const placeId = typeof raw === 'string' ? raw : String(raw?.placeId || raw?.id || '');
    if (!placeId || !placesById.has(placeId)) return null;
    const place = placesById.get(placeId);
    const day = Number(raw?.day);
    const order = Number(raw?.order);
    const stayMin = Number(raw?.stayMin);
    return {
      placeId,
      day: Number.isFinite(day) && day >= 1 ? Math.min(365, Math.round(day)) : 1,
      order: Number.isFinite(order) && order >= 0 ? Math.round(order) : index,
      startTime: /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(raw?.startTime || '')) ? raw.startTime : '09:00',
      stayMin: Number.isFinite(stayMin) && stayMin > 0 ? Math.max(15, Math.min(1440, Math.round(stayMin))) : plannerDefaultStay(place),
      ...visitFields(raw, placesById),
      note: String(raw?.note || '').trim().slice(0, 240),
      fixedDay: raw?.fixedDay === true,
      manualStay: raw?.manualStay === true || (raw?.manualStay === undefined && stayMin > 0),
      locked: raw?.locked === true
    };
  }

  function normalizeItineraryPlan(rawItinerary, rawPlan, places) {
    const placesById = new Map(places.map((place) => [place.id, place]));
    const source = Array.isArray(rawPlan) && rawPlan.length ? rawPlan : (Array.isArray(rawItinerary) ? rawItinerary : []);
    const result = [];
    const seen = new Set();
    for (const raw of source) {
      const entry = itineraryPlanEntry(raw, result.length, placesById);
      if (!entry || seen.has(entry.placeId) || placesById.get(entry.placeId)?.hidden) continue;
      seen.add(entry.placeId);
      result.push(entry);
    }
    const counts = new Map();
    return result.sort((a, b) => a.day - b.day || a.order - b.order).map(entry => {
      const order = counts.get(entry.day) || 0;
      counts.set(entry.day, order + 1);
      return { ...entry, order };
    });
  }

  // Only itineraryPlan is mutable. The legacy ID array is derived for old backups.
  Object.defineProperty(state, 'itinerary', {
    enumerable: true,
    get() { return this.itineraryPlan.map(e => e.placeId); }
  });
  let timeline = null;
  let dayFocus = 0;
  const history = window.TravelHistory.create(32);
  function planEntryFor(placeId) {
    return state.itineraryPlan.find((entry) => entry.placeId === placeId);
  }

  function plannerConfig() {
    return APP_CONFIG.planner && typeof APP_CONFIG.planner === 'object' ? APP_CONFIG.planner : {};
  }

  function timeToMinutes(value, fallback = 9 * 60) {
    const match = String(value || '').match(/^(\d{1,2}):(\d{2})$/);
    if (!match) return fallback;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59 ? hours * 60 + minutes : fallback;
  }

  function minutesToTime(value) {
    const minutes = Math.max(0, Math.round(Number(value) || 0));
    const hours = Math.floor(minutes / 60) % 24;
    return `${String(hours).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  }

  function formatDuration(minutes) {
    const value = Math.max(0, Math.round(Number(minutes) || 0));
    if (value < 60) return `${value} 分钟`;
    const hours = Math.floor(value / 60);
    const rest = value % 60;
    return rest ? `${hours} 小时 ${rest} 分钟` : `${hours} 小时`;
  }

  function parseTripDays() {
    const configured = Number(state.settings?.days ?? plannerConfig().tripDays ?? plannerConfig().days);
    if (Number.isFinite(configured) && configured > 0) return Math.max(1, Math.round(configured));
    const dateText = String(TRIP.dates || '');
    const fullRange = dateText.match(/(\d{4})[./](\d{1,2})[./](\d{1,2})\s*[–—-]\s*(?:(\d{4})[./])?(\d{1,2})[./](\d{1,2})/);
    if (fullRange) {
      const start = Date.UTC(Number(fullRange[1]), Number(fullRange[2]) - 1, Number(fullRange[3]));
      const end = Date.UTC(Number(fullRange[4] || fullRange[1]), Number(fullRange[5]) - 1, Number(fullRange[6]));
      if (end >= start) return Math.round((end - start) / 86400000) + 1;
    }
    return 1;
  }

  function plannerDayStart() {
    return minutesToTime(timeToMinutes(state.settings?.start || plannerConfig().dayStartTime || '09:00'));
  }

  function plannerAvailableMinutes() {
    const configured = Number(state.settings?.limit ?? plannerConfig().dailyAvailableMin ?? plannerConfig().availableMinutes);
    return Number.isFinite(configured) && configured > 0 ? Math.round(configured) : 600;
  }

  function plannerDefaultStay(place) {
    return window.TravelSchedule.dwell(place, Number(plannerConfig().defaultStayMin) || 90, state.settings?.pace);
  }

  function planEntriesByDay() {
    const result = new Map([...timeline.daily.keys()].map(day => [day, []]));
    for (const entry of state.itineraryPlan) {
      if (!result.has(entry.day)) result.set(entry.day, []);
      result.get(entry.day).push(entry);
    }
    return result;
  }

  function updatePlanTimes(assign = false) {
    for (const entry of state.itineraryPlan) {
      if (entry.hotelId && !state.places.some(p => p.id === entry.hotelId && !p.hidden)) entry.hotelId = '';
    }
    const plan = rebuildRoutePlan(true);
    timeline = window.TravelSchedule.calculate({
      entries: state.itineraryPlan, journeys: plan.journeys, returning: plan.returning,
      settings: state.settings,
      start: timeToMinutes(plannerDayStart()), limit: plannerAvailableMinutes(),
      days: parseTripDays(), assign, clock: minutesToTime, minutes: timeToMinutes
    });
    state.itineraryPlan = timeline.plan;
    timeline.budget = budgetTotals(timeline);
    if (dom.tripSubtitle) {
      const date = state.settings?.date;
      const summary = date ? date.replaceAll('-', '.') + ' 起' : TRIP.dateLabel || TRIP.dates;
      dom.tripSubtitle.textContent = [date || state.settings?.days ? [summary, parseTripDays() + ' 天'].filter(Boolean).join(' · ') : summary, TRIP.route].filter(Boolean).join(' · ');
    }
    if (!timeline.daily.has(dayFocus)) dayFocus = 0;
  }

  function autoAssignItineraryDays() {
    updatePlanTimes(true);
  }

  function dayMetrics(day) {
    return timeline.daily.get(day);
  }

  // Requests only run after a click. Never infer live admission from posted hours.
  const conditionRequests = new Set();
  const conditionCache = new Map();
  const statusFeed = p => safeUrl(INITIAL_PLACES.find(place => place.id === p.id && place.name === p.name)?.statusUrl);
  function conditionsHtml(p) {
    const source = safeUrl(p.hoursUrl);
    const feed = statusFeed(p);
    return `<section class="conditions" data-location="${esc(p.id)}">
      ${p.hours ? `<p>开放须知 · ${esc(p.hours)}</p>` : ''}
      ${source ? `<a href="${esc(source)}" target="_blank" rel="noopener noreferrer">查看景区公告 ↗</a>` : ''}
      <div class="condition-actions">
        <button data-condition="weather">天气预报 ↗</button>
        <button data-condition="hours">${feed ? '查开放状态' : '查开放时间'} ↗</button>
      </div>
      <small>按需查询 · Open-Meteo 与 ${feed ? esc(new URL(feed).hostname) : 'OpenStreetMap'}${feed ? ' · 仅天气查询发送坐标' : ' 会收到坐标'}</small>
      <div role="status" class="condition-result"></div>
    </section>`;
  }

  async function requestInfo(url) {
    const task = new AbortController();
    conditionRequests.add(task);
    const timer = setTimeout(() => task.abort(), 14000);
    try {
      const response = await fetch(url, { signal: task.signal, headers: { Accept: 'application/json' }, credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!response.ok) throw Error('Unavailable');
      return await response.json();
    } finally {
      clearTimeout(timer);
      conditionRequests.delete(task);
    }
  }

  function weatherName(code) {
    if (code === 0) return '晴';
    if (code <= 3) return '多云或阴';
    if (code <= 48) return '雾';
    if ((code >= 71 && code <= 77) || [85,86].includes(code)) return '雪';
    return code >= 95 ? '雷雨' : '雨';
  }

  async function weatherAt({lat,lng}) {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=7`;
    const {current: now, daily, timezone} = await requestInfo(url);
    if (!Number.isFinite(now?.temperature_2m) || !daily?.time?.length) throw Error('Incomplete');
    const rows = daily.time.slice(0, 7).map((date,i) =>
      `<div><b>${esc(date.slice(5))}</b><span>${esc(daily.temperature_2m_min[i] ?? '—')} ~ ${esc(daily.temperature_2m_max[i] ?? '—')} °C</span><span>降水 ${esc(daily.precipitation_probability_max[i] ?? '—')}%</span></div>`);
    return `<strong>${weatherName(now.weather_code)} · ${now.temperature_2m} °C · 风速 ${esc(now.wind_speed_10m)} km/h</strong>
      <div class="forecast">${rows.join('')}</div>
      <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> · ${esc(now.time.replace('T',' '))} ${esc(timezone)} · 近期预报`;
  }

  async function hoursAt(p) {
    const feed = statusFeed(p);
    if (feed) {
      const {status, hours, updatedAt} = await requestInfo(feed);
      const age = Date.now() - Date.parse(updatedAt);
      const live = age >= 0 && age <= 3600000;
      const label = live && status === 'open' ? '开放' : live && status === 'closed' ? '关闭' : '当前状态未知';
      return `<strong>${label}</strong> ${esc(String(hours || '').slice(0, 180))}<br>${esc(new URL(feed).hostname)} · ${esc(updatedAt || '缺少更新时间')} · 以现场公告为准`;
    }
    const query = `[out:json][timeout:10];nwr(around:1500,${p.lat},${p.lng})[opening_hours];out tags 60;`;
    const result = await requestInfo('https://overpass-api.de/api/interpreter?' + new URLSearchParams({ data: query }));
    const matches = result.elements.filter(({tags}) => [tags?.name, tags?.['name:zh']].includes(p.name));
    const match = matches.length === 1 && matches[0].tags.opening_hours;
    return `${match ? '社区记录 · ' + esc(match) : '没有找到唯一匹配的开放时间。'}<br>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> · 无法确认当前开放状态，请核对景区公告。`;
  }

  async function showConditions(button) {
    const box = button.closest('.conditions');
    const p = placeById(box.dataset.location);
    const output = box.querySelector('.condition-result');
    const kind = button.dataset.condition;
    if (state.settings.offline) {
      output.textContent = '仅本地模式已开启，可在使用说明中关闭。';
      return;
    }
    const key = JSON.stringify([kind, p.name, p.lat, p.lng, statusFeed(p)]);
    const cached = conditionCache.get(key);
    if (cached && Date.now() - cached.time < 600000 && !statusFeed(p)) {
      output.innerHTML = cached.html;
      return;
    }
    output.textContent = '正在查询…';
    const buttons = box.querySelectorAll('button');
    buttons.forEach(b => b.disabled = true);
    try {
      const info = await (kind === 'weather' ? weatherAt(p) : hoursAt(p));
      const html = info + `<small>查询于 ${new Date().toLocaleString('zh-CN')}</small>`;
      conditionCache.set(key, { html, time: Date.now() });
      output.innerHTML = html;
    } catch {
      output.textContent = kind === 'weather' ? '暂时无法获取天气，请稍后重试。' : '无法确认开放状态，请查阅景区最新公告。';
    } finally {
      buttons.forEach(b => b.disabled = false);
    }
  }

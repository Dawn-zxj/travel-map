  function downloadFile(filename, mime, content) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function exportPayload() {
    return {
      app: APP_CONFIG.id || 'trip-map',
      version: 3,
      settings: state.settings,
      exportedAt: new Date().toISOString(),
      trip: { id: TRIP.id, title: TRIP.title, dates: TRIP.dates, route: TRIP.route },
      places: state.places,
      itinerary: state.itinerary,
      itineraryPlan: state.itineraryPlan,
      tripStart: state.tripStart,
      tripEnd: state.tripEnd,
      routeGenerated: state.routeGenerated
    };
  }

  function xmlEsc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'
    }[ch]));
  }

  function cdata(value) {
    return `<![CDATA[${String(value ?? '').replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;
  }

  function hexToKmlColor(hex) {
    const h = hex.replace('#', '');
    return `ff${h.slice(4, 6)}${h.slice(2, 4)}${h.slice(0, 2)}`.toLowerCase();
  }

  function buildKml() {
    const styleXml = Object.entries(CATEGORY).map(([key, meta]) => `
      <Style id="cat-${key}">
        <IconStyle>
          <color>${hexToKmlColor(meta.color)}</color>
          <scale>0.85</scale>
          <Icon><href>http://maps.google.com/mapfiles/kml/shapes/placemark_circle.png</href></Icon>
        </IconStyle>
        <LabelStyle><scale>0.72</scale></LabelStyle>
      </Style>`).join('');
    const folders = AREAS.map((area) => {
      const items = state.places.filter((p) => p.area === area);
      if (!items.length) return '';
      const placemarks = items.map((p) => {
        const meta = CATEGORY[p.category] || CATEGORY.custom;
        const descHtml = `<h3>${esc(p.name)}</h3><p><b>${meta.label} · ${esc(p.area)} · ${esc(p.priority)}</b></p>${p.route ? `<p><b>位置：</b>${esc(p.route)}</p>` : ''}${p.description ? `<p>${esc(p.description)}</p>` : ''}${p.winter ? `<p><b>出行贴士：</b>${esc(p.winter)}</p>` : ''}${p.stay ? `<p><b>建议停留：</b>${esc(p.stay)}</p>` : ''}${p.source ? `<p><a href="${esc(p.source)}">参考链接</a></p>` : ''}`;
        const fields = {
          id: p.id, area: p.area, category: p.category, priority: p.priority,
          stay: p.stay, route: p.route, description: p.description, winter: p.winter, source: p.source,
          coordinateSource: p.coordinateSource, geocodedQuery: p.geocodedQuery, geocodedAt: p.geocodedAt,
          overnightRecommended: p.overnightRecommended ? 'true' : 'false', overnightNote: p.overnightNote,
          mapVisible: p.mapVisible === false ? 'false' : 'true', hidden: p.hidden ? 'true' : 'false'
        };
        const ext = Object.entries(fields).map(([k, v]) => `<Data name="${k}"><value>${xmlEsc(v || '')}</value></Data>`).join('');
        return `<Placemark>
          <name>${xmlEsc(p.name)}</name>
          <description>${cdata(descHtml)}</description>
          <styleUrl>#cat-${esc(p.category)}</styleUrl>
          <ExtendedData>${ext}</ExtendedData>
          <Point><coordinates>${p.lng.toFixed(6)},${p.lat.toFixed(6)},0</coordinates></Point>
        </Placemark>`;
      }).join('\n');
      return `<Folder><name>${xmlEsc(area)}</name>${placemarks}</Folder>`;
    }).join('\n');
    return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
<Document>
  <name>${xmlEsc(TRIP.title)}</name>
  <description>${xmlEsc(`${TRIP.dates} · ${TRIP.route}。${TRIP.note}`)}</description>
  ${styleXml}
  ${folders}
</Document>
</kml>`;
  }

  function buildGeoJson() {
    return JSON.stringify({
      type: 'FeatureCollection',
      name: TRIP.title,
      description: `${TRIP.dates} · ${TRIP.route}`,
      features: state.places.map((p) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
        properties: {
          id: p.id, name: p.name, area: p.area, category: p.category,
          priority: p.priority, stay: p.stay, route: p.route,
          description: p.description, winter: p.winter, source: p.source,
          coordinateSource: p.coordinateSource, geocodedQuery: p.geocodedQuery, geocodedAt: p.geocodedAt,
          overnightRecommended: Boolean(p.overnightRecommended), overnightNote: p.overnightNote,
          mapVisible: p.mapVisible !== false, hidden: Boolean(p.hidden)
        }
      }))
    }, null, 2);
  }

  function buildGpx() {
    const wpts = state.places.map((p) => {
      const desc = [p.route, p.description, p.winter ? `出行贴士：${p.winter}` : ''].filter(Boolean).join(' ');
      return `  <wpt lat="${p.lat.toFixed(6)}" lon="${p.lng.toFixed(6)}">
    <name>${xmlEsc(p.name)}</name>
    <desc>${xmlEsc(desc)}</desc>
    <type>${xmlEsc(CATEGORY[p.category]?.label || '我的地点')}</type>
  </wpt>`;
    }).join('\n');
    return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="${xmlEsc(TRIP.title || 'Travel Map')}" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata><name>${xmlEsc(TRIP.title)}</name><desc>${xmlEsc(`${TRIP.dates} · ${TRIP.route}`)}</desc></metadata>
${wpts}
</gpx>`;
  }

  function csvCell(value) {
    return `"${String(value ?? '').replace(/"/g, '""')}"`;
  }

  function buildCsv() {
    const header = ['name', 'area', 'category', 'priority', 'latitude', 'longitude', 'stay', 'route', 'description', 'winter', 'source', 'coordinateSource', 'geocodedQuery', 'geocodedAt', 'overnightRecommended', 'overnightNote', 'mapVisible', 'hidden'];
    const rows = state.places.map((p) => [
      p.name, p.area, CATEGORY[p.category]?.label || p.category, p.priority,
      p.lat, p.lng, p.stay, p.route, p.description, p.winter, p.source,
      p.coordinateSource, p.geocodedQuery, p.geocodedAt,
      p.overnightRecommended ? 'true' : 'false', p.overnightNote, p.mapVisible === false ? 'false' : 'true', p.hidden ? 'true' : 'false'
    ].map(csvCell).join(','));
    return `\uFEFF${header.join(',')}\n${rows.join('\n')}\n`;
  }

  function exportAs(kind) {
    if (kind === 'html') return exportMap();
    if (kind === 'print') return printPlan();
    const stamp = APP_CONFIG.id || 'trip-map';
    try {
      if (kind === 'json') downloadFile(`${stamp}-backup.json`, 'application/json;charset=utf-8', JSON.stringify(exportPayload(), null, 2));
      if (kind === 'kml') downloadFile(`${stamp}.kml`, 'application/vnd.google-earth.kml+xml;charset=utf-8', buildKml());
      if (kind === 'geojson') downloadFile(`${stamp}.geojson`, 'application/geo+json;charset=utf-8', buildGeoJson());
      if (kind === 'gpx') downloadFile(`${stamp}.gpx`, 'application/gpx+xml;charset=utf-8', buildGpx());
      if (kind === 'csv') downloadFile(`${stamp}.csv`, 'text/csv;charset=utf-8', buildCsv());
      toast(`已导出：${kind.toUpperCase()}`);
    } catch (err) {
      console.error(err);
      toast('导出失败，请检查浏览器是否允许下载', 'error');
    }
  }

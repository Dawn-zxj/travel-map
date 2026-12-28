  function populateSelects() {
    dom.fArea.innerHTML = AREAS.map((a) => `<option value="${esc(a)}">${esc(areaLabel(a))}</option>`).join('');
    dom.fCategory.innerHTML = Object.entries(CATEGORY).map(([k, meta]) => `<option value="${k}">${esc(meta.label)}</option>`).join('');
    dom.fPriority.innerHTML = PRIORITIES.map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join('');
  }

  function renderConfiguredChrome() {
    const title = TRIP.title || '旅行地图';
    const subtitle = [TRIP.dateLabel || TRIP.dates, TRIP.route].filter(Boolean).join(' · ');
    document.title = title;
    if (dom.documentTitle) dom.documentTitle.textContent = title;
    if (dom.metaDescription) dom.metaDescription.setAttribute('content', [TRIP.dates, TRIP.route, TRIP.note].filter(Boolean).join('，'));
    if (dom.tripEyebrow) dom.tripEyebrow.textContent = TRIP.eyebrow || title.toUpperCase();
    if (dom.tripTitle) dom.tripTitle.textContent = title;
    if (dom.tripSubtitle) dom.tripSubtitle.textContent = subtitle;
    if (dom.mapSection) dom.mapSection.setAttribute('aria-label', `${title}互动地图`);
    if (dom.itineraryHint) {
      dom.itineraryHint.textContent = '默认优化顺序并分天。拖动排序，点站名定位。改时间或日期可锁定。在线匹配驾车路线会发送坐标。';
    }
    if (dom.routeLegendRows) {
      const legend = Array.isArray(APP_CONFIG.routeLegend) ? APP_CONFIG.routeLegend : [{ style: 'drive', label: '路线' }];
      dom.routeLegendRows.innerHTML = legend.map((item) => `<div class="legend-row"><span class="legend-line ${esc(item.style || 'drive')}"></span>${esc(item.label || '')}</div>`).join('');
    }
    if (dom.helpContent) {
      const help = APP_CONFIG.help && typeof APP_CONFIG.help === 'object' ? APP_CONFIG.help : {};
      const sections = Array.isArray(help.sections) ? help.sections : [];
      dom.helpContent.innerHTML = sections.map((section) => {
        const titleHtml = section.title ? `<h3>${esc(section.title)}</h3>` : '';
        const ordered = Array.isArray(section.ordered) && section.ordered.length
          ? `<ol>${section.ordered.map((item) => `<li>${esc(item)}</li>`).join('')}</ol>` : '';
        const paragraphs = Array.isArray(section.paragraphs)
          ? section.paragraphs.map((item) => `<p>${esc(item)}</p>`).join('') : '';
        const bullets = Array.isArray(section.bullets) && section.bullets.length
          ? `<ul>${section.bullets.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>` : '';
        const sources = Array.isArray(section.sources) && section.sources.length
          ? `<ul class="help-source-list">${section.sources.map((item) => {
            const href = safeUrl(item.url || item.href);
            return href ? `<li><a href="${esc(href)}" target="_blank" rel="noopener">${esc(item.label || href)}</a></li>` : '';
          }).join('')}</ul>` : '';
        return `<section class="help-section">${titleHtml}${ordered}${paragraphs}${bullets}${sources}</section>`;
      }).join('');
      const fallback = !sections.length ? '<section class="help-section"><p>你可以在地图中筛选、编辑、隐藏地点，也可以组合自选行程并生成路线。</p></section>' : '';
      const sources = Array.isArray(help.sources) && help.sources.length
        ? `<section class="help-section"><h3>数据来源</h3><ul class="help-source-list">${help.sources.map((item) => {
          const href = safeUrl(item.url || item.href);
          return href ? `<li><a href="${esc(href)}" target="_blank" rel="noopener">${esc(item.label || href)}</a></li>` : '';
        }).join('')}</ul></section>` : '';
      dom.helpContent.innerHTML = `<section class="help-section"><h3>旅行地图 3.0</h3><p>在探索页点 ＋ 选点，在行程页设置出发日、节奏和起终点。拖动到另一站前调整顺序，点日期标签查看单日路线。手动时间和日期会锁定，点解锁恢复计算。预览可收起侧栏。</p><p>修改保存在本机。在线底图、地址搜索和路线匹配会向相应服务发送地图范围、查询词或坐标。仅本地模式会停用这些服务。无内置底图时仅保留点线。</p><h3>出行安排</h3><p>点「交通与费用」选择到站方式、设置过夜与整组开销。点总价设置人数、预算和返程。驾车虚线与非驾车点线均为示意，手填分钟可替代估算。</p><h3>出发前</h3><p>地点详情可查询近期天气和开放信息。在线结果仅供参考，请核实票务、班次与临时闭园通知。编辑地点可加照片，换设备前请导出 JSON。分享前请检查隐藏地点、坐标和私人信息。</p></section>` + dom.helpContent.innerHTML + sources + fallback;
      if (dom.helpTitle) dom.helpTitle.textContent = help.title || '这份地图怎么用';
      dom.helpStart.textContent = help.buttonLabel || '开始探索地图';
    }
  }

  function init() {
    originalHtml = '<!doctype html>\n' + document.documentElement.outerHTML;
    const ids = [
      'map', 'workspace', 'searchInput', 'clearSearch', 'btnAdd', 'btnEditMode', 'editHint', 'areaTabs', 'categoryChips',
      'clearFilters', 'topOnly', 'selectedOnly', 'showHidden', 'hiddenCount', 'resultCount', 'placeList', 'saveStatus', 'btnReset', 'btnArt', 'btnRoad', 'btnSat',
      'btnRoutes', 'btnHome', 'btnSidebarToggle', 'addBanner', 'btnCancelAdd', 'routeLegend', 'toast', 'btnImport', 'btnExport',
      'btnHelp', 'headerCount', 'documentTitle', 'metaDescription', 'tripEyebrow', 'tripTitle', 'tripSubtitle', 'mapSection', 'itineraryHint', 'routeLegendRows', 'helpContent', 'helpTitle', 'headerCount', 'editDialog', 'editForm', 'editTitle', 'editClose', 'editEyebrow', 'editId',
      'fName', 'fArea', 'fCategory', 'fPriority', 'fLat', 'fLng', 'fStay', 'fRoute', 'fOvernight', 'fOvernightNote', 'fDesc', 'fWinter', 'fSource',
      'fGeoQuery', 'fGeoSearch', 'geocoderStatus', 'geocoderResults', 'fCoordinateSource', 'fGeocodedQuery', 'fGeocodedAt',
      'editError', 'editDelete', 'editCancel', 'exportDialog', 'exportClose', 'importDialog', 'importFile',
      'importMerge', 'importReplace', 'importSubmit', 'importCancel', 'importClose', 'importError',
      'helpDialog', 'helpClose', 'helpStart', 'sheetBackdrop', 'mobileSheet', 'sheetClose', 'sheetContent', 'placeDetailPanel', 'placeDetailTitle', 'placeDetailContent', 'placeDetailClose',
      'tripBar', 'tripCount', 'tripBarHint', 'customLegend', 'customLegendLabel', 'itineraryDialog', 'itineraryClose',
      'itineraryEmpty', 'itineraryBrowse', 'itineraryMain', 'itineraryList', 'itineraryRouteLine',
      'itinerarySummary', 'itineraryClear', 'itineraryGenerate', 'tripStart', 'tripEnd'
      , 'itineraryAutoPlan'
    ];
    for (const id of ids) dom[id] = $(id);
    dom.btnArt.hidden = !hasOfflineBase();
    restoreRoads();
    const loaded = loadInitialState();
    state.places = loaded.places;
    state.settings = settingsFrom(loaded.settings);
    state.itineraryPlan = loaded.itineraryPlan || [];
    state.tripStart = loaded.tripStart ?? DEFAULT_START;
    state.tripEnd = loaded.tripEnd ?? DEFAULT_END;
    state.routeGenerated = Boolean(loaded.routeGenerated) && state.itinerary.length > 0;
    if (state.routeGenerated) {
      rebuildRoutePlan(true);
      routesWereAutoHidden = true;
      ui.showRoutes = false;
    }
    updatePlanTimes();
    history.push(state);
    populateSelects();
    renderConfiguredChrome();
    initMap();
    bindEvents();
    bindAtlas();
    bindJourney();
    bindWorkspace();
    dom.btnRoutes.classList.toggle('active', ui.showRoutes);
    dom.btnRoutes.setAttribute('aria-pressed', String(ui.showRoutes));
    dom.btnArt.classList.toggle('active', ui.base === 'art');
    dom.btnRoad.classList.toggle('active', ui.base === 'road');
    dom.btnSat.classList.toggle('active', ui.base === 'sat');
    dom.btnArt.setAttribute('aria-pressed', String(ui.base === 'art'));
    dom.btnRoad.setAttribute('aria-pressed', String(ui.base === 'road'));
    dom.btnSat.setAttribute('aria-pressed', String(ui.base === 'sat'));
    renderRoutes();
    renderAll({ fit: false });
    if (state.routeGenerated && state.itinerary.length) {
      customRouteStatus = 'loading';
      fitPlaces(itineraryPath(), { maxZoom: 10 });
      loadItineraryRoad(itineraryPath());
    } else fitCore();
    setSaveStatus(loaded.restored ? '已载入上次修改 · 修改自动保存在本机' : '本机自动保存 · 在线服务会使用坐标', loaded.restored ? 'ok' : '');
    if (state.settings.offline) setSaveStatus('仅本地模式 · 使用说明中可切换', 'ok');
    if (loaded.migrated) saveState();
    if (snapshot && state.routeGenerated) {
      ui.selectedOnly = true;
      renderAll();
    }
  }

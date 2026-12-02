/* ==========================================================================
   臺中市微水力發電潛力場址 Web GIS 圖台 - Application Script
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {

  // Global Variables
  let allSites = window.SITES_DATA || [];
  let filteredSites = [...allSites];
  let map = null;
  let markersGroup = null;
  let activeBasemap = 'nlsc_emap';
  let tileLayers = {};

  // Filter & Sort State
  const filterState = {
    constraint: 'ALL',   // 'ALL' | 'NONE' (無限制因子) | 'HAS' (有限制因子)
    status: 'ALL',       // 'ALL' | 'INCLUDED' | 'EXCLUDED'
    rivers: new Set(),
    minKw: 0,
    minGen: 0,
    search: '',
    onlyPromotion: false,
    sortBy: 'rank'       // 'rank' | 'site_id' | 'kw_desc' | 'head_desc'
  };

  // DOM Elements
  const kpiCount = document.getElementById('kpi-count');
  const kpiKw = document.getElementById('kpi-kw');
  const kpiGen = document.getElementById('kpi-gen');
  const kpiCarbon = document.getElementById('kpi-carbon');
  
  const inputSearch = document.getElementById('input-search');
  const constraintPillsContainer = document.getElementById('constraint-filter-pills');
  const statusPillsContainer = document.getElementById('status-filter-pills');
  const hintConstraintCount = document.getElementById('hint-constraint-count');
  const riverChipsContainer = document.getElementById('river-filter-chips');
  const sliderKw = document.getElementById('slider-kw');
  const valKwSlider = document.getElementById('val-kw-slider');
  const sliderGen = document.getElementById('slider-gen');
  const valGenSlider = document.getElementById('val-gen-slider');
  const selectSortBy = document.getElementById('select-sort-by');
  const siteCardsList = document.getElementById('site-cards-list');

  // Modals & Controls
  const guidedModal = document.getElementById('guided-overview-modal');
  const btnCloseGuide = document.getElementById('btn-close-guide');
  const btnStartExplore = document.getElementById('btn-start-explore');
  const btnOpenGuide = document.getElementById('btn-open-guide');
  const btnResetFilters = document.getElementById('btn-reset-filters');
  const btnToggleBasemap = document.getElementById('btn-toggle-basemap');

  const siteEvalModal = document.getElementById('site-eval-modal');
  const btnCloseEval = document.getElementById('btn-close-eval');

  const btnToggleFilters = document.getElementById('btn-toggle-filters');
  const filtersContainer = document.getElementById('filters-container');
  const listCountBadge = document.getElementById('list-count-badge');

  // Presets
  const presetNoConstraint = document.getElementById('preset-no-constraint');
  const presetHasConstraint = document.getElementById('preset-has-constraint');
  const presetTop5 = document.getElementById('preset-top5');
  const presetEduDisaster = document.getElementById('preset-edu-disaster');

  function hideGuidedModal() {
    if (guidedModal) guidedModal.classList.remove('active');
  }

  function showGuidedModal() {
    if (guidedModal) guidedModal.classList.add('active');
  }

  // 1. Setup Listeners
  function setupImmediateListeners() {
    if (btnToggleFilters && filtersContainer) {
      if (window.innerWidth <= 900) {
        btnToggleFilters.classList.add('collapsed');
        filtersContainer.classList.add('collapsed');
      }
      btnToggleFilters.addEventListener('click', () => {
        btnToggleFilters.classList.toggle('collapsed');
        filtersContainer.classList.toggle('collapsed');
      });
    }

    const nlscWidget = document.getElementById('nlsc-basemap-widget');
    const nlscWidgetToggle = document.getElementById('nlsc-widget-toggle');
    if (nlscWidget && nlscWidgetToggle) {
      if (window.innerWidth <= 900) nlscWidget.classList.add('collapsed');
      nlscWidgetToggle.addEventListener('click', () => {
        nlscWidget.classList.toggle('collapsed');
      });
    }

    const mapLegend = document.getElementById('map-legend');
    const mapLegendToggle = document.getElementById('map-legend-toggle');
    if (mapLegend && mapLegendToggle) {
      if (window.innerWidth <= 900) mapLegend.classList.add('collapsed');
      mapLegendToggle.addEventListener('click', () => {
        mapLegend.classList.toggle('collapsed');
      });
    }

    const sidebarPanel = document.getElementById('sidebar-panel');
    const mobileSheetToggle = document.getElementById('mobile-sheet-toggle');
    const mobileSheetLabel = document.getElementById('mobile-sheet-label');
    if (sidebarPanel && mobileSheetToggle) {
      mobileSheetToggle.addEventListener('click', () => {
        const isCollapsed = sidebarPanel.classList.toggle('sheet-collapsed');
        if (mobileSheetLabel) {
          mobileSheetLabel.innerHTML = isCollapsed
            ? '<i class="fa-solid fa-chevron-up"></i> 展開篩選與清單'
            : '<i class="fa-solid fa-chevron-down"></i> 收合清單看地圖';
        }
        setTimeout(() => { if (map) map.invalidateSize(); }, 320);
      });
    }

    if (btnCloseGuide) btnCloseGuide.addEventListener('click', hideGuidedModal);
    if (btnStartExplore) btnStartExplore.addEventListener('click', hideGuidedModal);
    if (btnOpenGuide) btnOpenGuide.addEventListener('click', showGuidedModal);

    if (guidedModal) {
      guidedModal.addEventListener('click', (e) => {
        if (e.target === guidedModal) hideGuidedModal();
      });
    }

    if (siteEvalModal) {
      siteEvalModal.addEventListener('click', (e) => {
        if (e.target === siteEvalModal) siteEvalModal.classList.remove('active');
      });
    }

    if (btnCloseEval) {
      btnCloseEval.addEventListener('click', () => {
        const hv = document.getElementById('eval-hero-video');
        if (hv) hv.pause();
        siteEvalModal.classList.remove('active');
      });
    }

    // Quick Presets
    if (presetNoConstraint) {
      presetNoConstraint.addEventListener('click', () => {
        resetFilters();
        selectConstraintPill('NONE');
        hideGuidedModal();
      });
    }

    if (presetHasConstraint) {
      presetHasConstraint.addEventListener('click', () => {
        resetFilters();
        selectConstraintPill('HAS');
        hideGuidedModal();
      });
    }

    if (presetTop5) {
      presetTop5.addEventListener('click', () => {
        resetFilters();
        selectStatusPill('INCLUDED');
        sliderGen.value = 25;
        filterState.minGen = 25;
        valGenSlider.innerText = '≥ 25 千度';
        applyFilters();
        hideGuidedModal();
      });
    }

    if (presetEduDisaster) {
      presetEduDisaster.addEventListener('click', () => {
        resetFilters();
        filterState.onlyPromotion = true;
        applyFilters();
        hideGuidedModal();
      });
    }

    // Search Input
    if (inputSearch) {
      inputSearch.addEventListener('input', (e) => {
        filterState.search = e.target.value.trim().toLowerCase();
        applyFilters();
      });
    }

    // Constraint Pills (無限制因子 / 有限制因子)
    if (constraintPillsContainer) {
      constraintPillsContainer.querySelectorAll('.c-pill').forEach(pill => {
        pill.addEventListener('click', () => {
          selectConstraintPill(pill.dataset.constraint);
        });
      });
    }

    // Inclusion Status Pills
    if (statusPillsContainer) {
      statusPillsContainer.querySelectorAll('.c-pill').forEach(pill => {
        pill.addEventListener('click', () => {
          selectStatusPill(pill.dataset.status);
        });
      });
    }

    // Sort Selector
    if (selectSortBy) {
      selectSortBy.addEventListener('change', (e) => {
        filterState.sortBy = e.target.value;
        applyFilters();
      });
    }

    // kW Slider
    if (sliderKw) {
      sliderKw.addEventListener('input', (e) => {
        filterState.minKw = parseFloat(e.target.value);
        valKwSlider.innerText = `≥ ${filterState.minKw} kW`;
        applyFilters();
      });
    }

    // Annual Gen Slider (千度)
    if (sliderGen) {
      sliderGen.addEventListener('input', (e) => {
        filterState.minGen = parseFloat(e.target.value);
        valGenSlider.innerText = `≥ ${filterState.minGen} 千度`;
        applyFilters();
      });
    }

    // Reset Filters
    if (btnResetFilters) {
      btnResetFilters.addEventListener('click', resetFilters);
    }

    // Basemap Switcher
    if (btnToggleBasemap) {
      btnToggleBasemap.addEventListener('click', () => {
        const widgetEl = document.getElementById('nlsc-basemap-widget');
        if (widgetEl && widgetEl.classList.contains('collapsed')) {
          widgetEl.classList.remove('collapsed');
          return;
        }
        const order = ['nlsc_emap', 'nlsc_photo', 'nlsc_cadastral', 'nlsc_b5000'];
        const nextIdx = (order.indexOf(activeBasemap) + 1) % order.length;
        switchBasemap(order[nextIdx]);
      });
    }

    const widget = document.getElementById('nlsc-basemap-widget');
    if (widget) {
      widget.querySelectorAll('.nlsc-layer-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const targetLayer = btn.dataset.layer;
          if (targetLayer) switchBasemap(targetLayer);
        });
      });
    }
  }

  function selectConstraintPill(val) {
    if (!constraintPillsContainer) return;
    constraintPillsContainer.querySelectorAll('.c-pill').forEach(p => {
      p.classList.toggle('active', p.dataset.constraint === val);
    });
    filterState.constraint = val;
    if (hintConstraintCount) {
      hintConstraintCount.innerText = val === 'ALL' ? '全部場址' : (val === 'NONE' ? '僅無限制因子' : '僅有限制因子');
    }
    applyFilters();
  }

  function selectStatusPill(val) {
    if (!statusPillsContainer) return;
    statusPillsContainer.querySelectorAll('.c-pill').forEach(p => {
      p.classList.toggle('active', p.dataset.status === val);
    });
    filterState.status = val;
    applyFilters();
  }

  function switchBasemap(layerKey) {
    if (!map || !tileLayers[layerKey]) return;
    if (tileLayers[activeBasemap] && map.hasLayer(tileLayers[activeBasemap])) {
      map.removeLayer(tileLayers[activeBasemap]);
    }
    tileLayers[layerKey].addTo(map);
    activeBasemap = layerKey;

    const widget = document.getElementById('nlsc-basemap-widget');
    if (widget) {
      widget.querySelectorAll('.nlsc-layer-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.layer === layerKey);
      });
    }
  }

  // 2. Initialize River Chips
  function initRiverFilterChips() {
    const riversList = [
      '乾溪排水',
      '旱溪排水',
      '麻園頭溪',
      '食水嵙溪',
      '大甲溪',
      '中嵙溪支線',
      '旱坑排水',
      '牛角坑溝',
      '米粉寮支線',
      '東大溪',
      '北溝支線',
      '陽明山排水'
    ];
    if (!riverChipsContainer) return;
    riverChipsContainer.innerHTML = '';
    
    riversList.forEach(river => {
      const chip = document.createElement('div');
      chip.className = 'chip';
      chip.dataset.river = river;
      chip.innerText = river;
      chip.addEventListener('click', () => {
        if (filterState.rivers.has(river)) {
          filterState.rivers.delete(river);
          chip.classList.remove('active');
        } else {
          filterState.rivers.add(river);
          chip.classList.add('active');
        }
        applyFilters();
      });
      riverChipsContainer.appendChild(chip);
    });
  }

  // 3. Initialize Leaflet Map centered on Taichung City
  function initMap() {
    if (!document.getElementById('map')) return;

    map = L.map('map', {
      center: [24.18, 120.71],
      zoom: 11,
      zoomControl: false
    });

    L.control.zoom({ position: 'topright' }).addTo(map);

    tileLayers.nlsc_emap = L.tileLayer('https://wmts.nlsc.gov.tw/wmts/EMAP/default/GoogleMapsCompatible/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://maps.nlsc.gov.tw/" target="_blank">內政部國土測繪中心 NLSC</a>'
    });

    tileLayers.nlsc_photo = L.tileLayer('https://wmts.nlsc.gov.tw/wmts/PHOTO2/default/GoogleMapsCompatible/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://maps.nlsc.gov.tw/" target="_blank">內政部國土測繪中心 NLSC</a>'
    });

    const cadastralTiles = L.tileLayer('https://wmts.nlsc.gov.tw/wmts/LAND_OPENDATA/default/GoogleMapsCompatible/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://maps.nlsc.gov.tw/" target="_blank">內政部國土測繪中心 NLSC</a>'
    });
    tileLayers.nlsc_cadastral = L.layerGroup([
      tileLayers.nlsc_emap,
      cadastralTiles
    ]);

    tileLayers.nlsc_b5000 = L.tileLayer('https://wmts.nlsc.gov.tw/wmts/B5000/default/GoogleMapsCompatible/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://maps.nlsc.gov.tw/" target="_blank">內政部國土測繪中心 NLSC</a>'
    });

    activeBasemap = 'nlsc_emap';
    tileLayers.nlsc_emap.addTo(map);
    markersGroup = L.layerGroup().addTo(map);
  }

  function resetFilters() {
    filterState.constraint = 'ALL';
    filterState.status = 'ALL';
    filterState.rivers.clear();
    filterState.minKw = 0;
    filterState.minGen = 0;
    filterState.search = '';
    filterState.onlyPromotion = false;
    filterState.sortBy = 'rank';

    if (inputSearch) inputSearch.value = '';
    if (sliderKw) sliderKw.value = 0;
    if (valKwSlider) valKwSlider.innerText = '≥ 0 kW';
    if (sliderGen) sliderGen.value = 0;
    if (valGenSlider) valGenSlider.innerText = '≥ 0 千度';
    if (selectSortBy) selectSortBy.value = 'rank';

    if (constraintPillsContainer) {
      constraintPillsContainer.querySelectorAll('.c-pill').forEach(p => {
        p.classList.toggle('active', p.dataset.constraint === 'ALL');
      });
    }
    if (statusPillsContainer) {
      statusPillsContainer.querySelectorAll('.c-pill').forEach(p => {
        p.classList.toggle('active', p.dataset.status === 'ALL');
      });
    }
    if (hintConstraintCount) hintConstraintCount.innerText = '全部場址';
    if (riverChipsContainer) {
      riverChipsContainer.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
    }

    applyFilters();
  }

  // 4. Apply Filters & Sorting
  function applyFilters() {
    filteredSites = allSites.filter(site => {
      // Constraint filter
      if (filterState.constraint === 'NONE' && site.has_constraint) return false;
      if (filterState.constraint === 'HAS' && !site.has_constraint) return false;

      // Included / Excluded filter
      if (filterState.status === 'INCLUDED' && site.excluded) return false;
      if (filterState.status === 'EXCLUDED' && !site.excluded) return false;

      // Promotion filter
      if (filterState.onlyPromotion && (!site.promotion_factors || site.promotion_factors === '-')) return false;

      // River filter
      if (filterState.rivers.size > 0 && !Array.from(filterState.rivers).some(r => site.river.includes(r))) return false;

      // Sliders
      if (site.capacity_kw < filterState.minKw) return false;
      if (site.annual_gen_kwh < filterState.minGen) return false;

      // Search text
      if (filterState.search) {
        const haystack = [
          site.title,
          site.river,
          site.district_village,
          site.location_desc,
          site.grid_distance,
          site.ecology_items,
          site.notes
        ].join(' ').toLowerCase();
        if (!haystack.includes(filterState.search)) return false;
      }

      return true;
    });

    // Sort filtered sites
    filteredSites.sort((a, b) => {
      if (filterState.sortBy === 'rank') {
        if (a.rank !== b.rank) return a.rank - b.rank;
        return a.site_id - b.site_id;
      } else if (filterState.sortBy === 'site_id') {
        return a.site_id - b.site_id;
      } else if (filterState.sortBy === 'kw_desc') {
        return b.capacity_kw - a.capacity_kw;
      } else if (filterState.sortBy === 'head_desc') {
        return b.head_val - a.head_val;
      }
      return 0;
    });

    updateKpiRibbon();
    renderMapMarkers();
    renderSiteCards();
  }

  // 5. Update KPI Ribbon (only sum included sites for power/carbon so excluded low-flow estimates do not distort totals)
  function updateKpiRibbon() {
    if (!kpiCount) return;
    const totalCount = filteredSites.length;
    const validSites = filteredSites.filter(s => !s.excluded);
    const totalKw = validSites.reduce((sum, s) => sum + s.capacity_kw, 0);
    const totalGen = validSites.reduce((sum, s) => sum + s.annual_gen_kwh, 0);
    const totalCarbon = validSites.reduce((sum, s) => sum + (s.carbon_kg || 0), 0);

    kpiCount.innerText = `${totalCount} / ${allSites.length}`;
    kpiKw.innerText = `${totalKw.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kW`;
    kpiGen.innerText = `${totalGen.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} 千度`;
    if (kpiCarbon) {
      kpiCarbon.innerText = `${totalCarbon.toLocaleString()} kg`;
    }
    if (listCountBadge) {
      listCountBadge.innerText = `${totalCount} 個場址`;
    }
  }

  function getSiteStatusColor(site) {
    if (site.excluded) return '#ff416c';         // 流量過低未列入成果
    if (site.has_constraint) return '#f6d365';   // 有限制因子
    return '#00f2fe';                            // 無限制因子
  }

  // 6. Render Map Markers
  function renderMapMarkers() {
    if (!markersGroup) return;
    markersGroup.clearLayers();

    filteredSites.forEach(site => {
      if (site.lat && site.lng) {
        const color = getSiteStatusColor(site);
        const size = site.excluded ? 28 : Math.max(28, Math.min(44, 28 + (site.capacity_kw / 6)));
        const badgeText = site.excluded ? '未列' : site.rank;

        const customIcon = L.divIcon({
          className: 'custom-marker-wrapper',
          html: `
            <div class="custom-leaflet-marker" style="width: ${size}px; height: ${size}px; color: ${color};">
              <div class="marker-inner" style="background: ${color}; font-size: ${site.excluded ? '9px' : '11px'};">
                ${badgeText}
              </div>
            </div>
          `,
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2]
        });

        const marker = L.marker([site.lat, site.lng], { icon: customIcon });
        const statusTag = site.excluded
          ? '<span style="color:#ff416c;font-weight:700;">未列入成果（流量過低）</span>'
          : (site.has_constraint
              ? '<span style="color:#d97706;font-weight:700;">有限制因子</span>'
              : '<span style="color:#0284c7;font-weight:700;">無限制因子</span>');

        const popupHtml = `
          <div style="min-width: 235px; font-family: 'Noto Sans TC', sans-serif;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
              <span style="background:#0f172a; color:#00f2fe; padding:2px 6px; border-radius:4px; font-size:11px; font-weight:700;">${site.rank_label}</span>
              <span style="font-size:11px; color:#64748b;">編號 #${String(site.site_id).padStart(2, '0')}</span>
            </div>
            <div style="font-weight: 700; font-size: 14px; margin-bottom: 4px; color: #0b0f19;">${site.title}</div>
            <div style="font-size: 12px; color: #475569; margin-bottom: 8px;">${site.river} · ${statusTag}</div>
            <div style="background: #f1f5f9; padding: 6px 10px; border-radius: 6px; font-size: 12px; margin-bottom: 8px; color: #1e293b;">
              <div>有效水頭：<strong>${site.head_text}</strong></div>
              <div>裝置容量：<strong>${site.capacity_kw.toFixed(2)} kW</strong></div>
              <div>年發電量：<strong>${site.annual_gen_kwh.toFixed(2)} 千度/年</strong></div>
            </div>
            <button onclick="window.openSiteModal(${site.site_id})" style="width: 100%; background: #00f2fe; color: #0b0f19; border: none; padding: 7px; border-radius: 4px; font-weight: 700; font-size: 12px; cursor: pointer;">
              查看完整初評表 <i class="fa-solid fa-chevron-right"></i>
            </button>
          </div>
        `;

        marker.bindPopup(popupHtml);
        markersGroup.addLayer(marker);
      }
    });
  }

  // 7. Render Sidebar Site Cards
  function renderSiteCards() {
    if (!siteCardsList) return;
    siteCardsList.innerHTML = '';

    if (filteredSites.length === 0) {
      siteCardsList.innerHTML = `
        <div style="text-align: center; color: var(--text-muted); padding: 40px 20px;">
          <i class="fa-solid fa-filter-circle-xmark" style="font-size: 36px; margin-bottom: 12px; color: var(--text-dim);"></i>
          <p>無符合條件之場址，請嘗試調整篩選條件。</p>
        </div>
      `;
      return;
    }

    filteredSites.forEach(site => {
      const card = document.createElement('div');
      const statusClass = site.excluded ? 'status-excl' : (site.has_constraint ? 'status-warn' : 'status-clean');
      card.className = `site-card ${statusClass}`;

      const badgeHtml = site.excluded
        ? `<span class="constraint-badge excl">未列入成果</span>`
        : (site.has_constraint
            ? `<span class="constraint-badge warn"><i class="fa-solid fa-triangle-exclamation"></i> 有限制因子</span>`
            : `<span class="constraint-badge clean"><i class="fa-solid fa-circle-check"></i> 無限制因子</span>`);

      card.innerHTML = `
        <div class="card-top">
          <div class="card-title">
            <span class="card-rank ${site.excluded ? 'excl' : ''}">${site.rank_label}</span>
            <span class="title-text">${site.title}</span>
          </div>
          ${badgeHtml}
        </div>

        <div class="card-metrics">
          <div class="metric-cell">
            <span class="metric-lbl">有效水頭</span>
            <span class="metric-val">${site.head_val.toFixed(2)} m</span>
          </div>
          <div class="metric-cell">
            <span class="metric-lbl">裝置容量</span>
            <span class="metric-val">${site.capacity_kw.toFixed(2)} kW</span>
          </div>
          <div class="metric-cell">
            <span class="metric-lbl">年發電量</span>
            <span class="metric-val">${site.annual_gen_kwh.toFixed(2)} 千度</span>
          </div>
        </div>

        <div class="card-footer">
          <div class="river-tag">
            <i class="fa-solid fa-water"></i> <strong>${site.river}</strong>
            <span style="color: var(--text-dim);">| 編號 #${String(site.site_id).padStart(2, '0')}</span>
          </div>
          <div class="click-hint">詳細初評表 <i class="fa-solid fa-angle-right"></i></div>
        </div>

        ${site.notes ? `
          <div class="card-notes-alert">
            <i class="fa-solid fa-triangle-exclamation"></i>
            <span>${site.notes}</span>
          </div>
        ` : ''}
      `;

      card.addEventListener('click', () => {
        if (site.lat && site.lng && map) {
          map.flyTo([site.lat, site.lng], 15, { duration: 1.1 });
        }
        openSiteEvalModal(site);
      });

      siteCardsList.appendChild(card);
    });
  }

  // 8. Open Full Site Evaluation Modal
  function openSiteEvalModal(site) {
    if (!siteEvalModal) return;
    
    document.getElementById('eval-modal-title').innerText = site.title;
    const rankBadge = document.getElementById('eval-modal-rank-badge');
    rankBadge.innerText = site.rank_label;
    rankBadge.className = `rank-pill-lg ${site.excluded ? 'excl' : ''}`;

    const cBadge = document.getElementById('eval-modal-constraint-badge');
    if (site.excluded) {
      cBadge.className = 'constraint-badge excl';
      cBadge.innerHTML = '流量過低未列入成果';
    } else if (site.has_constraint) {
      cBadge.className = 'constraint-badge warn';
      cBadge.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> 有限制因子';
    } else {
      cBadge.className = 'constraint-badge clean';
      cBadge.innerHTML = '<i class="fa-solid fa-circle-check"></i> 無限制因子';
    }

    // Photo & Video Gallery (4 套繪圖資 + 現勘影片)
    const imgLabels = ['平面位置圖', '地籍地權套繪圖', '生態及環境套繪圖', '饋線及交通套繪圖'];
    const heroImg = document.getElementById('eval-hero-img');
    const heroVideo = document.getElementById('eval-hero-video');
    const thumbsRow = document.getElementById('eval-thumbs-row');
    thumbsRow.innerHTML = '';

    if (heroVideo) {
      heroVideo.pause();
      heroVideo.style.display = 'none';
      heroVideo.src = '';
    }
    if (heroImg) {
      heroImg.style.display = 'block';
    }

    const hasImages = site.images && site.images.length > 0;
    const hasVideos = site.videos && site.videos.length > 0;

    if (hasImages || hasVideos) {
      if (hasImages) {
        heroImg.src = site.images[0];
        heroImg.onerror = () => {
          if (!hasVideos) document.getElementById('gallery-section').style.display = 'none';
        };
        site.images.forEach((imgUrl, idx) => {
          const thumb = document.createElement('div');
          thumb.className = `thumb-item ${idx === 0 ? 'active' : ''}`;
          thumb.title = imgLabels[idx] || `圖資 ${idx + 1}`;
          thumb.innerHTML = `<img src="${imgUrl}" alt="${imgLabels[idx] || '套繪圖'}" />`;
          thumb.addEventListener('click', () => {
            if (heroVideo) {
              heroVideo.pause();
              heroVideo.style.display = 'none';
            }
            heroImg.style.display = 'block';
            heroImg.src = imgUrl;
            thumbsRow.querySelectorAll('.thumb-item').forEach(t => t.classList.remove('active'));
            thumb.classList.add('active');
          });
          thumbsRow.appendChild(thumb);
        });
      }

      if (hasVideos) {
        site.videos.forEach((vidObj, vIdx) => {
          const thumb = document.createElement('div');
          thumb.className = `thumb-item video-thumb ${(!hasImages && vIdx === 0) ? 'active' : ''}`;
          thumb.title = vidObj.label || `現勘影片 ${vIdx + 1}`;
          thumb.innerHTML = `
            <div class="video-thumb-inner">
              <i class="fa-solid fa-circle-play"></i>
              <span>現勘影片 ${vIdx + 1}</span>
            </div>
          `;
          thumb.addEventListener('click', () => {
            heroImg.style.display = 'none';
            if (heroVideo) {
              heroVideo.style.display = 'block';
              heroVideo.src = vidObj.src;
              heroVideo.play().catch(() => {});
            }
            thumbsRow.querySelectorAll('.thumb-item').forEach(t => t.classList.remove('active'));
            thumb.classList.add('active');
          });
          thumbsRow.appendChild(thumb);

          if (!hasImages && vIdx === 0 && heroVideo) {
            heroImg.style.display = 'none';
            heroVideo.style.display = 'block';
            heroVideo.src = vidObj.src;
          }
        });
      }

      document.getElementById('gallery-section').style.display = 'flex';
    } else {
      document.getElementById('gallery-section').style.display = 'none';
    }

    // Populate Table Fields
    document.getElementById('ev-rank-text').innerText = `${site.rank_label}（盤點彙整表編號：${String(site.site_id).padStart(2, '0')}）`;
    const constraintEl = document.getElementById('ev-constraint-detail');
    if (site.has_constraint) {
      constraintEl.innerHTML = `<span style="color: var(--accent-gold); font-weight: 700;">有限制因子：</span>${site.notes}`;
    } else {
      constraintEl.innerHTML = `<span style="color: var(--primary-cyan); font-weight: 700;">無限制因子</span>（公有地或未登錄地、免環評、無敏感物種限制）`;
    }

    document.getElementById('ev-location').innerText = site.location_desc || '-';
    document.getElementById('ev-district').innerText = site.district_village || '-';
    document.getElementById('ev-coord').innerText = `${site.twd97_coord} ｜ WGS84: ${site.lat.toFixed(6)}, ${site.lng.toFixed(6)}`;
    document.getElementById('ev-river').innerText = site.watershed_area && site.watershed_area !== '-'
      ? `${site.river}（集水面積：${site.watershed_area}）`
      : site.river;
    document.getElementById('ev-land-use').innerText = site.land_use || '-';
    document.getElementById('ev-struct').innerText = site.structure_type || '-';
    document.getElementById('ev-dev-type').innerText = site.development_type || '-';

    document.getElementById('ev-q50').innerText = site.q50_text;
    document.getElementById('ev-head').innerText = site.head_text;
    document.getElementById('ev-kw').innerText = `${site.capacity_kw.toFixed(2)} kW`;
    document.getElementById('ev-gen').innerText = `${site.annual_gen_kwh.toFixed(2)} 千度/年`;
    document.getElementById('ev-carbon').innerText = site.excluded
      ? '不列入計算（流量過低）'
      : `${site.carbon_kg.toLocaleString()} kg CO₂e/年`;

    document.getElementById('ev-cadastral').innerText = site.cadastral || '-';
    document.getElementById('ev-land-owner').innerText = site.land_owner || '-';
    document.getElementById('ev-indigenous').innerText = site.indigenous_land || '否';
    document.getElementById('ev-land-manager').innerText = site.land_manager || '-';
    document.getElementById('ev-struct-manager').innerText = site.struct_manager || '-';

    document.getElementById('ev-ecology').innerText = site.ecology_items || '無';
    const eiaEl = document.getElementById('ev-eia');
    eiaEl.innerText = site.eia_status;
    eiaEl.style.color = site.eia_required ? 'var(--accent-gold)' : 'var(--accent-green)';

    document.getElementById('ev-grid').innerText = site.grid_distance || '-';
    document.getElementById('ev-road').innerText = site.road_distance || '-';
    document.getElementById('ev-promotion').innerText = site.promotion_factors || '-';

    siteEvalModal.classList.add('active');
  }

  window.openSiteModal = function(siteId) {
    const site = allSites.find(s => s.site_id === siteId);
    if (site) openSiteEvalModal(site);
  };

  // Start
  setupImmediateListeners();
  initMap();
  initRiverFilterChips();
  applyFilters();
});

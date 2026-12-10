'use strict';

(function () {
  const ns = window.GachaLuck;
  if (!ns || !ns.GamesData || !ns.PityEngine || !ns.GeometricEngine || !ns.Statistics || !ns.Chart) {
    return;
  }

  const GamesData = ns.GamesData;
  const PityEngine = ns.PityEngine;
  const GeometricEngine = ns.GeometricEngine;
  const Statistics = ns.Statistics;
  const Chart = ns.Chart;

  const HOYO_BANNER_MAP = Object.freeze({
    genshin: { char: 'genshin-char', weapon: 'genshin-weapon' },
    hsr: { char: 'hsr-char', weapon: 'hsr-lc' },
    zzz: { char: 'zzz-agent', weapon: 'zzz-wengine' }
  });

  const state = {
    gameId: 'hoyoverse',
    bannerId: 'genshin-char',
    hoyoTitle: 'genshin',
    hoyoKind: 'char',
    guaranteed: false,
    radianceLosses: 0,
    initialStack: 0,
    userPulls: 76,
    chartMode: 'cdf'
  };

  // Cache DOM references
  const dom = {
    body: document.body,
    siteFavicon: document.getElementById('site-favicon'),
    heroLogo: document.getElementById('hero-logo'),
    themeToggle: document.getElementById('theme-toggle'),
    themeToggleIcon: document.getElementById('theme-toggle-icon'),
    themeToggleLabel: document.getElementById('theme-toggle-label'),
    gameTabs: Array.prototype.slice.call(document.querySelectorAll('[data-game-tab]')),
    otherGameWrap: document.getElementById('other-game-wrap'),
    otherGameTrigger: document.getElementById('other-game-trigger'),
    otherTabKicker: document.getElementById('other-tab-kicker'),
    otherTabTitle: document.getElementById('other-tab-title'),
    otherGameMenu: document.getElementById('other-game-menu'),
    hoyoSubSelector: document.getElementById('hoyo-sub-selector'),
    hoyoTitleButtons: Array.prototype.slice.call(document.querySelectorAll('[data-hoyo-title]')),
    hoyoKindButtons: Array.prototype.slice.call(document.querySelectorAll('[data-hoyo-kind]')),
    nikkeSubSelector: document.getElementById('nikke-sub-selector'),
    nikkeBannerButtons: Array.prototype.slice.call(document.querySelectorAll('[data-nikke-banner]')),
    wuwaSubSelector: document.getElementById('wuwa-sub-selector'),
    wuwaBannerButtons: Array.prototype.slice.call(document.querySelectorAll('[data-wuwa-banner]')),
    gfl2SubSelector: document.getElementById('gfl2-sub-selector'),
    gfl2BannerButtons: Array.prototype.slice.call(document.querySelectorAll('[data-gfl2-banner]')),
    limbusSubSelector: document.getElementById('limbus-sub-selector'),
    limbusBannerButtons: Array.prototype.slice.call(document.querySelectorAll('[data-limbus-banner]')),
    apSubSelector: document.getElementById('ap-sub-selector'),
    apBannerButtons: Array.prototype.slice.call(document.querySelectorAll('[data-ap-banner]')),
    bannerRatePill: document.getElementById('banner-rate-pill'),
    pityGuaranteeGroup: document.getElementById('pity-guarantee-group'),
    guaranteeButtons: Array.prototype.slice.call(document.querySelectorAll('[data-guarantee]')),
    radianceGroup: document.getElementById('radiance-group'),
    radianceButtons: Array.prototype.slice.call(document.querySelectorAll('[data-radiance]')),
    initialStackGroup: document.getElementById('initial-stack-group'),
    initialStackLabel: document.getElementById('initial-stack-label'),
    initialStackRange: document.getElementById('initial-stack-range'),
    initialStackInput: document.getElementById('initial-stack-input'),
    initialStackSlider: document.getElementById('initial-stack-slider'),
    pullsInput: document.getElementById('pulls-input'),
    pullsSlider: document.getElementById('pulls-slider'),
    pullsRange: document.getElementById('pulls-range'),
    quickPresets: document.getElementById('quick-presets'),
    inputError: document.getElementById('input-error'),
    stepButtons: Array.prototype.slice.call(document.querySelectorAll('[data-step-target]')),
    chartModeButtons: Array.prototype.slice.call(document.querySelectorAll('[data-chart-mode]')),
    chartSubtitle: document.getElementById('chart-subtitle'),
    chartContainer: document.getElementById('chart-container'),
    chartHoverReadout: document.getElementById('chart-hover-readout'),
    tierBadge: document.getElementById('tier-badge'),
    headlinePercentile: document.getElementById('headline-percentile'),
    headlineSubtext: document.getElementById('headline-subtext'),
    summaryPullsValue: document.getElementById('summary-pulls-value'),
    summaryTotalStack: document.getElementById('summary-total-stack'),
    exactHitProb: document.getElementById('exact-hit-prob'),
    breakdownBarContainer: document.getElementById('breakdown-bar-container'),
    statLuckier: document.getElementById('stat-luckier'),
    legendSameLabel: document.getElementById('legend-same-label'),
    statSame: document.getElementById('stat-same'),
    statUnluckier: document.getElementById('stat-unluckier'),
    kpiExpected: document.getElementById('kpi-expected'),
    kpiExpectedDiff: document.getElementById('kpi-expected-diff'),
    kpiMedian: document.getElementById('kpi-median'),
    kpiMedianDiff: document.getElementById('kpi-median-diff'),
    kpiMilestoneLabel: document.getElementById('kpi-milestone-label'),
    kpiMilestoneValue: document.getElementById('kpi-milestone-value'),
    kpiMilestoneNote: document.getElementById('kpi-milestone-note'),
    assumptionsList: document.getElementById('assumptions-list')
  };

  function getCurrentBanner() {
    return GamesData.getBanner(state.gameId, state.bannerId);
  }

  function getMaxInitialStack(banner) {
    if (banner.engine === 'pity') {
      return banner.hardPity - 1;
    }
    if (banner.engine === 'ba-stack') {
      return banner.hardPityPull - 1;
    }
    return 0;
  }

  function getEffectiveRadianceWinRate(banner) {
    if (!banner.supportsCapturingRadiance) return null;
    if (state.guaranteed) return null;
    const key = String(state.radianceLosses);
    if (Object.prototype.hasOwnProperty.call(GamesData.CAPTURING_RADIANCE_RATES, key)) {
      return GamesData.CAPTURING_RADIANCE_RATES[key];
    }
    return banner.featuredWinRate;
  }

  function getMaxPullsForCurrentState(banner) {
    if (banner.engine === 'pity') {
      const remainingFirst = banner.hardPity - state.initialStack;
      const radianceWin = getEffectiveRadianceWinRate(banner);
      const effectiveWin = (state.guaranteed || banner.alwaysGuaranteed)
        ? 1.0
        : (radianceWin !== null ? radianceWin : banner.featuredWinRate);
      return effectiveWin >= 1.0 ? remainingFirst : remainingFirst + banner.hardPity;
    }
    if (banner.engine === 'ba-stack') {
      return banner.hardPityPull - state.initialStack;
    }
    if (banner.engine === 'capped-geometric') {
      return banner.hardPityPull;
    }
    return banner.maxAllowedPulls || 1000;
  }

  function renderOtherGameMenu() {
    const ids = GamesData.OTHER_GAME_IDS || [];
    const fragment = document.createDocumentFragment();

    for (let i = 0; i < ids.length; i += 1) {
      const game = GamesData.getGame(ids[i]);
      if (!game) continue;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'other-menu-item';
      btn.setAttribute('role', 'menuitem');
      btn.setAttribute('data-other-game', game.id);

      const dot = document.createElement('span');
      dot.className = 'other-menu-dot';
      dot.setAttribute('data-game-dot', game.id);
      btn.appendChild(dot);

      const textWrap = document.createElement('span');
      textWrap.className = 'other-menu-text';

      const title = document.createElement('span');
      title.className = 'other-menu-title';
      title.textContent = game.name;
      textWrap.appendChild(title);

      const meta = document.createElement('span');
      meta.className = 'other-menu-meta';
      meta.textContent = game.menuMeta || '';
      textWrap.appendChild(meta);

      btn.appendChild(textWrap);
      btn.addEventListener('click', function () {
        closeOtherMenu(true);
        handleGameSwitch(game.id);
      });

      fragment.appendChild(btn);
    }

    dom.otherGameMenu.replaceChildren(fragment);
  }

  function syncOtherMenuState() {
    const activeGame = GamesData.getGame(state.gameId);
    const isOtherActive = Boolean(activeGame && activeGame.isOtherGame);

    dom.otherGameTrigger.classList.toggle('is-active', isOtherActive);
    if (isOtherActive) {
      dom.otherGameTrigger.setAttribute('data-active-other', activeGame.id);
      dom.otherTabKicker.textContent = activeGame.kicker || 'MORE';
      dom.otherTabTitle.textContent = (activeGame.shortName || activeGame.name) + ' ▾';
    } else {
      dom.otherGameTrigger.removeAttribute('data-active-other');
      dom.otherTabKicker.textContent = 'MORE';
      dom.otherTabTitle.textContent = '기타 ▾';
    }

    const menuItems = dom.otherGameMenu.querySelectorAll('[data-other-game]');
    for (let i = 0; i < menuItems.length; i += 1) {
      const item = menuItems[i];
      item.classList.toggle('is-active', item.getAttribute('data-other-game') === state.gameId);
    }
  }

  function closeOtherMenu(suppressHoverUntilLeave) {
    dom.otherGameWrap.classList.remove('is-open');
    dom.otherGameTrigger.setAttribute('aria-expanded', 'false');
    if (suppressHoverUntilLeave) {
      dom.otherGameWrap.classList.add('is-closing');
      if (document.activeElement && dom.otherGameWrap.contains(document.activeElement)) {
        document.activeElement.blur();
      }
    }
  }

  function renderQuickPresets(banner, maxPulls) {
    const fragment = document.createDocumentFragment();
    const presets = banner.presets || [];
    for (let i = 0; i < presets.length; i += 1) {
      const p = presets[i];
      if (p < 1 || p > maxPulls) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-btn';
      btn.setAttribute('data-preset-pull', String(p));
      btn.textContent = p + '회';
      btn.addEventListener('click', function () {
        state.userPulls = p;
        dom.pullsInput.value = String(p);
        dom.pullsSlider.value = String(Math.min(Number(dom.pullsSlider.max), p));
        clearError();
        recalculateAndRender();
      });
      fragment.appendChild(btn);
    }
    dom.quickPresets.replaceChildren(fragment);
  }

  function renderAssumptions(banner) {
    const fragment = document.createDocumentFragment();
    const items = banner.assumptions || [];
    for (let i = 0; i < items.length; i += 1) {
      const li = document.createElement('li');
      li.textContent = items[i];
      fragment.appendChild(li);
    }
    dom.assumptionsList.replaceChildren(fragment);
  }

  function showError(message) {
    dom.inputError.textContent = message;
    dom.inputError.classList.remove('is-hidden');
  }

  function clearError() {
    dom.inputError.textContent = '';
    dom.inputError.classList.add('is-hidden');
  }

  function syncControlsVisibility(banner) {
    dom.bannerRatePill.textContent = banner.shortRate;

    const isHoyo = state.gameId === 'hoyoverse';
    const isNikke = state.gameId === 'nikke';
    const isWuwa = state.gameId === 'wuwa';
    const isGfl2 = state.gameId === 'gfl2';
    const isLimbus = state.gameId === 'limbus';
    const isAp = state.gameId === 'azur-promilia';
    const isPity = banner.engine === 'pity';
    const isBa = banner.engine === 'ba-stack';
    const showGuarantee = isPity && !banner.alwaysGuaranteed;
    const showRadiance = isPity && banner.supportsCapturingRadiance && !state.guaranteed;

    dom.hoyoSubSelector.classList.toggle('is-hidden', !isHoyo);
    dom.nikkeSubSelector.classList.toggle('is-hidden', !isNikke);
    dom.wuwaSubSelector.classList.toggle('is-hidden', !isWuwa);
    dom.gfl2SubSelector.classList.toggle('is-hidden', !isGfl2);
    dom.limbusSubSelector.classList.toggle('is-hidden', !isLimbus);
    dom.apSubSelector.classList.toggle('is-hidden', !isAp);
    dom.pityGuaranteeGroup.classList.toggle('is-hidden', !showGuarantee);
    dom.radianceGroup.classList.toggle('is-hidden', !showRadiance);
    dom.initialStackGroup.classList.toggle('is-hidden', !isPity && !isBa);

    if (isPity) {
      const maxStack = getMaxInitialStack(banner);
      dom.initialStackLabel.textContent = '기존 누적 스택';
      dom.initialStackRange.textContent = '0 ~ ' + maxStack + '회';
      dom.initialStackInput.max = String(maxStack);
    } else if (isBa) {
      const maxStack = getMaxInitialStack(banner);
      dom.initialStackLabel.textContent = '기존 이월 모집 스택';
      dom.initialStackRange.textContent = '0 ~ ' + maxStack + '회';
      dom.initialStackInput.max = String(maxStack);
    }

    // Clamp initialStack to valid range for current banner
    const maxInit = getMaxInitialStack(banner);
    if (state.initialStack > maxInit) {
      state.initialStack = maxInit;
      dom.initialStackInput.value = String(state.initialStack);
    }
    if (!isPity && !isBa) {
      state.initialStack = 0;
      dom.initialStackInput.value = '0';
    }
    dom.initialStackSlider.max = String(maxInit);
    dom.initialStackSlider.value = String(state.initialStack);

    const maxPulls = getMaxPullsForCurrentState(banner);
    dom.pullsInput.max = String(maxPulls);
    const sliderMax = banner.engine === 'nikke-geometric'
      ? Math.max(300, Math.min(maxPulls, state.userPulls))
      : maxPulls;
    dom.pullsSlider.max = String(sliderMax);

    if (banner.engine === 'nikke-geometric') {
      dom.pullsRange.textContent = '1 ~ ' + maxPulls + '회 (200회 초과 가능)';
    } else {
      dom.pullsRange.textContent = '1 ~ ' + maxPulls + '회';
    }

    if (state.userPulls > maxPulls) {
      state.userPulls = maxPulls;
      dom.pullsInput.value = String(state.userPulls);
    }
    dom.pullsSlider.value = String(Math.min(sliderMax, state.userPulls));

    renderQuickPresets(banner, maxPulls);
    renderAssumptions(banner);
  }

  function buildCurrentDistribution(banner) {
    if (banner.engine === 'pity') {
      return PityEngine.buildFeaturedDistribution(banner, {
        initialPity: 0,
        guaranteed: Boolean(state.guaranteed || banner.alwaysGuaranteed),
        winRateOverride: getEffectiveRadianceWinRate(banner)
      });
    }
    if (banner.engine === 'ba-stack') {
      return GeometricEngine.buildBlueArchiveStackDistribution(banner, {
        initialStack: 0
      });
    }
    if (banner.engine === 'capped-geometric') {
      return GeometricEngine.buildCappedGeometricDistribution(banner);
    }
    return GeometricEngine.buildUncappedGeometricDistribution(banner, {
      userPulls: state.userPulls
    });
  }

  function formatDelta(diff) {
    const abs = Math.abs(diff);
    if (abs < 0.05) {
      return { text: '거의 정확히 일치', cls: '' };
    }
    if (diff < 0) {
      return { text: abs.toFixed(1) + '회 덜 소모 (유리)', cls: 'is-positive' };
    }
    return { text: abs.toFixed(1) + '회 더 소모 (불리)', cls: 'is-negative' };
  }

  function recalculateAndRender() {
    const banner = getCurrentBanner();
    if (!banner) return;

    syncControlsVisibility(banner);

    const distribution = buildCurrentDistribution(banner);
    const totalPulls = state.initialStack + state.userPulls;
    const evaluation = Statistics.evaluateLuck(distribution, totalPulls);

    // Update Summary Card
    dom.tierBadge.className = 'tier-badge ' + evaluation.tier.className;
    dom.tierBadge.textContent = evaluation.tier.label;
    dom.headlinePercentile.textContent = evaluation.headline;

    const bottomInfo = evaluation.isCeilingSpike || evaluation.isMidSpike
      ? evaluation.tier.message
      : evaluation.tier.message + ' (하위 ' + Statistics.formatPercent(evaluation.bottomPercent) + ')';
    dom.headlineSubtext.textContent = bottomInfo;

    if (state.initialStack > 0) {
      dom.summaryPullsValue.textContent = '총 ' + totalPulls + '회';
      dom.summaryTotalStack.textContent = '기존 ' + state.initialStack + ' + 이번 ' + state.userPulls + '회';
    } else if (banner.showSaintQuartz) {
      dom.summaryPullsValue.textContent = state.userPulls + '회';
      const paidPulls = state.userPulls - Math.floor(state.userPulls / 11);
      dom.summaryTotalStack.textContent = '약 ' + (paidPulls * 3) + ' 성정석 (10+1 기준)';
    } else if (banner.engine === 'nikke-geometric') {
      dom.summaryPullsValue.textContent = state.userPulls + '회';
      dom.summaryTotalStack.textContent = state.userPulls > 200 ? '200회 마일리지 기준 초과' : '순수 독립 확률 기준';
    } else if (banner.engine === 'capped-geometric') {
      dom.summaryPullsValue.textContent = state.userPulls + '회';
      dom.summaryTotalStack.textContent = banner.hardPityPull + '회 천장 기준 (비이월)';
    } else {
      dom.summaryPullsValue.textContent = state.userPulls + '회';
      dom.summaryTotalStack.textContent = (state.guaranteed || banner.alwaysGuaranteed) ? '확정 천장 기준' : '0스택 시작 기준';
    }

    dom.exactHitProb.textContent = state.initialStack > 0
      ? '정확히 총 ' + totalPulls + '회째에 획득할 확률: ' + Statistics.formatPercent(evaluation.samePercent)
      : '정확히 ' + state.userPulls + '회째에 획득할 확률: ' + Statistics.formatPercent(evaluation.samePercent);

    // 3-Way Breakdown
    Chart.renderBreakdownBar(dom.breakdownBarContainer, evaluation);
    dom.statLuckier.textContent = Statistics.formatPercent(evaluation.luckierPercent);
    dom.legendSameLabel.textContent = evaluation.sameLegendLabel;
    dom.statSame.textContent = Statistics.formatPercent(evaluation.samePercent);
    dom.statUnluckier.textContent = Statistics.formatPercent(evaluation.unluckierPercent);

    // KPI Tiles
    dom.kpiExpected.textContent = evaluation.expectedPulls.toFixed(1) + '회';
    const expDelta = formatDelta(evaluation.diffFromExpected);
    dom.kpiExpectedDiff.textContent = expDelta.text;
    dom.kpiExpectedDiff.className = 'kpi-delta ' + expDelta.cls;

    dom.kpiMedian.textContent = evaluation.medianPulls + '회';
    const medDelta = formatDelta(evaluation.diffFromMedian);
    dom.kpiMedianDiff.textContent = medDelta.text;
    dom.kpiMedianDiff.className = 'kpi-delta ' + medDelta.cls;

    dom.kpiMilestoneLabel.textContent = distribution.kpiMilestone.label;
    dom.kpiMilestoneValue.textContent = distribution.kpiMilestone.value;
    dom.kpiMilestoneNote.textContent = distribution.kpiMilestone.note;

    // Chart Subtitle & Default Readout
    dom.chartSubtitle.textContent = state.chartMode === 'cdf'
      ? '특정 횟수 이하에서 획득한 누적 비율(상위 %)을 곡선으로 표시합니다.'
      : '각 시도 횟수별 획득 확률(PMF) 분포와 평균·중앙값·내 위치를 표시합니다.';

    const defaultHoverText = '그래프 위에 마우스를 올리면 해당 횟수의 정확한 확률과 누적 상위 %를 확인할 수 있습니다.';
    dom.chartHoverReadout.textContent = defaultHoverText;

    Chart.renderDistributionChart(dom.chartContainer, {
      distribution: distribution,
      userPulls: totalPulls,
      mode: state.chartMode,
      onHover: function (pull, pmfVal, cdfVal) {
        if (pull === null) {
          dom.chartHoverReadout.textContent = defaultHoverText;
          return;
        }
        dom.chartHoverReadout.textContent =
          pull + '회 — 해당 횟수 확률 ' +
          Statistics.formatPercent(pmfVal * 100) +
          ' · 누적 상위 ' +
          Statistics.formatPercent(cdfVal * 100);
      }
    });
  }

  function parseStrictInt(rawValue) {
    const trimmed = String(rawValue).trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) ? parsed : null;
  }

  function handleGameSwitch(nextGameId) {
    const game = GamesData.getGame(nextGameId);
    if (!game) return;

    state.gameId = game.id;
    state.bannerId = game.defaultBannerId;
    state.hoyoTitle = 'genshin';
    state.hoyoKind = 'char';
    state.guaranteed = false;
    state.radianceLosses = 0;
    state.initialStack = 0;

    syncHoyoBarButtons();
    syncNikkeBarButtons();
    syncWuwaBarButtons();
    syncGfl2BarButtons();
    syncLimbusBarButtons();
    syncApBarButtons();
    syncOtherMenuState();

    const banner = getCurrentBanner();
    state.userPulls = banner ? banner.defaultPulls : 1;

    dom.body.setAttribute('data-game', game.id);
    for (let i = 0; i < dom.gameTabs.length; i += 1) {
      const tab = dom.gameTabs[i];
      const active = tab.getAttribute('data-game-tab') === game.id;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    }

    for (let i = 0; i < dom.guaranteeButtons.length; i += 1) {
      const btn = dom.guaranteeButtons[i];
      const isGuar = btn.getAttribute('data-guarantee') === 'true';
      btn.classList.toggle('is-active', !isGuar);
      btn.setAttribute('aria-pressed', !isGuar ? 'true' : 'false');
    }

    syncRadianceButtons();
    dom.initialStackInput.value = '0';
    dom.pullsInput.value = String(state.userPulls);
    clearError();

    recalculateAndRender();
  }

  function syncHoyoBarButtons() {
    for (let i = 0; i < dom.hoyoTitleButtons.length; i += 1) {
      const btn = dom.hoyoTitleButtons[i];
      const active = btn.getAttribute('data-hoyo-title') === state.hoyoTitle;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    for (let i = 0; i < dom.hoyoKindButtons.length; i += 1) {
      const btn = dom.hoyoKindButtons[i];
      const active = btn.getAttribute('data-hoyo-kind') === state.hoyoKind;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  function syncRadianceButtons() {
    for (let i = 0; i < dom.radianceButtons.length; i += 1) {
      const btn = dom.radianceButtons[i];
      const active = Number(btn.getAttribute('data-radiance')) === state.radianceLosses;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  function syncNikkeBarButtons() {
    for (let i = 0; i < dom.nikkeBannerButtons.length; i += 1) {
      const btn = dom.nikkeBannerButtons[i];
      const active = btn.getAttribute('data-nikke-banner') === state.bannerId;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  function syncWuwaBarButtons() {
    for (let i = 0; i < dom.wuwaBannerButtons.length; i += 1) {
      const btn = dom.wuwaBannerButtons[i];
      const active = btn.getAttribute('data-wuwa-banner') === state.bannerId;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  function syncGfl2BarButtons() {
    for (let i = 0; i < dom.gfl2BannerButtons.length; i += 1) {
      const btn = dom.gfl2BannerButtons[i];
      const active = btn.getAttribute('data-gfl2-banner') === state.bannerId;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  function syncLimbusBarButtons() {
    for (let i = 0; i < dom.limbusBannerButtons.length; i += 1) {
      const btn = dom.limbusBannerButtons[i];
      const active = btn.getAttribute('data-limbus-banner') === state.bannerId;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  function syncApBarButtons() {
    for (let i = 0; i < dom.apBannerButtons.length; i += 1) {
      const btn = dom.apBannerButtons[i];
      const active = btn.getAttribute('data-ap-banner') === state.bannerId;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  function applyHoyoSubSelection() {
    if (!Object.prototype.hasOwnProperty.call(HOYO_BANNER_MAP, state.hoyoTitle)) return;
    const targetBannerId = HOYO_BANNER_MAP[state.hoyoTitle][state.hoyoKind];
    const banner = GamesData.getBanner('hoyoverse', targetBannerId);
    if (!banner) return;

    state.bannerId = banner.id;
    state.initialStack = 0;
    state.userPulls = banner.defaultPulls;
    dom.initialStackInput.value = '0';
    dom.pullsInput.value = String(state.userPulls);
    syncHoyoBarButtons();
    syncNikkeBarButtons();
    syncWuwaBarButtons();
    syncGfl2BarButtons();
    syncLimbusBarButtons();
    syncApBarButtons();
    syncOtherMenuState();
    clearError();
    recalculateAndRender();
  }

  function bindEvents() {
    // 1. Top-level game tabs
    for (let i = 0; i < dom.gameTabs.length; i += 1) {
      dom.gameTabs[i].addEventListener('click', function (evt) {
        const targetGame = evt.currentTarget.getAttribute('data-game-tab');
        closeOtherMenu(false);
        handleGameSwitch(targetGame);
      });
    }

    // 1-a. 4th slot "Other" dropdown (hover + click/touch + Escape + outside click)
    dom.otherGameTrigger.addEventListener('click', function () {
      dom.otherGameWrap.classList.remove('is-closing');
      const willOpen = !dom.otherGameWrap.classList.contains('is-open');
      dom.otherGameWrap.classList.toggle('is-open', willOpen);
      dom.otherGameTrigger.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    });

    dom.otherGameWrap.addEventListener('mouseleave', function () {
      dom.otherGameWrap.classList.remove('is-closing');
      dom.otherGameWrap.classList.remove('is-open');
      dom.otherGameTrigger.setAttribute('aria-expanded', 'false');
    });

    document.addEventListener('click', function (evt) {
      if (!dom.otherGameWrap.contains(evt.target)) {
        closeOtherMenu(false);
      }
    });

    document.addEventListener('keydown', function (evt) {
      if (evt.key === 'Escape') {
        closeOtherMenu(true);
      }
    });

    // 1-b. HoYoverse 3x2 thin bar selector
    for (let i = 0; i < dom.hoyoTitleButtons.length; i += 1) {
      dom.hoyoTitleButtons[i].addEventListener('click', function (evt) {
        const title = evt.currentTarget.getAttribute('data-hoyo-title');
        if (!Object.prototype.hasOwnProperty.call(HOYO_BANNER_MAP, title)) return;
        state.hoyoTitle = title;
        applyHoyoSubSelection();
      });
    }

    for (let i = 0; i < dom.hoyoKindButtons.length; i += 1) {
      dom.hoyoKindButtons[i].addEventListener('click', function (evt) {
        const kind = evt.currentTarget.getAttribute('data-hoyo-kind');
        if (kind !== 'char' && kind !== 'weapon') return;
        state.hoyoKind = kind;
        applyHoyoSubSelection();
      });
    }

    // 1-c. NIKKE 2-way thin bar selector
    for (let i = 0; i < dom.nikkeBannerButtons.length; i += 1) {
      dom.nikkeBannerButtons[i].addEventListener('click', function (evt) {
        const targetBannerId = evt.currentTarget.getAttribute('data-nikke-banner');
        const banner = GamesData.getBanner('nikke', targetBannerId);
        if (!banner) return;
        state.bannerId = banner.id;
        state.initialStack = 0;
        state.userPulls = banner.defaultPulls;
        dom.pullsInput.value = String(state.userPulls);
        syncNikkeBarButtons();
        clearError();
        recalculateAndRender();
      });
    }

    // 1-d. Wuthering Waves 2-way thin bar selector
    for (let i = 0; i < dom.wuwaBannerButtons.length; i += 1) {
      dom.wuwaBannerButtons[i].addEventListener('click', function (evt) {
        const targetBannerId = evt.currentTarget.getAttribute('data-wuwa-banner');
        const banner = GamesData.getBanner('wuwa', targetBannerId);
        if (!banner) return;
        state.bannerId = banner.id;
        state.guaranteed = false;
        state.initialStack = 0;
        state.userPulls = banner.defaultPulls;
        dom.initialStackInput.value = '0';
        dom.pullsInput.value = String(state.userPulls);
        for (let j = 0; j < dom.guaranteeButtons.length; j += 1) {
          const b = dom.guaranteeButtons[j];
          const isGuar = b.getAttribute('data-guarantee') === 'true';
          b.classList.toggle('is-active', !isGuar);
          b.setAttribute('aria-pressed', !isGuar ? 'true' : 'false');
        }
        syncWuwaBarButtons();
        clearError();
        recalculateAndRender();
      });
    }

    // 1-e. Girls' Frontline 2 2-way thin bar selector
    for (let i = 0; i < dom.gfl2BannerButtons.length; i += 1) {
      dom.gfl2BannerButtons[i].addEventListener('click', function (evt) {
        const targetBannerId = evt.currentTarget.getAttribute('data-gfl2-banner');
        const banner = GamesData.getBanner('gfl2', targetBannerId);
        if (!banner) return;
        state.bannerId = banner.id;
        state.guaranteed = false;
        state.initialStack = 0;
        state.userPulls = banner.defaultPulls;
        dom.initialStackInput.value = '0';
        dom.pullsInput.value = String(state.userPulls);
        for (let j = 0; j < dom.guaranteeButtons.length; j += 1) {
          const b = dom.guaranteeButtons[j];
          const isGuar = b.getAttribute('data-guarantee') === 'true';
          b.classList.toggle('is-active', !isGuar);
          b.setAttribute('aria-pressed', !isGuar ? 'true' : 'false');
        }
        syncGfl2BarButtons();
        clearError();
        recalculateAndRender();
      });
    }

    // 1-f. Limbus Company 2-way thin bar selector
    for (let i = 0; i < dom.limbusBannerButtons.length; i += 1) {
      dom.limbusBannerButtons[i].addEventListener('click', function (evt) {
        const targetBannerId = evt.currentTarget.getAttribute('data-limbus-banner');
        const banner = GamesData.getBanner('limbus', targetBannerId);
        if (!banner) return;
        state.bannerId = banner.id;
        state.initialStack = 0;
        state.userPulls = banner.defaultPulls;
        dom.pullsInput.value = String(state.userPulls);
        syncLimbusBarButtons();
        clearError();
        recalculateAndRender();
      });
    }

    // 1-g. Azur Promilia 2-way thin bar selector
    for (let i = 0; i < dom.apBannerButtons.length; i += 1) {
      dom.apBannerButtons[i].addEventListener('click', function (evt) {
        const targetBannerId = evt.currentTarget.getAttribute('data-ap-banner');
        const banner = GamesData.getBanner('azur-promilia', targetBannerId);
        if (!banner) return;
        state.bannerId = banner.id;
        state.guaranteed = false;
        state.initialStack = 0;
        state.userPulls = banner.defaultPulls;
        dom.initialStackInput.value = '0';
        dom.pullsInput.value = String(state.userPulls);
        syncApBarButtons();
        clearError();
        recalculateAndRender();
      });
    }

    // 2. Guarantee segmented buttons (반천 / 확천)
    for (let i = 0; i < dom.guaranteeButtons.length; i += 1) {
      dom.guaranteeButtons[i].addEventListener('click', function (evt) {
        const isGuar = evt.currentTarget.getAttribute('data-guarantee') === 'true';
        state.guaranteed = isGuar;
        for (let j = 0; j < dom.guaranteeButtons.length; j += 1) {
          const b = dom.guaranteeButtons[j];
          const active = (b.getAttribute('data-guarantee') === 'true') === isGuar;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
        }
        clearError();
        recalculateAndRender();
      });
    }

    // 4. Genshin Capturing Radiance consecutive losses (4-box selector)
    for (let i = 0; i < dom.radianceButtons.length; i += 1) {
      dom.radianceButtons[i].addEventListener('click', function (evt) {
        const val = parseStrictInt(evt.currentTarget.getAttribute('data-radiance'));
        if (val === null || val < 0 || val > 3) return;
        state.radianceLosses = val;
        syncRadianceButtons();
        clearError();
        recalculateAndRender();
      });
    }

    // 5. Initial stack numeric input
    dom.initialStackInput.addEventListener('input', function () {
      const banner = getCurrentBanner();
      if (!banner) return;
      const maxStack = getMaxInitialStack(banner);
      const val = parseStrictInt(dom.initialStackInput.value);
      if (val === null || val < 0 || val > maxStack) {
        showError('기존 누적 스택은 0 ~ ' + maxStack + ' 사이의 정수로 입력해 주세요.');
        return;
      }
      state.initialStack = val;
      clearError();
      recalculateAndRender();
    });

    // 5-b. Initial stack range slider (listen to both input & change for cross-browser reliability)
    function handleInitialStackSlider() {
      const banner = getCurrentBanner();
      if (!banner) return;
      const maxStack = getMaxInitialStack(banner);
      const val = parseStrictInt(dom.initialStackSlider.value);
      if (val === null || val < 0 || val > maxStack) return;
      state.initialStack = val;
      dom.initialStackInput.value = String(val);
      clearError();
      recalculateAndRender();
    }
    dom.initialStackSlider.addEventListener('input', handleInitialStackSlider);
    dom.initialStackSlider.addEventListener('change', handleInitialStackSlider);

    // 6. User pulls numeric input
    dom.pullsInput.addEventListener('input', function () {
      const banner = getCurrentBanner();
      if (!banner) return;
      const maxPulls = getMaxPullsForCurrentState(banner);
      const val = parseStrictInt(dom.pullsInput.value);
      if (val === null || val < 1 || val > maxPulls) {
        showError('시도 횟수는 1 ~ ' + maxPulls + ' 사이의 정수로 입력해 주세요.');
        return;
      }
      state.userPulls = val;
      clearError();
      recalculateAndRender();
    });

    // 7. Range slider
    dom.pullsSlider.addEventListener('input', function () {
      const val = parseStrictInt(dom.pullsSlider.value);
      if (val === null || val < 1) return;
      state.userPulls = val;
      dom.pullsInput.value = String(val);
      clearError();
      recalculateAndRender();
    });

    // 8. Stepper +/- buttons
    for (let i = 0; i < dom.stepButtons.length; i += 1) {
      dom.stepButtons[i].addEventListener('click', function (evt) {
        const btn = evt.currentTarget;
        const targetId = btn.getAttribute('data-step-target');
        const delta = Number(btn.getAttribute('data-step-delta'));
        const banner = getCurrentBanner();
        if (!banner || !Number.isInteger(delta)) return;

        if (targetId === 'initial-stack-input') {
          const maxStack = getMaxInitialStack(banner);
          const next = Math.max(0, Math.min(maxStack, state.initialStack + delta));
          state.initialStack = next;
          dom.initialStackInput.value = String(next);
          clearError();
          recalculateAndRender();
        } else if (targetId === 'pulls-input') {
          const maxPulls = getMaxPullsForCurrentState(banner);
          const next = Math.max(1, Math.min(maxPulls, state.userPulls + delta));
          state.userPulls = next;
          dom.pullsInput.value = String(next);
          clearError();
          recalculateAndRender();
        }
      });
    }

    // 9. Chart mode toggle (PMF / CDF)
    for (let i = 0; i < dom.chartModeButtons.length; i += 1) {
      dom.chartModeButtons[i].addEventListener('click', function (evt) {
        const mode = evt.currentTarget.getAttribute('data-chart-mode');
        if (mode !== 'pmf' && mode !== 'cdf') return;
        state.chartMode = mode;
        for (let j = 0; j < dom.chartModeButtons.length; j += 1) {
          const b = dom.chartModeButtons[j];
          const active = b.getAttribute('data-chart-mode') === mode;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', active ? 'true' : 'false');
        }
        recalculateAndRender();
      });
    }
  }

  /* ========================================================================
     Theme Toggle (synced with MainPage via localStorage 'theme-preference')
     ======================================================================== */
  const THEME_STORAGE_KEY = 'theme-preference';
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function getSystemTheme() {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches
      ? 'light'
      : 'dark';
  }

  function getStoredTheme() {
    try {
      const value = window.localStorage.getItem(THEME_STORAGE_KEY);
      return value === 'light' || value === 'dark' ? value : null;
    } catch (e) {
      return null;
    }
  }

  function setStoredTheme(theme) {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch (e) {
      // Ignore storage errors in restricted browsing modes.
    }
  }

  function clearStoredTheme() {
    try {
      window.localStorage.removeItem(THEME_STORAGE_KEY);
    } catch (e) {
      // Ignore storage errors in restricted browsing modes.
    }
  }

  function getEffectiveTheme() {
    return getStoredTheme() || getSystemTheme();
  }

  function createThemeIcon(isDark) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    if (isDark) {
      const circle = document.createElementNS(SVG_NS, 'circle');
      circle.setAttribute('cx', '12');
      circle.setAttribute('cy', '12');
      circle.setAttribute('r', '4');
      svg.appendChild(circle);

      const rays = document.createElementNS(SVG_NS, 'path');
      rays.setAttribute(
        'd',
        'M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41'
      );
      svg.appendChild(rays);
    } else {
      const moon = document.createElementNS(SVG_NS, 'path');
      moon.setAttribute('d', 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z');
      svg.appendChild(moon);
    }
    return svg;
  }

  function updateThemeUI(theme) {
    document.documentElement.dataset.theme = theme;
    const isDark = theme === 'dark';
    const iconSrc = isDark ? './favicon.svg?v=20261211-7' : './favicon-light.svg?v=20261211-7';
    if (dom.siteFavicon) {
      dom.siteFavicon.setAttribute('href', iconSrc);
    }
    if (dom.heroLogo) {
      dom.heroLogo.setAttribute('src', iconSrc);
    }
    if (!dom.themeToggle || !dom.themeToggleIcon || !dom.themeToggleLabel) return;
    dom.themeToggle.setAttribute('aria-pressed', String(!isDark));
    dom.themeToggle.setAttribute(
      'aria-label',
      isDark ? '라이트 모드로 전환' : '다크 모드로 전환'
    );
    dom.themeToggleIcon.replaceChildren(createThemeIcon(isDark));
    dom.themeToggleLabel.textContent = isDark ? '라이트 모드' : '다크 모드';
  }

  function initThemeToggle() {
    updateThemeUI(getEffectiveTheme());

    if (dom.themeToggle) {
      dom.themeToggle.addEventListener('click', function () {
        const current = getEffectiveTheme();
        const next = current === 'dark' ? 'light' : 'dark';
        if (next === getSystemTheme()) {
          clearStoredTheme();
        } else {
          setStoredTheme(next);
        }
        updateThemeUI(next);
      });
    }

    if (window.matchMedia) {
      const media = window.matchMedia('(prefers-color-scheme: light)');
      const onSystemChange = function (evt) {
        if (!getStoredTheme()) {
          updateThemeUI(evt.matches ? 'light' : 'dark');
        }
      };
      if (typeof media.addEventListener === 'function') {
        media.addEventListener('change', onSystemChange);
      }
    }
  }

  function init() {
    initThemeToggle();
    renderOtherGameMenu();
    bindEvents();
    handleGameSwitch('hoyoverse');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

// HyperWatch Dashboard - Frontend Application

// State
let state = {
  latest: null,
  history: null,
  projections: null,
  intraday: null,
  alerts: null,
  settings: {
    notifications: false,
    bcrWarning: 1.0,
    volumeSpike: 30,
    fundingWarning: 0.5,
    refreshInterval: 60
  },
  projectionPeriod: '12m'
};

// DOM Elements
const elements = {};

// Initialize app
document.addEventListener('DOMContentLoaded', async () => {
  cacheElements();
  loadSettings();
  setupEventListeners();
  await loadData();
  hideLoading();
  startAutoRefresh();
});

// Cache DOM elements for performance
function cacheElements() {
  elements.loading = document.getElementById('loading');
  elements.lastUpdated = document.getElementById('last-updated-time');
  elements.settingsBtn = document.getElementById('settings-btn');
  elements.settingsDrawer = document.getElementById('settings-drawer');
  elements.closeSettings = document.getElementById('close-settings');
  elements.overlay = document.getElementById('overlay');
  elements.toast = document.getElementById('toast');
}

// Load settings from localStorage
function loadSettings() {
  const saved = localStorage.getItem('hyperwatch-settings');
  if (saved) {
    state.settings = { ...state.settings, ...JSON.parse(saved) };
  }
  applySettings();
}

// Apply settings to UI
function applySettings() {
  document.getElementById('setting-notifications').checked = state.settings.notifications;
  document.getElementById('setting-bcr-warning').value = state.settings.bcrWarning;
  document.getElementById('setting-volume-spike').value = state.settings.volumeSpike;
  document.getElementById('setting-funding-warning').value = state.settings.fundingWarning;
  document.getElementById('setting-refresh').value = state.settings.refreshInterval;
}

// Save settings to localStorage
function saveSettings() {
  state.settings.notifications = document.getElementById('setting-notifications').checked;
  state.settings.bcrWarning = parseFloat(document.getElementById('setting-bcr-warning').value);
  state.settings.volumeSpike = parseInt(document.getElementById('setting-volume-spike').value);
  state.settings.fundingWarning = parseFloat(document.getElementById('setting-funding-warning').value);
  state.settings.refreshInterval = parseInt(document.getElementById('setting-refresh').value);
  localStorage.setItem('hyperwatch-settings', JSON.stringify(state.settings));
}

// Setup event listeners
function setupEventListeners() {
  // Settings drawer
  elements.settingsBtn.addEventListener('click', openSettings);
  elements.closeSettings.addEventListener('click', closeSettings);
  elements.overlay.addEventListener('click', closeSettings);

  // Settings inputs
  document.querySelectorAll('.setting-item input').forEach(input => {
    input.addEventListener('change', saveSettings);
  });

  // Projection period toggle
  document.querySelectorAll('.projection-toggle .toggle-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      document.querySelectorAll('.projection-toggle .toggle-btn').forEach(b => b.classList.remove('active'));
      e.target.classList.add('active');
      state.projectionPeriod = e.target.dataset.period;
      renderProjections();
    });
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeSettings();
    if (e.key === 'r' && e.metaKey) {
      e.preventDefault();
      loadData();
    }
  });
}

// Open settings drawer
function openSettings() {
  elements.settingsDrawer.classList.add('open');
  elements.overlay.classList.add('visible');
}

// Close settings drawer
function closeSettings() {
  elements.settingsDrawer.classList.remove('open');
  elements.overlay.classList.remove('visible');
}

// Load all data
async function loadData() {
  try {
    const [latest, history, projections, intraday, alerts] = await Promise.all([
      fetchJSON('data/latest.json'),
      fetchJSON('data/history.json'),
      fetchJSON('data/projections.json'),
      fetchJSON('data/intraday.json'),
      fetchJSON('data/alerts-log.json')
    ]);

    state.latest = latest;
    state.history = history;
    state.projections = projections;
    state.intraday = intraday;
    state.alerts = alerts;

    renderAll();
    elements.lastUpdated.textContent = formatTime(new Date());
  } catch (error) {
    console.error('Failed to load data:', error);
    showToast('Failed to load data. Using cached data if available.', 'error');
  }
}

// Fetch JSON with error handling
async function fetchJSON(url) {
  const response = await fetch(url + '?t=' + Date.now());
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

// Hide loading screen
function hideLoading() {
  elements.loading.classList.add('hidden');
}

// Start auto-refresh
function startAutoRefresh() {
  setInterval(() => {
    loadData();
  }, state.settings.refreshInterval * 1000);
}

// Render all panels
function renderAll() {
  renderPrice();
  renderBCR();
  renderExchange();
  renderRevenue();
  renderVesting();
  renderBuyback();
  renderProjections();
  renderAlerts();
  renderComparables();
  renderSources();
}

// Format helpers
function formatCurrency(value, decimals = 2) {
  if (value === null || value === undefined) return '--';
  if (value >= 1e9) return '$' + (value / 1e9).toFixed(decimals) + 'B';
  if (value >= 1e6) return '$' + (value / 1e6).toFixed(decimals) + 'M';
  if (value >= 1e3) return '$' + (value / 1e3).toFixed(decimals) + 'K';
  return '$' + value.toFixed(decimals);
}

function formatNumber(value, decimals = 2) {
  if (value === null || value === undefined) return '--';
  if (value >= 1e9) return (value / 1e9).toFixed(decimals) + 'B';
  if (value >= 1e6) return (value / 1e6).toFixed(decimals) + 'M';
  if (value >= 1e3) return (value / 1e3).toFixed(decimals) + 'K';
  return value.toFixed(decimals);
}

function formatPercent(value, decimals = 2) {
  if (value === null || value === undefined) return '--';
  const sign = value >= 0 ? '+' : '';
  return sign + value.toFixed(decimals) + '%';
}

function formatTime(date) {
  return new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).format(date);
}

function formatDate(dateStr) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  }).format(new Date(dateStr));
}

// Render Price Panel
function renderPrice() {
  const data = state.latest;
  if (!data) return;

  document.getElementById('price-usd').textContent = '$' + data.price.usd.toFixed(2);

  const changeEl = document.getElementById('price-change-24h');
  changeEl.textContent = formatPercent(data.price.change_24h);
  changeEl.className = 'price-change ' + (data.price.change_24h >= 0 ? 'positive' : 'negative');

  const badgeEl = document.getElementById('price-change-badge');
  badgeEl.textContent = formatPercent(data.price.change_24h);
  badgeEl.style.backgroundColor = data.price.change_24h >= 0 ? 'var(--accent-green)' : 'var(--accent-red)';
  badgeEl.style.color = '#000';

  document.getElementById('market-cap').textContent = formatCurrency(data.market.market_cap);
  document.getElementById('fdv').textContent = formatCurrency(data.market.fully_diluted_valuation);
  document.getElementById('circulating-supply').textContent = formatNumber(data.market.circulating_supply) + ' HYPE';
  document.getElementById('ath').textContent = '$' + data.price.ath.toFixed(2) + ' (' + formatPercent(data.price.ath_change_percent) + ')';
}

// Render BCR Panel
function renderBCR() {
  const data = state.latest;
  if (!data) return;

  const bcr = data.bcr.current;
  const tier = data.bcr.tier;

  document.getElementById('bcr-value').textContent = bcr.toFixed(2);

  // Update tier badge
  const tierEl = document.getElementById('bcr-tier');
  tierEl.textContent = tier;
  tierEl.className = 'panel-badge bcr-tier tier-' + tier.toLowerCase();

  // Update needle position (0-180 degrees for 0-2+ BCR)
  const angle = Math.min(bcr / 2, 1) * 180 - 90;
  const needle = document.getElementById('bcr-needle');
  needle.setAttribute('transform', `rotate(${angle} 100 100)`);

  // Update stats
  document.getElementById('monthly-buyback').textContent = formatCurrency(data.buyback.current_month.amount_usd);
  document.getElementById('monthly-distribution').textContent = formatNumber(data.vesting.monthly_distribution) + ' HYPE';
  document.getElementById('prev-bcr').textContent = data.bcr.previous_month.toFixed(2);
  document.getElementById('bcr-3m-avg').textContent = data.bcr.three_month_avg.toFixed(2);
}

// Render Exchange Panel
function renderExchange() {
  const data = state.latest;
  if (!data) return;

  document.getElementById('volume-24h').textContent = formatCurrency(data.exchange.volume_24h);
  document.getElementById('open-interest').textContent = formatCurrency(data.exchange.open_interest);
  document.getElementById('funding-rate').textContent = (data.exchange.funding_rate * 100).toFixed(4) + '%';
  document.getElementById('funding-annualized').textContent = data.exchange.funding_rate_annualized.toFixed(1) + '% annualized';
  document.getElementById('tvl').textContent = formatCurrency(data.exchange.total_value_locked);
  document.getElementById('hype-staked').textContent = formatNumber(data.exchange.hype_staked) + ' HYPE';
  document.getElementById('hype-staked-pct').textContent = data.exchange.hype_staked_percent.toFixed(1) + '% of supply';
  document.getElementById('ps-ratio').textContent = data.revenue.ps_ratio.toFixed(1) + 'x';
}

// Render Revenue Panel
function renderRevenue() {
  const data = state.latest;
  if (!data) return;

  document.getElementById('fees-30d').textContent = formatCurrency(data.revenue.fees_30d);
  document.getElementById('fees-annualized').textContent = formatCurrency(data.revenue.fees_annualized);
  document.getElementById('fees-24h').textContent = formatCurrency(data.revenue.fees_24h);
  document.getElementById('fees-7d').textContent = formatCurrency(data.revenue.fees_7d);
  document.getElementById('protocol-revenue').textContent = formatCurrency(data.revenue.protocol_revenue_30d);
}

// Render Vesting Panel
function renderVesting() {
  const data = state.latest;
  if (!data) return;

  document.getElementById('next-unlock-date').textContent = formatDate(data.vesting.next_unlock_date);
  document.getElementById('next-unlock-amount').textContent = formatNumber(data.vesting.next_unlock_amount) + ' HYPE';
  document.getElementById('remaining-locked').textContent = formatNumber(data.vesting.remaining_locked) + ' HYPE';
  document.getElementById('vesting-end').textContent = formatDate(data.vesting.vesting_end_date);

  // Calculate progress
  const totalSupply = data.market.total_supply;
  const circulating = data.market.circulating_supply;
  const unlockedPct = (circulating / totalSupply) * 100;
  const lockedPct = 100 - unlockedPct;

  document.getElementById('vesting-progress-fill').style.width = unlockedPct + '%';
  document.getElementById('vesting-unlocked-pct').textContent = unlockedPct.toFixed(1) + '% unlocked';
  document.getElementById('vesting-locked-pct').textContent = lockedPct.toFixed(1) + '% locked';
}

// Render Buyback Panel
function renderBuyback() {
  const data = state.latest;
  if (!data) return;

  document.getElementById('buyback-current').textContent = formatCurrency(data.buyback.current_month.amount_usd);
  document.getElementById('buyback-last').textContent = formatCurrency(data.buyback.last_month.amount_usd);
  document.getElementById('buyback-cumulative-usd').textContent = formatCurrency(data.buyback.cumulative.amount_usd);
  document.getElementById('buyback-cumulative-hype').textContent = formatNumber(data.buyback.cumulative.amount_hype) + ' HYPE';
}

// Render Projections Panel
function renderProjections() {
  const data = state.projections;
  const latest = state.latest;
  if (!data || !latest) return;

  const period = state.projectionPeriod;
  const currentPrice = latest.price.usd;

  // Bear scenario
  const bear = data.scenarios.bear.projections[period];
  document.getElementById('bear-price').textContent = '$' + bear.price.toFixed(2);
  document.getElementById('bear-mcap').textContent = formatCurrency(bear.market_cap);
  const bearChange = ((bear.price - currentPrice) / currentPrice) * 100;
  const bearChangeEl = document.getElementById('bear-change');
  bearChangeEl.textContent = formatPercent(bearChange);
  bearChangeEl.className = 'scenario-change ' + (bearChange >= 0 ? 'positive' : 'negative');

  // Base scenario
  const base = data.scenarios.base.projections[period];
  document.getElementById('base-price').textContent = '$' + base.price.toFixed(2);
  document.getElementById('base-mcap').textContent = formatCurrency(base.market_cap);
  const baseChange = ((base.price - currentPrice) / currentPrice) * 100;
  const baseChangeEl = document.getElementById('base-change');
  baseChangeEl.textContent = formatPercent(baseChange);
  baseChangeEl.className = 'scenario-change ' + (baseChange >= 0 ? 'positive' : 'negative');

  // Bull scenario
  const bull = data.scenarios.bull.projections[period];
  document.getElementById('bull-price').textContent = '$' + bull.price.toFixed(2);
  document.getElementById('bull-mcap').textContent = formatCurrency(bull.market_cap);
  const bullChange = ((bull.price - currentPrice) / currentPrice) * 100;
  const bullChangeEl = document.getElementById('bull-change');
  bullChangeEl.textContent = formatPercent(bullChange);
  bullChangeEl.className = 'scenario-change ' + (bullChange >= 0 ? 'positive' : 'negative');

  // Render sensitivity table
  renderSensitivityTable();
}

// Render Sensitivity Table
function renderSensitivityTable() {
  const data = state.projections;
  if (!data) return;

  const table = document.getElementById('sensitivity-table');
  const { volume_scenarios, ps_ratios, prices } = data.sensitivity_table;

  // Create grid
  const cols = volume_scenarios.length + 1;
  table.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;

  let html = '';

  // Header row
  html += '<div class="cell header-cell">P/S \\ Vol</div>';
  volume_scenarios.forEach(vol => {
    html += `<div class="cell header-cell">${vol >= 0 ? '+' : ''}${(vol * 100).toFixed(0)}%</div>`;
  });

  // Data rows
  ps_ratios.forEach((ps, i) => {
    html += `<div class="cell header-cell">${ps}x</div>`;
    prices[i].forEach(price => {
      html += `<div class="cell">$${price.toFixed(0)}</div>`;
    });
  });

  table.innerHTML = html;
}

// Render Alerts Panel
function renderAlerts() {
  const data = state.alerts;
  if (!data) return;

  const list = document.getElementById('alerts-list');
  const activeAlerts = data.alerts.filter(a => !a.acknowledged);

  document.getElementById('alert-count').textContent = activeAlerts.length;

  if (activeAlerts.length === 0) {
    list.innerHTML = '<div class="alert-empty">No active alerts</div>';
    return;
  }

  list.innerHTML = activeAlerts.map(alert => `
    <div class="alert-item severity-${alert.severity}">
      <span class="alert-title">${alert.title}</span>
      <span class="alert-message">${alert.message}</span>
      <span class="alert-time">${formatDate(alert.triggered_at)}</span>
    </div>
  `).join('');
}

// Render Comparables Panel
function renderComparables() {
  const data = state.latest;
  if (!data) return;

  // HYPE row
  document.getElementById('comp-hype-mcap').textContent = formatCurrency(data.market.market_cap);
  document.getElementById('comp-hype-ps').textContent = data.revenue.ps_ratio.toFixed(1) + 'x';
  document.getElementById('comp-hype-vol').textContent = formatCurrency(data.exchange.volume_24h);

  // Comparables
  const comps = data.comparables;

  const renderCompRow = (id, comp) => {
    const row = document.getElementById(id);
    const cells = row.querySelectorAll('span');
    cells[1].textContent = formatCurrency(comp.market_cap);
    cells[2].textContent = comp.ps_ratio.toFixed(1) + 'x';
    cells[3].textContent = formatCurrency(comp.volume_24h);
  };

  renderCompRow('comp-dydx', comps.dydx);
  renderCompRow('comp-gmx', comps.gmx);
  renderCompRow('comp-vertex', comps.vertex);
}

// Render Sources Status
function renderSources() {
  const data = state.latest;
  if (!data) return;

  const container = document.getElementById('sources-status');
  const sources = data.sources;

  container.innerHTML = Object.entries(sources).map(([name, info]) => `
    <div class="source-item">
      <span class="source-name">${name}</span>
      <span class="source-status">
        <span class="status-dot ${info.status}"></span>
        ${formatTime(new Date(info.last_updated))}
      </span>
    </div>
  `).join('');
}

// Show toast notification
function showToast(message, type = 'info') {
  elements.toast.textContent = message;
  elements.toast.className = 'toast visible ' + type;

  setTimeout(() => {
    elements.toast.classList.remove('visible');
  }, 5000);
}

// Service Worker Registration
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(err => {
    console.log('SW registration failed:', err);
  });
}

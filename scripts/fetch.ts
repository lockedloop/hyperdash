#!/usr/bin/env tsx
// Main data fetching orchestrator
// Combines all data sources and writes to JSON files

import * as fs from 'fs/promises';
import * as path from 'path';
import { fileURLToPath } from 'url';

import { fetchCoinGeckoData, fetchComparableTokens } from './sources/coingecko.js';
import { fetchExchangeData } from './sources/hyperliquid-api.js';
import { fetchHyperliquidStats } from './sources/hyperliquid-stats.js';
import { fetchVestingData } from './sources/tokenomist.js';
import { fetchBuybackData, calculateBCR, getBCRTier } from './sources/asxn.js';
import { fetchTVLData } from './sources/defillama.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'docs', 'data');

interface LatestData {
  timestamp: string;
  price: {
    usd: number;
    change_24h: number;
    change_7d: number;
    change_30d: number;
    ath: number;
    ath_date: string;
    ath_change_percent: number;
  };
  market: {
    market_cap: number;
    market_cap_rank: number;
    fully_diluted_valuation: number;
    circulating_supply: number;
    total_supply: number;
    max_supply: number;
  };
  exchange: {
    volume_24h: number;
    volume_7d_avg: number;
    open_interest: number;
    funding_rate: number;
    funding_rate_annualized: number;
    total_value_locked: number;
    hype_staked: number;
    hype_staked_percent: number;
  };
  revenue: {
    fees_24h: number;
    fees_7d: number;
    fees_30d: number;
    fees_annualized: number;
    protocol_revenue_30d: number;
    ps_ratio: number;
  };
  buyback: {
    current_month: {
      amount_usd: number;
      amount_hype: number;
      start_date: string;
    };
    last_month: {
      amount_usd: number;
      amount_hype: number;
      period: string;
    };
    cumulative: {
      amount_usd: number;
      amount_hype: number;
    };
  };
  vesting: {
    monthly_distribution: number;
    next_unlock_date: string;
    next_unlock_amount: number;
    remaining_locked: number;
    vesting_end_date: string;
  };
  bcr: {
    current: number;
    previous_month: number;
    tier: string;
    trend: string;
    three_month_avg: number;
  };
  comparables: Record<string, {
    symbol: string;
    market_cap: number;
    ps_ratio: number;
    volume_24h: number;
  }>;
  alerts: {
    active: Array<{
      id: string;
      type: string;
      message: string;
      severity: string;
      triggered_at: string;
    }>;
    last_triggered: string;
  };
  sources: Record<string, {
    status: string;
    last_updated: string;
  }>;
}

async function main() {
  const isQuickMode = process.argv.includes('--quick');

  console.log(`Starting data fetch (${isQuickMode ? 'quick' : 'full'} mode)...`);

  const sources: Record<string, { status: string; last_updated: string }> = {};
  const now = new Date().toISOString();

  // Initialize with existing data if available
  let existing: LatestData | null = null;
  try {
    const existingData = await fs.readFile(path.join(DATA_DIR, 'latest.json'), 'utf-8');
    existing = JSON.parse(existingData);
  } catch {
    console.log('No existing data found, starting fresh');
  }

  // Fetch CoinGecko data (price, market)
  let coinGeckoData;
  try {
    console.log('Fetching CoinGecko data...');
    coinGeckoData = await fetchCoinGeckoData();
    sources.coingecko = { status: 'ok', last_updated: now };
    console.log('  Price:', coinGeckoData.price.usd);
  } catch (error) {
    console.error('  CoinGecko error:', error);
    sources.coingecko = { status: 'error', last_updated: existing?.sources.coingecko?.last_updated || now };
    coinGeckoData = existing ? { price: existing.price, market: existing.market } : null;
  }

  // Fetch Hyperliquid exchange data
  let exchangeData;
  try {
    console.log('Fetching Hyperliquid exchange data...');
    exchangeData = await fetchExchangeData();
    sources.hyperliquid = { status: 'ok', last_updated: now };
    console.log('  Volume 24h:', exchangeData.volume_24h);
  } catch (error) {
    console.error('  Hyperliquid error:', error);
    sources.hyperliquid = { status: 'error', last_updated: existing?.sources.hyperliquid?.last_updated || now };
    exchangeData = existing?.exchange || null;
  }

  // Fetch stats/revenue data
  let statsData;
  try {
    console.log('Fetching revenue data...');
    statsData = await fetchHyperliquidStats();
    console.log('  Fees 24h:', statsData.fees_24h);
  } catch (error) {
    console.error('  Stats error:', error);
    statsData = existing?.revenue || null;
  }

  // Fetch buyback data (skip in quick mode)
  let buybackData;
  if (!isQuickMode) {
    try {
      console.log('Fetching buyback data...');
      buybackData = await fetchBuybackData();
      sources.asxn = { status: 'ok', last_updated: now };
      console.log('  Current month buyback:', buybackData.current_month.amount_usd);
    } catch (error) {
      console.error('  Buyback error:', error);
      sources.asxn = { status: 'error', last_updated: existing?.sources.asxn?.last_updated || now };
      buybackData = existing?.buyback || null;
    }
  } else {
    buybackData = existing?.buyback || null;
    if (existing?.sources.asxn) {
      sources.asxn = existing.sources.asxn;
    }
  }

  // Fetch vesting data (skip in quick mode)
  let vestingData;
  if (!isQuickMode) {
    try {
      console.log('Fetching vesting data...');
      vestingData = await fetchVestingData();
      sources.tokenomist = { status: 'ok', last_updated: now };
      console.log('  Monthly distribution:', vestingData.monthly_distribution);
    } catch (error) {
      console.error('  Vesting error:', error);
      sources.tokenomist = { status: 'error', last_updated: existing?.sources.tokenomist?.last_updated || now };
      vestingData = existing?.vesting || null;
    }
  } else {
    vestingData = existing?.vesting || null;
    if (existing?.sources.tokenomist) {
      sources.tokenomist = existing.sources.tokenomist;
    }
  }

  // Fetch TVL from DefiLlama
  let tvlData;
  try {
    console.log('Fetching TVL data...');
    tvlData = await fetchTVLData();
    console.log('  TVL:', tvlData.tvl);
  } catch (error) {
    console.error('  TVL error:', error);
    tvlData = null;
  }

  // Fetch comparable tokens
  let comparables;
  if (!isQuickMode) {
    try {
      console.log('Fetching comparable tokens...');
      comparables = await fetchComparableTokens();
    } catch (error) {
      console.error('  Comparables error:', error);
      comparables = existing?.comparables || {};
    }
  } else {
    comparables = existing?.comparables || {};
  }

  // Calculate BCR
  let bcrData = {
    current: 0,
    previous_month: 0,
    tier: 'UNKNOWN',
    trend: 'stable',
    three_month_avg: 0,
  };

  if (buybackData && vestingData && coinGeckoData) {
    const currentBCR = calculateBCR(
      buybackData.current_month.amount_usd,
      vestingData.monthly_distribution,
      coinGeckoData.price.usd
    );

    const previousBCR = calculateBCR(
      buybackData.last_month.amount_usd,
      vestingData.monthly_distribution,
      coinGeckoData.price.usd
    );

    bcrData = {
      current: currentBCR,
      previous_month: previousBCR,
      tier: getBCRTier(currentBCR),
      trend: currentBCR > previousBCR ? 'increasing' : currentBCR < previousBCR ? 'decreasing' : 'stable',
      three_month_avg: (currentBCR + previousBCR) / 2, // Simplified
    };
  } else if (existing?.bcr) {
    bcrData = existing.bcr;
  }

  // Calculate P/S ratio
  let psRatio = 0;
  if (coinGeckoData?.market.market_cap && statsData?.fees_annualized) {
    psRatio = coinGeckoData.market.market_cap / statsData.fees_annualized;
  }

  // Build latest data object
  const latestData: LatestData = {
    timestamp: now,
    price: coinGeckoData?.price || existing?.price || {
      usd: 0,
      change_24h: 0,
      change_7d: 0,
      change_30d: 0,
      ath: 0,
      ath_date: '',
      ath_change_percent: 0,
    },
    market: coinGeckoData?.market || existing?.market || {
      market_cap: 0,
      market_cap_rank: 0,
      fully_diluted_valuation: 0,
      circulating_supply: 0,
      total_supply: 0,
      max_supply: 0,
    },
    exchange: {
      volume_24h: exchangeData?.volume_24h || existing?.exchange.volume_24h || 0,
      volume_7d_avg: exchangeData?.volume_7d_avg || existing?.exchange.volume_7d_avg || 0,
      open_interest: exchangeData?.open_interest || existing?.exchange.open_interest || 0,
      funding_rate: exchangeData?.funding_rate || existing?.exchange.funding_rate || 0,
      funding_rate_annualized: exchangeData?.funding_rate_annualized || existing?.exchange.funding_rate_annualized || 0,
      total_value_locked: tvlData?.tvl || existing?.exchange.total_value_locked || 0,
      hype_staked: exchangeData?.hype_staked || existing?.exchange.hype_staked || 0,
      hype_staked_percent: exchangeData?.hype_staked_percent || existing?.exchange.hype_staked_percent || 0,
    },
    revenue: {
      fees_24h: statsData?.fees_24h || existing?.revenue.fees_24h || 0,
      fees_7d: statsData?.fees_7d || existing?.revenue.fees_7d || 0,
      fees_30d: statsData?.fees_30d || existing?.revenue.fees_30d || 0,
      fees_annualized: statsData?.fees_annualized || existing?.revenue.fees_annualized || 0,
      protocol_revenue_30d: statsData?.protocol_revenue_30d || existing?.revenue.protocol_revenue_30d || 0,
      ps_ratio: psRatio || existing?.revenue.ps_ratio || 0,
    },
    buyback: buybackData || existing?.buyback || {
      current_month: { amount_usd: 0, amount_hype: 0, start_date: '' },
      last_month: { amount_usd: 0, amount_hype: 0, period: '' },
      cumulative: { amount_usd: 0, amount_hype: 0 },
    },
    vesting: vestingData || existing?.vesting || {
      monthly_distribution: 0,
      next_unlock_date: '',
      next_unlock_amount: 0,
      remaining_locked: 0,
      vesting_end_date: '',
    },
    bcr: bcrData,
    comparables: comparables || existing?.comparables || {},
    alerts: existing?.alerts || {
      active: [],
      last_triggered: '',
    },
    sources,
  };

  // Ensure data directory exists
  await fs.mkdir(DATA_DIR, { recursive: true });

  // Write latest.json
  await fs.writeFile(
    path.join(DATA_DIR, 'latest.json'),
    JSON.stringify(latestData, null, 2)
  );
  console.log('Wrote latest.json');

  // Update history.json with new data point (daily)
  if (!isQuickMode) {
    await updateHistory(latestData);
  }

  // Update intraday.json (15-min data)
  await updateIntraday(latestData);

  console.log('Data fetch complete!');
}

async function updateHistory(latest: LatestData) {
  const historyPath = path.join(DATA_DIR, 'history.json');
  let history;

  try {
    const historyData = await fs.readFile(historyPath, 'utf-8');
    history = JSON.parse(historyData);
  } catch {
    history = { daily: [], monthly: [], bcr_history: [], vesting_schedule: [] };
  }

  const today = new Date().toISOString().split('T')[0];

  // Check if we already have data for today
  const existingIndex = history.daily.findIndex((d: any) => d.date === today);

  const dailyEntry = {
    date: today,
    price: latest.price.usd,
    volume: latest.exchange.volume_24h,
    open_interest: latest.exchange.open_interest,
    funding_rate: latest.exchange.funding_rate,
    fees: latest.revenue.fees_24h,
    bcr: latest.bcr.current || null,
  };

  if (existingIndex >= 0) {
    history.daily[existingIndex] = dailyEntry;
  } else {
    history.daily.unshift(dailyEntry);
    // Keep last 90 days
    history.daily = history.daily.slice(0, 90);
  }

  history.last_updated = new Date().toISOString();

  await fs.writeFile(historyPath, JSON.stringify(history, null, 2));
  console.log('Updated history.json');
}

async function updateIntraday(latest: LatestData) {
  const intradayPath = path.join(DATA_DIR, 'intraday.json');
  let intraday;

  try {
    const intradayData = await fs.readFile(intradayPath, 'utf-8');
    intraday = JSON.parse(intradayData);
  } catch {
    intraday = { interval: '15m', data: [], summary: {} };
  }

  const now = new Date();
  const timestamp = now.toISOString();

  // Add new data point
  intraday.data.push({
    timestamp,
    price: latest.price.usd,
    volume: latest.exchange.volume_24h / 96, // Approximate 15-min volume
    oi: latest.exchange.open_interest,
    funding: latest.exchange.funding_rate,
  });

  // Keep last 24 hours (96 15-min intervals)
  const cutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  intraday.data = intraday.data.filter((d: any) => new Date(d.timestamp) > cutoff);

  // Update summary
  if (intraday.data.length > 0) {
    const prices = intraday.data.map((d: any) => d.price);
    intraday.summary = {
      high: Math.max(...prices),
      low: Math.min(...prices),
      open: intraday.data[0].price,
      close: intraday.data[intraday.data.length - 1].price,
      total_volume: intraday.data.reduce((sum: number, d: any) => sum + d.volume, 0),
      avg_oi: intraday.data.reduce((sum: number, d: any) => sum + d.oi, 0) / intraday.data.length,
      avg_funding: intraday.data.reduce((sum: number, d: any) => sum + d.funding, 0) / intraday.data.length,
    };
  }

  intraday.last_updated = timestamp;

  await fs.writeFile(intradayPath, JSON.stringify(intraday, null, 2));
  console.log('Updated intraday.json');
}

main().catch(console.error);

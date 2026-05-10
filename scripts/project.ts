#!/usr/bin/env tsx
// Price projection model - Bear/base/bull scenarios and sensitivity analysis

import * as fs from 'fs/promises';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'docs', 'data');

interface Scenario {
  label: string;
  description: string;
  assumptions: {
    volume_growth: number;
    fee_rate: number;
    ps_ratio: number;
    market_share_change: number;
  };
  projections: {
    '12m': ProjectionPeriod;
    '24m': ProjectionPeriod;
  };
}

interface ProjectionPeriod {
  price: number;
  market_cap: number;
  annualized_revenue: number;
  bcr_estimate: number;
}

interface ProjectionsData {
  generated_at: string;
  current_price: number;
  current_market_cap: number;
  scenarios: {
    bear: Scenario;
    base: Scenario;
    bull: Scenario;
  };
  sensitivity_table: {
    volume_scenarios: number[];
    ps_ratios: number[];
    prices: number[][];
  };
  valuation_comparables: Record<string, any>;
  key_metrics_forecast: Record<string, any>;
}

// Model parameters
const CIRCULATING_SUPPLY_NOW = 334_726_850;
const TOTAL_SUPPLY = 1_000_000_000;
const MONTHLY_VESTING = 10_333_333;
const AVG_FEE_RATE = 0.00025; // 2.5 bps

async function main() {
  console.log('Generating price projections...');

  // Load current data
  const latest = JSON.parse(
    await fs.readFile(path.join(DATA_DIR, 'latest.json'), 'utf-8')
  );

  const currentPrice = latest.price.usd;
  const currentVolume = latest.exchange.volume_24h;
  const currentFees = latest.revenue.fees_annualized;
  const currentMarketCap = latest.market.market_cap;

  // Calculate supply at different time horizons
  const supply12m = CIRCULATING_SUPPLY_NOW + MONTHLY_VESTING * 12;
  const supply24m = Math.min(CIRCULATING_SUPPLY_NOW + MONTHLY_VESTING * 24, TOTAL_SUPPLY);

  // Define scenarios
  const scenarios = {
    bear: createScenario(
      'Bear Case',
      'Market downturn, reduced trading activity',
      { volume_growth: -0.20, fee_rate: AVG_FEE_RATE, ps_ratio: 8, market_share_change: -0.10 },
      currentVolume,
      supply12m,
      supply24m
    ),
    base: createScenario(
      'Base Case',
      'Continued growth in line with trends',
      { volume_growth: 0.15, fee_rate: AVG_FEE_RATE, ps_ratio: 12, market_share_change: 0.05 },
      currentVolume,
      supply12m,
      supply24m
    ),
    bull: createScenario(
      'Bull Case',
      'Strong crypto bull market, major adoption',
      { volume_growth: 0.50, fee_rate: AVG_FEE_RATE, ps_ratio: 18, market_share_change: 0.20 },
      currentVolume,
      supply12m,
      supply24m
    ),
  };

  // Generate sensitivity table
  const sensitivityTable = generateSensitivityTable(currentVolume, supply12m);

  // Valuation comparables
  const valuationComparables = calculateValuationComparables(
    currentMarketCap,
    currentFees,
    latest.comparables
  );

  // Quarterly forecast
  const keyMetricsForecast = generateQuarterlyForecast(currentVolume, currentFees);

  // Build projections data
  const projections: ProjectionsData = {
    generated_at: new Date().toISOString(),
    current_price: currentPrice,
    current_market_cap: currentMarketCap,
    scenarios,
    sensitivity_table: sensitivityTable,
    valuation_comparables: valuationComparables,
    key_metrics_forecast: keyMetricsForecast,
  };

  // Write projections.json
  await fs.writeFile(
    path.join(DATA_DIR, 'projections.json'),
    JSON.stringify(projections, null, 2)
  );

  console.log('Projections generated successfully');
  console.log(`  Bear 12M: $${scenarios.bear.projections['12m'].price.toFixed(2)}`);
  console.log(`  Base 12M: $${scenarios.base.projections['12m'].price.toFixed(2)}`);
  console.log(`  Bull 12M: $${scenarios.bull.projections['12m'].price.toFixed(2)}`);
}

function createScenario(
  label: string,
  description: string,
  assumptions: {
    volume_growth: number;
    fee_rate: number;
    ps_ratio: number;
    market_share_change: number;
  },
  currentVolume: number,
  supply12m: number,
  supply24m: number
): Scenario {
  // Calculate projected metrics at 12m
  const volume12m = currentVolume * 365 * (1 + assumptions.volume_growth);
  const fees12m = volume12m * assumptions.fee_rate;
  const marketCap12m = fees12m * assumptions.ps_ratio;
  const price12m = marketCap12m / supply12m;

  // Calculate BCR estimate (simplified)
  const monthlyFees12m = fees12m / 12;
  const monthlyBuyback12m = monthlyFees12m * 0.5; // Assume 50% goes to buybacks
  const bcrEstimate12m = monthlyBuyback12m / (MONTHLY_VESTING * price12m);

  // Calculate projected metrics at 24m (compounded growth)
  const volume24m = currentVolume * 365 * Math.pow(1 + assumptions.volume_growth, 2);
  const fees24m = volume24m * assumptions.fee_rate;
  const marketCap24m = fees24m * assumptions.ps_ratio;
  const price24m = marketCap24m / supply24m;

  const monthlyFees24m = fees24m / 12;
  const monthlyBuyback24m = monthlyFees24m * 0.5;
  const bcrEstimate24m = monthlyBuyback24m / (MONTHLY_VESTING * price24m);

  return {
    label,
    description,
    assumptions,
    projections: {
      '12m': {
        price: price12m,
        market_cap: marketCap12m,
        annualized_revenue: fees12m,
        bcr_estimate: bcrEstimate12m,
      },
      '24m': {
        price: price24m,
        market_cap: marketCap24m,
        annualized_revenue: fees24m,
        bcr_estimate: bcrEstimate24m,
      },
    },
  };
}

function generateSensitivityTable(
  currentVolume: number,
  supply12m: number
): {
  volume_scenarios: number[];
  ps_ratios: number[];
  prices: number[][];
} {
  const volumeScenarios = [-0.30, -0.15, 0, 0.15, 0.30, 0.50];
  const psRatios = [6, 8, 10, 12, 15, 18];

  const prices: number[][] = [];

  for (const ps of psRatios) {
    const row: number[] = [];
    for (const volGrowth of volumeScenarios) {
      const volume = currentVolume * 365 * (1 + volGrowth);
      const fees = volume * AVG_FEE_RATE;
      const marketCap = fees * ps;
      const price = marketCap / supply12m;
      row.push(Math.round(price * 100) / 100);
    }
    prices.push(row);
  }

  return {
    volume_scenarios: volumeScenarios,
    ps_ratios: psRatios,
    prices,
  };
}

function calculateValuationComparables(
  currentMarketCap: number,
  currentFees: number,
  comparables: Record<string, any>
): Record<string, any> {
  const currentPS = currentFees > 0 ? currentMarketCap / currentFees : 0;

  const result: Record<string, any> = {
    by_ps_ratio: {},
    by_volume_market_cap: {
      current_ratio: 0,
      industry_avg_ratio: 0.35,
      implied_fair_value: 0,
    },
  };

  // Calculate implied prices using comparable P/S ratios
  for (const [key, comp] of Object.entries(comparables)) {
    if (comp.ps_ratio && comp.ps_ratio > 0) {
      const impliedMarketCap = currentFees * comp.ps_ratio;
      const impliedPrice = impliedMarketCap / CIRCULATING_SUPPLY_NOW;

      result.by_ps_ratio[`${key}_multiple`] = {
        ps_ratio: comp.ps_ratio,
        implied_hype_price: Math.round(impliedPrice * 100) / 100,
        implied_market_cap: Math.round(impliedMarketCap),
      };
    }
  }

  // Average perp DEX multiple
  const psRatios = Object.values(comparables)
    .map((c: any) => c.ps_ratio)
    .filter((ps: number) => ps > 0);

  if (psRatios.length > 0) {
    const avgPS = psRatios.reduce((a: number, b: number) => a + b, 0) / psRatios.length;
    const impliedMarketCap = currentFees * avgPS;
    const impliedPrice = impliedMarketCap / CIRCULATING_SUPPLY_NOW;

    result.by_ps_ratio.average_perp_dex = {
      ps_ratio: Math.round(avgPS * 10) / 10,
      implied_hype_price: Math.round(impliedPrice * 100) / 100,
      implied_market_cap: Math.round(impliedMarketCap),
    };
  }

  return result;
}

function generateQuarterlyForecast(
  currentVolume: number,
  currentFees: number
): { quarterly: Array<Record<string, any>> } {
  const quarters = ['Q1', 'Q2', 'Q3', 'Q4'];
  const currentYear = new Date().getFullYear();
  const quarterlyGrowth = 0.15; // 15% QoQ growth assumption

  const quarterly = quarters.map((q, i) => {
    const growthFactor = Math.pow(1 + quarterlyGrowth, i + 1);
    const projectedVolume = currentVolume * 90 * growthFactor; // 90 days
    const projectedFees = projectedVolume * AVG_FEE_RATE;
    const projectedBuyback = projectedFees * 0.5;
    const supplyIncrease = MONTHLY_VESTING * 3;

    // Estimate BCR
    const avgPriceEstimate = (currentFees * 12 * 12) / (CIRCULATING_SUPPLY_NOW + supplyIncrease * (i + 1));
    const bcrForecast = projectedBuyback / 3 / (MONTHLY_VESTING * avgPriceEstimate);

    return {
      quarter: `${q} ${currentYear}`,
      projected_volume: Math.round(projectedVolume),
      projected_fees: Math.round(projectedFees),
      projected_buyback: Math.round(projectedBuyback),
      supply_increase: supplyIncrease,
      bcr_forecast: Math.round(bcrForecast * 100) / 100,
    };
  });

  return { quarterly };
}

main().catch(console.error);

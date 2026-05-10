// ASXN API - Buyback amounts, revenue breakdown
// Tracks Hyperliquid assistance fund buybacks

export interface BuybackData {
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
  history: Array<{
    month: string;
    amount_usd: number;
    amount_hype: number;
    avg_price: number;
  }>;
}

// Known buyback wallet addresses
const BUYBACK_WALLETS = [
  '0x2Df1c51E09aECF9cacB7bc98cB1742757f163dF7', // Assistance Fund
];

// ASXN API endpoint (may need verification)
const ASXN_API = 'https://api.asxn.xyz/v1';

export async function fetchBuybackData(): Promise<BuybackData> {
  try {
    // Try ASXN API first
    const response = await fetch(`${ASXN_API}/hyperliquid/buybacks`, {
      headers: { 'Accept': 'application/json' },
    });

    if (response.ok) {
      const data = await response.json();
      return parseAsxnResponse(data);
    }
  } catch (error) {
    console.warn('ASXN API unavailable, using on-chain data');
  }

  // Fallback: Fetch from on-chain data via Hyperliquid API
  return fetchBuybacksFromChain();
}

function parseAsxnResponse(data: any): BuybackData {
  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastMonthStr = `${lastMonth.getFullYear()}-${String(lastMonth.getMonth() + 1).padStart(2, '0')}`;

  const monthlyData = data.monthly || [];
  const currentMonthData = monthlyData.find((m: any) => m.month === currentMonth) || {};
  const lastMonthData = monthlyData.find((m: any) => m.month === lastMonthStr) || {};

  return {
    current_month: {
      amount_usd: currentMonthData.amount_usd || 0,
      amount_hype: currentMonthData.amount_hype || 0,
      start_date: `${currentMonth}-01T00:00:00Z`,
    },
    last_month: {
      amount_usd: lastMonthData.amount_usd || 0,
      amount_hype: lastMonthData.amount_hype || 0,
      period: lastMonthStr,
    },
    cumulative: {
      amount_usd: data.cumulative_usd || 0,
      amount_hype: data.cumulative_hype || 0,
    },
    history: monthlyData.map((m: any) => ({
      month: m.month,
      amount_usd: m.amount_usd || 0,
      amount_hype: m.amount_hype || 0,
      avg_price: m.amount_hype > 0 ? m.amount_usd / m.amount_hype : 0,
    })),
  };
}

async function fetchBuybacksFromChain(): Promise<BuybackData> {
  // Fetch transfer history for buyback wallet
  const HYPERLIQUID_API = 'https://api.hyperliquid.xyz/info';

  try {
    const response = await fetch(HYPERLIQUID_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'userFills',
        user: BUYBACK_WALLETS[0],
      }),
    });

    if (response.ok) {
      const fills = await response.json();
      return aggregateBuybacksFromFills(fills);
    }
  } catch (error) {
    console.warn('Failed to fetch on-chain buyback data');
  }

  // Return mock/estimated data if all else fails
  return getEstimatedBuybackData();
}

function aggregateBuybacksFromFills(fills: any[]): BuybackData {
  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastMonthStr = `${lastMonth.getFullYear()}-${String(lastMonth.getMonth() + 1).padStart(2, '0')}`;

  // Filter for HYPE buys
  const hypeBuys = fills.filter((f: any) =>
    f.coin === 'HYPE' && f.side === 'B'
  );

  // Aggregate by month
  const monthlyAgg: Record<string, { usd: number; hype: number }> = {};
  let totalUsd = 0;
  let totalHype = 0;

  for (const fill of hypeBuys) {
    const date = new Date(fill.time);
    const month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    const sz = parseFloat(fill.sz) || 0;
    const px = parseFloat(fill.px) || 0;
    const usdValue = sz * px;

    if (!monthlyAgg[month]) {
      monthlyAgg[month] = { usd: 0, hype: 0 };
    }
    monthlyAgg[month].usd += usdValue;
    monthlyAgg[month].hype += sz;
    totalUsd += usdValue;
    totalHype += sz;
  }

  const currentData = monthlyAgg[currentMonth] || { usd: 0, hype: 0 };
  const lastData = monthlyAgg[lastMonthStr] || { usd: 0, hype: 0 };

  return {
    current_month: {
      amount_usd: currentData.usd,
      amount_hype: currentData.hype,
      start_date: `${currentMonth}-01T00:00:00Z`,
    },
    last_month: {
      amount_usd: lastData.usd,
      amount_hype: lastData.hype,
      period: lastMonthStr,
    },
    cumulative: {
      amount_usd: totalUsd,
      amount_hype: totalHype,
    },
    history: Object.entries(monthlyAgg)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, data]) => ({
        month,
        amount_usd: data.usd,
        amount_hype: data.hype,
        avg_price: data.hype > 0 ? data.usd / data.hype : 0,
      })),
  };
}

function getEstimatedBuybackData(): BuybackData {
  // Return placeholder data structure
  // This would be populated with known historical data
  return {
    current_month: {
      amount_usd: 0,
      amount_hype: 0,
      start_date: new Date().toISOString(),
    },
    last_month: {
      amount_usd: 0,
      amount_hype: 0,
      period: '',
    },
    cumulative: {
      amount_usd: 0,
      amount_hype: 0,
    },
    history: [],
  };
}

export function calculateBCR(
  monthlyBuybackUsd: number,
  monthlyDistributionHype: number,
  currentPrice: number
): number {
  if (monthlyDistributionHype === 0 || currentPrice === 0) return 0;
  const distributionValue = monthlyDistributionHype * currentPrice;
  return monthlyBuybackUsd / distributionValue;
}

export function getBCRTier(bcr: number): string {
  if (bcr >= 1.5) return 'STRONG';
  if (bcr >= 1.0) return 'HEALTHY';
  if (bcr >= 0.5) return 'WATCH';
  return 'ALERT';
}

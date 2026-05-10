// Hyperliquid Stats - Fee revenue, HLP data
// Fetches from stats.hyperliquid.xyz or similar endpoints

export interface HyperliquidStatsData {
  fees_24h: number;
  fees_7d: number;
  fees_30d: number;
  fees_annualized: number;
  protocol_revenue_30d: number;
  hlp_tvl: number;
  hlp_pnl_24h: number;
}

// Note: These endpoints may need to be verified/updated based on actual availability
const STATS_API = 'https://stats.hyperliquid.xyz/api';

export async function fetchHyperliquidStats(): Promise<HyperliquidStatsData> {
  try {
    // Try to fetch from stats API
    const response = await fetch(`${STATS_API}/fees`, {
      headers: { 'Accept': 'application/json' },
    });

    if (response.ok) {
      const data = await response.json();
      return parseStatsResponse(data);
    }
  } catch (error) {
    console.warn('Stats API unavailable, using calculated estimates');
  }

  // Fallback: Calculate from exchange volume
  return calculateFeesFromVolume();
}

function parseStatsResponse(data: any): HyperliquidStatsData {
  return {
    fees_24h: data.fees_24h || 0,
    fees_7d: data.fees_7d || 0,
    fees_30d: data.fees_30d || 0,
    fees_annualized: (data.fees_30d || 0) * 12,
    protocol_revenue_30d: (data.fees_30d || 0) * 0.5, // Assume 50% protocol take
    hlp_tvl: data.hlp_tvl || 0,
    hlp_pnl_24h: data.hlp_pnl_24h || 0,
  };
}

async function calculateFeesFromVolume(): Promise<HyperliquidStatsData> {
  // Fetch volume data from Hyperliquid API
  const HYPERLIQUID_API = 'https://api.hyperliquid.xyz/info';

  const response = await fetch(HYPERLIQUID_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'clearinghouseState' }),
  });

  if (!response.ok) {
    throw new Error(`Hyperliquid API error: ${response.status}`);
  }

  const data = await response.json();

  // Sum up daily volume
  let totalVolume24h = 0;
  for (const context of data.assetContexts || []) {
    totalVolume24h += parseFloat(context.dayNtlVlm) || 0;
  }

  // Estimate fees (average ~2.5 bps)
  const avgFeeRate = 0.00025;
  const fees24h = totalVolume24h * avgFeeRate;

  return {
    fees_24h: fees24h,
    fees_7d: fees24h * 7,
    fees_30d: fees24h * 30,
    fees_annualized: fees24h * 365,
    protocol_revenue_30d: fees24h * 30 * 0.5, // 50% protocol revenue
    hlp_tvl: 0,
    hlp_pnl_24h: 0,
  };
}

export async function fetchHLPData(): Promise<{
  tvl: number;
  apy: number;
  pnl_24h: number;
  pnl_7d: number;
}> {
  try {
    const response = await fetch(`${STATS_API}/hlp`, {
      headers: { 'Accept': 'application/json' },
    });

    if (response.ok) {
      const data = await response.json();
      return {
        tvl: data.tvl || 0,
        apy: data.apy || 0,
        pnl_24h: data.pnl_24h || 0,
        pnl_7d: data.pnl_7d || 0,
      };
    }
  } catch (error) {
    console.warn('HLP data unavailable');
  }

  return {
    tvl: 0,
    apy: 0,
    pnl_24h: 0,
    pnl_7d: 0,
  };
}

export async function fetchDailyFees(days: number = 30): Promise<Array<{
  date: string;
  fees: number;
  volume: number;
}>> {
  try {
    const response = await fetch(`${STATS_API}/daily-fees?days=${days}`, {
      headers: { 'Accept': 'application/json' },
    });

    if (response.ok) {
      const data = await response.json();
      return data.map((d: any) => ({
        date: d.date,
        fees: d.fees || 0,
        volume: d.volume || 0,
      }));
    }
  } catch (error) {
    console.warn('Daily fees data unavailable');
  }

  // Return empty array if unavailable
  return [];
}

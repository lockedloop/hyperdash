// Token Terminal API - P/S ratios for comparables
// https://tokenterminal.com/

export interface TokenTerminalData {
  ps_ratio: number;
  market_cap: number;
  revenue_30d: number;
  revenue_annualized: number;
  fully_diluted_market_cap: number;
}

export interface ComparableMetrics {
  protocol: string;
  ps_ratio: number;
  market_cap: number;
  revenue_30d: number;
  tvl: number;
}

// Note: Token Terminal requires API key
const TOKEN_TERMINAL_API = 'https://api.tokenterminal.com/v2';

export async function fetchTokenTerminalData(projectId: string = 'hyperliquid'): Promise<TokenTerminalData | null> {
  const apiKey = process.env.TOKEN_TERMINAL_API_KEY;

  if (!apiKey) {
    console.warn('TOKEN_TERMINAL_API_KEY not set');
    return null;
  }

  try {
    const response = await fetch(`${TOKEN_TERMINAL_API}/projects/${projectId}`, {
      headers: {
        'Accept': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
    });

    if (!response.ok) {
      throw new Error(`Token Terminal API error: ${response.status}`);
    }

    const data = await response.json();

    return {
      ps_ratio: data.ps_ratio || 0,
      market_cap: data.market_cap || 0,
      revenue_30d: data.revenue_30d || 0,
      revenue_annualized: (data.revenue_30d || 0) * 12,
      fully_diluted_market_cap: data.fully_diluted_market_cap || 0,
    };
  } catch (error) {
    console.warn('Failed to fetch Token Terminal data:', error);
    return null;
  }
}

export async function fetchComparableProtocols(): Promise<ComparableMetrics[]> {
  const apiKey = process.env.TOKEN_TERMINAL_API_KEY;

  if (!apiKey) {
    console.warn('TOKEN_TERMINAL_API_KEY not set, using calculated P/S ratios');
    return calculatePSRatios();
  }

  const protocols = ['hyperliquid', 'gmx', 'dydx', 'vertex-protocol'];

  const results = await Promise.all(
    protocols.map(async (projectId) => {
      try {
        const response = await fetch(`${TOKEN_TERMINAL_API}/projects/${projectId}`, {
          headers: {
            'Accept': 'application/json',
            'Authorization': `Bearer ${apiKey}`,
          },
        });

        if (!response.ok) return null;

        const data = await response.json();

        return {
          protocol: projectId,
          ps_ratio: data.ps_ratio || 0,
          market_cap: data.market_cap || 0,
          revenue_30d: data.revenue_30d || 0,
          tvl: data.tvl || 0,
        };
      } catch (error) {
        return null;
      }
    })
  );

  return results.filter((r): r is ComparableMetrics => r !== null);
}

function calculatePSRatios(): ComparableMetrics[] {
  // Fallback: Return estimated P/S ratios based on public data
  // These would need to be updated regularly
  return [
    {
      protocol: 'hyperliquid',
      ps_ratio: 10.8,
      market_cap: 8320000000,
      revenue_30d: 75200000,
      tvl: 2100000000,
    },
    {
      protocol: 'dydx',
      ps_ratio: 25.4,
      market_cap: 1250000000,
      revenue_30d: 4100000,
      tvl: 380000000,
    },
    {
      protocol: 'gmx',
      ps_ratio: 8.2,
      market_cap: 520000000,
      revenue_30d: 5300000,
      tvl: 620000000,
    },
    {
      protocol: 'vertex-protocol',
      ps_ratio: 12.5,
      market_cap: 180000000,
      revenue_30d: 1200000,
      tvl: 85000000,
    },
  ];
}

export function calculatePSRatio(marketCap: number, annualizedRevenue: number): number {
  if (annualizedRevenue === 0) return 0;
  return marketCap / annualizedRevenue;
}

export function calculateImpliedPrice(
  currentRevenue: number,
  targetPSRatio: number,
  circulatingSupply: number
): number {
  if (circulatingSupply === 0) return 0;
  const impliedMarketCap = currentRevenue * 12 * targetPSRatio;
  return impliedMarketCap / circulatingSupply;
}

export async function fetchRevenueHistory(projectId: string = 'hyperliquid', days: number = 30): Promise<Array<{
  date: string;
  revenue: number;
}>> {
  const apiKey = process.env.TOKEN_TERMINAL_API_KEY;

  if (!apiKey) {
    return [];
  }

  try {
    const response = await fetch(
      `${TOKEN_TERMINAL_API}/projects/${projectId}/metrics?metric=revenue&interval=daily&limit=${days}`,
      {
        headers: {
          'Accept': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
      }
    );

    if (!response.ok) {
      throw new Error(`Token Terminal API error: ${response.status}`);
    }

    const data = await response.json();

    return data.data.map((item: any) => ({
      date: item.date,
      revenue: item.value || 0,
    }));
  } catch (error) {
    console.warn('Failed to fetch revenue history:', error);
    return [];
  }
}

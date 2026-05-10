// DefiLlama API - TVL data
// https://defillama.com/docs/api

export interface DefiLlamaData {
  tvl: number;
  tvl_change_24h: number;
  tvl_change_7d: number;
  chain_tvls: Record<string, number>;
}

export interface ProtocolComparable {
  name: string;
  slug: string;
  tvl: number;
  volume_24h: number;
  fees_24h: number;
  revenue_24h: number;
}

const DEFILLAMA_API = 'https://api.llama.fi';
const HYPERLIQUID_SLUG = 'hyperliquid';

export async function fetchTVLData(): Promise<DefiLlamaData> {
  const response = await fetch(`${DEFILLAMA_API}/protocol/${HYPERLIQUID_SLUG}`, {
    headers: { 'Accept': 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`DefiLlama API error: ${response.status} ${response.statusText}`);
  }

  const data = await response.json();

  // Calculate TVL changes
  const currentTvl = data.currentChainTvls?.['Hyperliquid'] || data.tvl || 0;

  // Get historical TVL for change calculations
  const tvlHistory = data.tvl || [];
  const now = Date.now() / 1000;
  const dayAgo = now - 86400;
  const weekAgo = now - 604800;

  const tvl24hAgo = findClosestTvl(tvlHistory, dayAgo);
  const tvl7dAgo = findClosestTvl(tvlHistory, weekAgo);

  const tvlChange24h = tvl24hAgo > 0 ? ((currentTvl - tvl24hAgo) / tvl24hAgo) * 100 : 0;
  const tvlChange7d = tvl7dAgo > 0 ? ((currentTvl - tvl7dAgo) / tvl7dAgo) * 100 : 0;

  return {
    tvl: currentTvl,
    tvl_change_24h: tvlChange24h,
    tvl_change_7d: tvlChange7d,
    chain_tvls: data.currentChainTvls || {},
  };
}

function findClosestTvl(history: Array<{ date: number; totalLiquidityUSD: number }>, targetTimestamp: number): number {
  if (!history || history.length === 0) return 0;

  let closest = history[0];
  let minDiff = Math.abs(history[0].date - targetTimestamp);

  for (const point of history) {
    const diff = Math.abs(point.date - targetTimestamp);
    if (diff < minDiff) {
      minDiff = diff;
      closest = point;
    }
  }

  return closest.totalLiquidityUSD || 0;
}

export async function fetchComparableProtocols(): Promise<ProtocolComparable[]> {
  // Fetch data for comparable perp DEXes
  const protocols = ['hyperliquid', 'gmx', 'dydx', 'vertex-protocol'];

  const results = await Promise.all(
    protocols.map(async (slug) => {
      try {
        const [protocolRes, feesRes] = await Promise.all([
          fetch(`${DEFILLAMA_API}/protocol/${slug}`),
          fetch(`${DEFILLAMA_API}/summary/fees/${slug}?dataType=dailyFees`),
        ]);

        const protocolData = protocolRes.ok ? await protocolRes.json() : null;
        const feesData = feesRes.ok ? await feesRes.json() : null;

        if (!protocolData) return null;

        return {
          name: protocolData.name,
          slug: slug,
          tvl: protocolData.tvl || 0,
          volume_24h: 0, // Would need additional API call
          fees_24h: feesData?.total24h || 0,
          revenue_24h: feesData?.totalRevenue24h || 0,
        };
      } catch (error) {
        console.warn(`Failed to fetch ${slug}:`, error);
        return null;
      }
    })
  );

  return results.filter((r): r is ProtocolComparable => r !== null);
}

export async function fetchHistoricalTVL(days: number = 30): Promise<Array<{ date: string; tvl: number }>> {
  const response = await fetch(`${DEFILLAMA_API}/protocol/${HYPERLIQUID_SLUG}`, {
    headers: { 'Accept': 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`DefiLlama API error: ${response.status}`);
  }

  const data = await response.json();
  const tvlHistory = data.tvl || [];

  // Filter to last N days
  const cutoff = Date.now() / 1000 - days * 86400;

  return tvlHistory
    .filter((point: { date: number }) => point.date >= cutoff)
    .map((point: { date: number; totalLiquidityUSD: number }) => ({
      date: new Date(point.date * 1000).toISOString().split('T')[0],
      tvl: point.totalLiquidityUSD,
    }));
}

export async function fetchDexVolumes(): Promise<{
  hyperliquid: number;
  comparables: Record<string, number>;
}> {
  try {
    const response = await fetch(`${DEFILLAMA_API}/overview/dexs?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true`, {
      headers: { 'Accept': 'application/json' },
    });

    if (!response.ok) {
      throw new Error(`DefiLlama API error: ${response.status}`);
    }

    const data = await response.json();
    const protocols = data.protocols || [];

    const volumeMap: Record<string, number> = {};

    for (const protocol of protocols) {
      const slug = protocol.defillamaId || protocol.name?.toLowerCase();
      if (['hyperliquid', 'gmx', 'dydx', 'vertex-protocol'].includes(slug)) {
        volumeMap[slug] = protocol.total24h || 0;
      }
    }

    return {
      hyperliquid: volumeMap['hyperliquid'] || 0,
      comparables: volumeMap,
    };
  } catch (error) {
    console.warn('Failed to fetch DEX volumes:', error);
    return { hyperliquid: 0, comparables: {} };
  }
}

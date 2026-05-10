// Hyperliquid Info API - Volume, OI, funding, markets
// https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api

export interface HyperliquidExchangeData {
  volume_24h: number;
  volume_7d_avg: number;
  open_interest: number;
  funding_rate: number;
  funding_rate_annualized: number;
  total_value_locked: number;
  hype_staked: number;
  hype_staked_percent: number;
}

export interface HypeSpotData {
  price: number;
  volume_24h: number;
}

const HYPERLIQUID_API = 'https://api.hyperliquid.xyz/info';

async function postRequest<T>(body: object): Promise<T> {
  const response = await fetch(HYPERLIQUID_API, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`Hyperliquid API error: ${response.status} ${response.statusText}`);
  }

  return response.json();
}

export async function fetchExchangeData(): Promise<HyperliquidExchangeData> {
  // Fetch meta and asset contexts
  const [meta, clearinghouseState] = await Promise.all([
    postRequest<{ universe: Array<{ name: string; szDecimals: number }> }>({ type: 'meta' }),
    postRequest<{ assetContexts: Array<{ funding: string; openInterest: string; dayNtlVlm: string }> }>({ type: 'clearinghouseState' }),
  ]);

  // Calculate totals across all markets
  let totalVolume24h = 0;
  let totalOpenInterest = 0;
  let hypeFundingRate = 0;

  for (let i = 0; i < meta.universe.length; i++) {
    const asset = meta.universe[i];
    const context = clearinghouseState.assetContexts[i];

    if (context) {
      totalVolume24h += parseFloat(context.dayNtlVlm) || 0;
      totalOpenInterest += parseFloat(context.openInterest) || 0;

      // Get HYPE funding rate specifically
      if (asset.name === 'HYPE') {
        hypeFundingRate = parseFloat(context.funding) || 0;
      }
    }
  }

  // Fetch staking info
  const stakingInfo = await fetchStakingInfo();

  return {
    volume_24h: totalVolume24h,
    volume_7d_avg: totalVolume24h, // Will be calculated from history
    open_interest: totalOpenInterest,
    funding_rate: hypeFundingRate,
    funding_rate_annualized: hypeFundingRate * 3 * 365 * 100, // 8-hour funding * 3 * 365
    total_value_locked: 0, // Will be fetched from DefiLlama
    hype_staked: stakingInfo.totalStaked,
    hype_staked_percent: stakingInfo.stakedPercent,
  };
}

async function fetchStakingInfo(): Promise<{ totalStaked: number; stakedPercent: number }> {
  try {
    // Fetch validator summaries
    const validatorSummaries = await postRequest<Array<{
      validator: string;
      stake: string;
    }>>({ type: 'validatorSummaries' });

    let totalStaked = 0;
    for (const validator of validatorSummaries) {
      totalStaked += parseFloat(validator.stake) || 0;
    }

    // Estimate staked percent (assuming 1B total supply)
    const stakedPercent = (totalStaked / 1_000_000_000) * 100;

    return {
      totalStaked,
      stakedPercent,
    };
  } catch (error) {
    console.warn('Failed to fetch staking info:', error);
    return { totalStaked: 0, stakedPercent: 0 };
  }
}

export async function fetchHypeSpotData(): Promise<HypeSpotData> {
  const spotMeta = await postRequest<{
    tokens: Array<{ name: string; index: number }>;
  }>({ type: 'spotMeta' });

  const hypeToken = spotMeta.tokens.find(t => t.name === 'HYPE');
  if (!hypeToken) {
    throw new Error('HYPE token not found in spot markets');
  }

  // Fetch spot clearinghouse state for HYPE
  const spotState = await postRequest<{
    balances: Array<{ coin: string; total: string }>;
  }>({
    type: 'spotClearinghouseState',
    user: '0x0000000000000000000000000000000000000000', // Get market-wide data
  });

  // Get mid price from order book
  const l2Book = await postRequest<{
    levels: Array<Array<{ px: string; sz: string }>>;
  }>({
    type: 'l2Book',
    coin: 'HYPE',
  });

  let midPrice = 0;
  if (l2Book.levels && l2Book.levels[0]?.length && l2Book.levels[1]?.length) {
    const bestBid = parseFloat(l2Book.levels[0][0].px);
    const bestAsk = parseFloat(l2Book.levels[1][0].px);
    midPrice = (bestBid + bestAsk) / 2;
  }

  return {
    price: midPrice,
    volume_24h: 0, // Would need to aggregate from trades
  };
}

export async function fetchFundingHistory(days: number = 7): Promise<Array<{
  time: number;
  coin: string;
  fundingRate: number;
}>> {
  const endTime = Date.now();
  const startTime = endTime - days * 24 * 60 * 60 * 1000;

  const response = await postRequest<Array<{
    time: number;
    coin: string;
    fundingRate: string;
  }>>({
    type: 'fundingHistory',
    coin: 'HYPE',
    startTime,
    endTime,
  });

  return response.map(item => ({
    time: item.time,
    coin: item.coin,
    fundingRate: parseFloat(item.fundingRate),
  }));
}

export async function fetchAllMarkets(): Promise<Array<{
  name: string;
  volume24h: number;
  openInterest: number;
  fundingRate: number;
}>> {
  const [meta, clearinghouseState] = await Promise.all([
    postRequest<{ universe: Array<{ name: string }> }>({ type: 'meta' }),
    postRequest<{ assetContexts: Array<{ funding: string; openInterest: string; dayNtlVlm: string }> }>({ type: 'clearinghouseState' }),
  ]);

  return meta.universe.map((asset, i) => {
    const context = clearinghouseState.assetContexts[i];
    return {
      name: asset.name,
      volume24h: context ? parseFloat(context.dayNtlVlm) || 0 : 0,
      openInterest: context ? parseFloat(context.openInterest) || 0 : 0,
      fundingRate: context ? parseFloat(context.funding) || 0 : 0,
    };
  });
}

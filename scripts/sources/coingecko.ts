// CoinGecko API - Price, market cap, supply data
// https://docs.coingecko.com/reference/introduction

export interface CoinGeckoData {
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
}

const COINGECKO_API = 'https://api.coingecko.com/api/v3';
const HYPE_ID = 'hyperliquid'; // CoinGecko ID for HYPE

export async function fetchCoinGeckoData(): Promise<CoinGeckoData> {
  const apiKey = process.env.COINGECKO_API_KEY;
  const headers: HeadersInit = {
    'Accept': 'application/json',
  };

  if (apiKey) {
    headers['x-cg-demo-api-key'] = apiKey;
  }

  const url = `${COINGECKO_API}/coins/${HYPE_ID}?localization=false&tickers=false&community_data=false&developer_data=false&sparkline=false`;

  const response = await fetch(url, { headers });

  if (!response.ok) {
    throw new Error(`CoinGecko API error: ${response.status} ${response.statusText}`);
  }

  const data = await response.json();

  return {
    price: {
      usd: data.market_data.current_price.usd,
      change_24h: data.market_data.price_change_percentage_24h || 0,
      change_7d: data.market_data.price_change_percentage_7d || 0,
      change_30d: data.market_data.price_change_percentage_30d || 0,
      ath: data.market_data.ath.usd,
      ath_date: data.market_data.ath_date.usd,
      ath_change_percent: data.market_data.ath_change_percentage.usd,
    },
    market: {
      market_cap: data.market_data.market_cap.usd,
      market_cap_rank: data.market_cap_rank,
      fully_diluted_valuation: data.market_data.fully_diluted_valuation?.usd || 0,
      circulating_supply: data.market_data.circulating_supply,
      total_supply: data.market_data.total_supply,
      max_supply: data.market_data.max_supply || data.market_data.total_supply,
    },
  };
}

export async function fetchHistoricalPrices(days: number = 30): Promise<Array<{ date: string; price: number }>> {
  const apiKey = process.env.COINGECKO_API_KEY;
  const headers: HeadersInit = {
    'Accept': 'application/json',
  };

  if (apiKey) {
    headers['x-cg-demo-api-key'] = apiKey;
  }

  const url = `${COINGECKO_API}/coins/${HYPE_ID}/market_chart?vs_currency=usd&days=${days}`;

  const response = await fetch(url, { headers });

  if (!response.ok) {
    throw new Error(`CoinGecko API error: ${response.status} ${response.statusText}`);
  }

  const data = await response.json();

  return data.prices.map(([timestamp, price]: [number, number]) => ({
    date: new Date(timestamp).toISOString().split('T')[0],
    price,
  }));
}

export async function fetchComparableTokens(): Promise<Record<string, {
  symbol: string;
  market_cap: number;
  ps_ratio: number;
  volume_24h: number;
}>> {
  const tokens = [
    { id: 'dydx-chain', symbol: 'DYDX' },
    { id: 'gmx', symbol: 'GMX' },
    { id: 'vertex-protocol', symbol: 'VRTX' },
  ];

  const apiKey = process.env.COINGECKO_API_KEY;
  const headers: HeadersInit = {
    'Accept': 'application/json',
  };

  if (apiKey) {
    headers['x-cg-demo-api-key'] = apiKey;
  }

  const ids = tokens.map(t => t.id).join(',');
  const url = `${COINGECKO_API}/coins/markets?vs_currency=usd&ids=${ids}`;

  const response = await fetch(url, { headers });

  if (!response.ok) {
    throw new Error(`CoinGecko API error: ${response.status} ${response.statusText}`);
  }

  const data = await response.json();

  const result: Record<string, {
    symbol: string;
    market_cap: number;
    ps_ratio: number;
    volume_24h: number;
  }> = {};

  for (const token of data) {
    const tokenInfo = tokens.find(t => t.id === token.id);
    if (tokenInfo) {
      result[tokenInfo.symbol.toLowerCase()] = {
        symbol: tokenInfo.symbol,
        market_cap: token.market_cap,
        ps_ratio: 0, // Will be calculated later with revenue data
        volume_24h: token.total_volume,
      };
    }
  }

  return result;
}

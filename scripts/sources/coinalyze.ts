// Coinalyze API - HYPE perp data on CEXes
// https://coinalyze.net/

export interface CoinalyzeData {
  cex_volume_24h: number;
  cex_open_interest: number;
  cex_funding_rate: number;
  exchanges: Array<{
    exchange: string;
    volume_24h: number;
    open_interest: number;
    funding_rate: number;
  }>;
}

// Note: Coinalyze requires API key for most endpoints
const COINALYZE_API = 'https://api.coinalyze.net/v1';

export async function fetchCEXPerpData(): Promise<CoinalyzeData> {
  const apiKey = process.env.COINALYZE_API_KEY;

  if (!apiKey) {
    console.warn('COINALYZE_API_KEY not set, returning empty data');
    return getEmptyData();
  }

  try {
    const [oiRes, fundingRes] = await Promise.all([
      fetch(`${COINALYZE_API}/open-interest?symbols=HYPEUSDT`, {
        headers: {
          'Accept': 'application/json',
          'api-key': apiKey,
        },
      }),
      fetch(`${COINALYZE_API}/funding-rate?symbols=HYPEUSDT`, {
        headers: {
          'Accept': 'application/json',
          'api-key': apiKey,
        },
      }),
    ]);

    if (!oiRes.ok || !fundingRes.ok) {
      throw new Error('Coinalyze API error');
    }

    const oiData = await oiRes.json();
    const fundingData = await fundingRes.json();

    return aggregateCoinalyzeData(oiData, fundingData);
  } catch (error) {
    console.warn('Failed to fetch Coinalyze data:', error);
    return getEmptyData();
  }
}

function aggregateCoinalyzeData(oiData: any[], fundingData: any[]): CoinalyzeData {
  const exchanges: Array<{
    exchange: string;
    volume_24h: number;
    open_interest: number;
    funding_rate: number;
  }> = [];

  let totalOI = 0;
  let totalVolume = 0;
  let weightedFunding = 0;

  // Process OI data
  for (const item of oiData) {
    const exchange = item.exchange || 'unknown';
    const oi = parseFloat(item.openInterest) || 0;
    const volume = parseFloat(item.volume24h) || 0;

    // Find matching funding rate
    const fundingItem = fundingData.find((f: any) => f.exchange === exchange);
    const funding = fundingItem ? parseFloat(fundingItem.fundingRate) || 0 : 0;

    exchanges.push({
      exchange,
      volume_24h: volume,
      open_interest: oi,
      funding_rate: funding,
    });

    totalOI += oi;
    totalVolume += volume;
    weightedFunding += funding * oi; // Weight by OI
  }

  const avgFunding = totalOI > 0 ? weightedFunding / totalOI : 0;

  return {
    cex_volume_24h: totalVolume,
    cex_open_interest: totalOI,
    cex_funding_rate: avgFunding,
    exchanges,
  };
}

function getEmptyData(): CoinalyzeData {
  return {
    cex_volume_24h: 0,
    cex_open_interest: 0,
    cex_funding_rate: 0,
    exchanges: [],
  };
}

export async function fetchOIHistory(symbol: string = 'HYPEUSDT', interval: string = '1d', limit: number = 30): Promise<Array<{
  timestamp: number;
  open_interest: number;
}>> {
  const apiKey = process.env.COINALYZE_API_KEY;

  if (!apiKey) {
    return [];
  }

  try {
    const response = await fetch(
      `${COINALYZE_API}/open-interest-history?symbols=${symbol}&interval=${interval}&limit=${limit}`,
      {
        headers: {
          'Accept': 'application/json',
          'api-key': apiKey,
        },
      }
    );

    if (!response.ok) {
      throw new Error('Coinalyze API error');
    }

    const data = await response.json();

    return data.map((item: any) => ({
      timestamp: item.timestamp,
      open_interest: parseFloat(item.openInterest) || 0,
    }));
  } catch (error) {
    console.warn('Failed to fetch OI history:', error);
    return [];
  }
}

export async function fetchFundingHistory(symbol: string = 'HYPEUSDT', interval: string = '8h', limit: number = 90): Promise<Array<{
  timestamp: number;
  funding_rate: number;
}>> {
  const apiKey = process.env.COINALYZE_API_KEY;

  if (!apiKey) {
    return [];
  }

  try {
    const response = await fetch(
      `${COINALYZE_API}/funding-rate-history?symbols=${symbol}&interval=${interval}&limit=${limit}`,
      {
        headers: {
          'Accept': 'application/json',
          'api-key': apiKey,
        },
      }
    );

    if (!response.ok) {
      throw new Error('Coinalyze API error');
    }

    const data = await response.json();

    return data.map((item: any) => ({
      timestamp: item.timestamp,
      funding_rate: parseFloat(item.fundingRate) || 0,
    }));
  } catch (error) {
    console.warn('Failed to fetch funding history:', error);
    return [];
  }
}

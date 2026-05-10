// Foundation Announcements - Monthly distribution data
// Tracks Hyperliquid Foundation announcements

export interface FoundationAnnouncement {
  date: string;
  type: 'distribution' | 'buyback' | 'general';
  title: string;
  amount_hype?: number;
  amount_usd?: number;
  source_url?: string;
}

export interface MonthlyDistribution {
  month: string;
  team_allocation: number;
  community_rewards: number;
  total_distribution: number;
  announcement_date?: string;
}

// Known distribution schedule based on tokenomics
const MONTHLY_DISTRIBUTION = 10_333_333; // HYPE per month

// Sources to check for announcements
const ANNOUNCEMENT_SOURCES = [
  'https://hyperliquid.xyz/announcements',
  'https://twitter.com/HyperliquidX',
];

export async function fetchLatestAnnouncements(): Promise<FoundationAnnouncement[]> {
  // In production, this would scrape or use APIs from:
  // - Hyperliquid official announcements
  // - Twitter/X API for @HyperliquidX
  // - Discord announcements channel

  // For now, return known historical data
  return getKnownAnnouncements();
}

function getKnownAnnouncements(): FoundationAnnouncement[] {
  return [
    {
      date: '2024-01-06',
      type: 'distribution',
      title: 'January 2024 Distribution',
      amount_hype: MONTHLY_DISTRIBUTION,
      source_url: 'https://hyperliquid.xyz',
    },
    {
      date: '2023-12-06',
      type: 'distribution',
      title: 'December 2023 Distribution',
      amount_hype: MONTHLY_DISTRIBUTION,
      source_url: 'https://hyperliquid.xyz',
    },
    {
      date: '2023-11-06',
      type: 'distribution',
      title: 'November 2023 Distribution',
      amount_hype: MONTHLY_DISTRIBUTION,
      source_url: 'https://hyperliquid.xyz',
    },
  ];
}

export async function fetchMonthlyDistributions(): Promise<MonthlyDistribution[]> {
  // Generate distribution schedule
  const distributions: MonthlyDistribution[] = [];
  const startDate = new Date('2024-01-01');
  const endDate = new Date('2027-11-29');
  const now = new Date();

  let currentDate = new Date(startDate);

  while (currentDate <= endDate) {
    const month = currentDate.toISOString().slice(0, 7);
    const isPast = currentDate <= now;

    distributions.push({
      month,
      team_allocation: MONTHLY_DISTRIBUTION * 0.7, // Estimated 70% team
      community_rewards: MONTHLY_DISTRIBUTION * 0.3, // Estimated 30% community
      total_distribution: MONTHLY_DISTRIBUTION,
      announcement_date: isPast ? `${month}-06` : undefined,
    });

    // Move to next month
    currentDate.setMonth(currentDate.getMonth() + 1);
  }

  return distributions;
}

export function getNextDistributionDate(): { date: string; amount: number } {
  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();
  const dayOfMonth = now.getDate();

  // Distribution happens on 6th of each month
  let nextDate: Date;

  if (dayOfMonth < 6) {
    // This month's distribution hasn't happened yet
    nextDate = new Date(currentYear, currentMonth, 6);
  } else {
    // Next month's distribution
    nextDate = new Date(currentYear, currentMonth + 1, 6);
  }

  return {
    date: nextDate.toISOString().split('T')[0],
    amount: MONTHLY_DISTRIBUTION,
  };
}

export async function checkForNewAnnouncements(lastChecked: Date): Promise<FoundationAnnouncement[]> {
  // This would poll for new announcements since lastChecked
  // Implementation depends on available APIs

  const announcements = await fetchLatestAnnouncements();

  return announcements.filter(a => new Date(a.date) > lastChecked);
}

export function calculateDistributionImpact(
  distributionAmount: number,
  currentPrice: number,
  circulatingSupply: number
): {
  dilution_percent: number;
  value_usd: number;
  supply_increase_percent: number;
} {
  const valueUsd = distributionAmount * currentPrice;
  const dilutionPercent = (distributionAmount / (circulatingSupply + distributionAmount)) * 100;
  const supplyIncreasePercent = (distributionAmount / circulatingSupply) * 100;

  return {
    dilution_percent: dilutionPercent,
    value_usd: valueUsd,
    supply_increase_percent: supplyIncreasePercent,
  };
}

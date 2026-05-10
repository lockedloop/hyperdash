// Tokenomist API - Vesting schedule data
// https://tokenomist.ai/

export interface VestingData {
  monthly_distribution: number;
  next_unlock_date: string;
  next_unlock_amount: number;
  remaining_locked: number;
  vesting_end_date: string;
  schedule: Array<{
    date: string;
    amount: number;
    cumulative_unlocked: number;
  }>;
}

// HYPE token vesting parameters
// Based on public tokenomics:
// - Total supply: 1,000,000,000 HYPE
// - Initial circulating: ~310,000,000 HYPE (genesis airdrop)
// - Team/Foundation vesting: ~388,000,000 HYPE over ~37 months
// - Monthly unlock: ~10,333,333 HYPE

const TOTAL_SUPPLY = 1_000_000_000;
const INITIAL_CIRCULATING = 310_000_000;
const VESTING_POOL = 388_333_334;
const MONTHLY_UNLOCK = 10_333_333;
const VESTING_START = new Date('2024-01-01');
const VESTING_END = new Date('2027-11-29');

export async function fetchVestingData(): Promise<VestingData> {
  // Try Tokenomist API first
  try {
    const response = await fetch('https://api.tokenomist.ai/v1/tokens/hype/vesting', {
      headers: { 'Accept': 'application/json' },
    });

    if (response.ok) {
      const data = await response.json();
      return parseTokenomistResponse(data);
    }
  } catch (error) {
    console.warn('Tokenomist API unavailable, using calculated schedule');
  }

  // Fallback: Calculate from known tokenomics
  return calculateVestingSchedule();
}

function parseTokenomistResponse(data: any): VestingData {
  const unlocks = data.unlocks || [];
  const now = new Date();

  // Find next unlock
  const futureUnlocks = unlocks.filter((u: any) => new Date(u.date) > now);
  const nextUnlock = futureUnlocks[0];

  // Calculate remaining locked
  const pastUnlocks = unlocks.filter((u: any) => new Date(u.date) <= now);
  const totalUnlocked = pastUnlocks.reduce((sum: number, u: any) => sum + u.amount, INITIAL_CIRCULATING);
  const remainingLocked = TOTAL_SUPPLY - totalUnlocked;

  return {
    monthly_distribution: MONTHLY_UNLOCK,
    next_unlock_date: nextUnlock?.date || VESTING_END.toISOString(),
    next_unlock_amount: nextUnlock?.amount || 0,
    remaining_locked: remainingLocked,
    vesting_end_date: VESTING_END.toISOString(),
    schedule: unlocks.map((u: any, i: number) => ({
      date: u.date,
      amount: u.amount,
      cumulative_unlocked: INITIAL_CIRCULATING + unlocks.slice(0, i + 1).reduce((s: number, x: any) => s + x.amount, 0),
    })),
  };
}

function calculateVestingSchedule(): VestingData {
  const now = new Date();
  const schedule: Array<{ date: string; amount: number; cumulative_unlocked: number }> = [];

  let currentDate = new Date(VESTING_START);
  let cumulativeUnlocked = INITIAL_CIRCULATING;

  // Generate monthly unlocks
  while (currentDate <= VESTING_END) {
    cumulativeUnlocked += MONTHLY_UNLOCK;
    schedule.push({
      date: currentDate.toISOString().split('T')[0],
      amount: MONTHLY_UNLOCK,
      cumulative_unlocked: Math.min(cumulativeUnlocked, TOTAL_SUPPLY),
    });

    // Move to next month
    currentDate.setMonth(currentDate.getMonth() + 1);
  }

  // Find next unlock
  const futureUnlocks = schedule.filter(u => new Date(u.date) > now);
  const nextUnlock = futureUnlocks[0];

  // Calculate remaining locked
  const pastUnlocks = schedule.filter(u => new Date(u.date) <= now);
  const unlockedSoFar = pastUnlocks.length > 0
    ? pastUnlocks[pastUnlocks.length - 1].cumulative_unlocked
    : INITIAL_CIRCULATING;
  const remainingLocked = TOTAL_SUPPLY - unlockedSoFar;

  return {
    monthly_distribution: MONTHLY_UNLOCK,
    next_unlock_date: nextUnlock?.date || VESTING_END.toISOString().split('T')[0],
    next_unlock_amount: nextUnlock?.amount || 0,
    remaining_locked: remainingLocked,
    vesting_end_date: VESTING_END.toISOString().split('T')[0],
    schedule,
  };
}

export function calculateCirculatingSupply(): number {
  const now = new Date();
  const monthsSinceStart = Math.max(0,
    (now.getFullYear() - VESTING_START.getFullYear()) * 12 +
    (now.getMonth() - VESTING_START.getMonth())
  );

  const unlockedFromVesting = Math.min(monthsSinceStart * MONTHLY_UNLOCK, VESTING_POOL);
  return Math.min(INITIAL_CIRCULATING + unlockedFromVesting, TOTAL_SUPPLY);
}

export function getVestingProgress(): { percent: number; unlocked: number; locked: number } {
  const circulating = calculateCirculatingSupply();
  const locked = TOTAL_SUPPLY - circulating;

  return {
    percent: (circulating / TOTAL_SUPPLY) * 100,
    unlocked: circulating,
    locked: locked,
  };
}

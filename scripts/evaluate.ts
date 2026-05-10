#!/usr/bin/env tsx
// Alert rule evaluation engine
// Checks conditions and triggers notifications

import * as fs from 'fs/promises';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'docs', 'data');

interface Alert {
  id: string;
  type: string;
  severity: 'info' | 'warning' | 'error';
  title: string;
  message: string;
  triggered_at: string;
  acknowledged: boolean;
  acknowledged_at: string | null;
  data: Record<string, any>;
}

interface AlertRule {
  id: string;
  name: string;
  condition: (data: any, history: any) => boolean;
  severity: 'info' | 'warning' | 'error';
  getMessage: (data: any) => { title: string; message: string };
  getData: (data: any) => Record<string, any>;
  cooldown: number; // minutes before re-triggering
}

// Define alert rules
const alertRules: AlertRule[] = [
  // BCR Tier Changes
  {
    id: 'bcr_tier_change',
    name: 'BCR Tier Changed',
    condition: (data, history) => {
      const currentTier = data.bcr.tier;
      const previousTier = history?.bcr_history?.[0]?.tier;
      return previousTier && currentTier !== previousTier;
    },
    severity: 'warning',
    getMessage: (data) => ({
      title: 'BCR Tier Changed',
      message: `BCR moved to ${data.bcr.tier} tier (${data.bcr.current.toFixed(2)})`,
    }),
    getData: (data) => ({
      current_bcr: data.bcr.current,
      tier: data.bcr.tier,
      previous_tier: 'UNKNOWN', // Would need history
    }),
    cooldown: 60 * 24, // Once per day
  },

  // BCR Critical (below 0.5)
  {
    id: 'bcr_critical',
    name: 'BCR Critical',
    condition: (data) => data.bcr.current < 0.5 && data.bcr.current > 0,
    severity: 'error',
    getMessage: (data) => ({
      title: 'BCR Critical Alert',
      message: `BCR dropped below 0.5 (${data.bcr.current.toFixed(2)}). Buybacks not covering new supply.`,
    }),
    getData: (data) => ({
      bcr: data.bcr.current,
      monthly_buyback: data.buyback.current_month.amount_usd,
      monthly_distribution: data.vesting.monthly_distribution,
    }),
    cooldown: 60 * 4, // Every 4 hours
  },

  // Volume Spike (>30% increase)
  {
    id: 'volume_spike',
    name: 'Volume Spike',
    condition: (data, history) => {
      if (!history?.daily?.length) return false;
      const avgVolume = history.daily.slice(0, 7).reduce((sum: number, d: any) => sum + d.volume, 0) / 7;
      return data.exchange.volume_24h > avgVolume * 1.3;
    },
    severity: 'info',
    getMessage: (data) => ({
      title: 'Volume Spike Detected',
      message: `24h volume: $${(data.exchange.volume_24h / 1e9).toFixed(2)}B`,
    }),
    getData: (data) => ({
      volume_24h: data.exchange.volume_24h,
    }),
    cooldown: 60 * 6, // Every 6 hours
  },

  // High Funding Rate (>0.5%)
  {
    id: 'funding_rate_high',
    name: 'High Funding Rate',
    condition: (data) => data.exchange.funding_rate > 0.005,
    severity: 'warning',
    getMessage: (data) => ({
      title: 'High Funding Rate',
      message: `Funding rate: ${(data.exchange.funding_rate * 100).toFixed(3)}% (${data.exchange.funding_rate_annualized.toFixed(1)}% ann.)`,
    }),
    getData: (data) => ({
      funding_rate: data.exchange.funding_rate,
      annualized: data.exchange.funding_rate_annualized,
    }),
    cooldown: 60 * 8, // Every 8 hours
  },

  // Negative Funding Rate
  {
    id: 'funding_rate_negative',
    name: 'Negative Funding Rate',
    condition: (data) => data.exchange.funding_rate < -0.001,
    severity: 'info',
    getMessage: (data) => ({
      title: 'Negative Funding Rate',
      message: `Funding rate turned negative: ${(data.exchange.funding_rate * 100).toFixed(3)}%`,
    }),
    getData: (data) => ({
      funding_rate: data.exchange.funding_rate,
    }),
    cooldown: 60 * 8,
  },

  // Open Interest Record
  {
    id: 'oi_record',
    name: 'Open Interest Record',
    condition: (data, history) => {
      if (!history?.daily?.length) return false;
      const maxOI = Math.max(...history.daily.map((d: any) => d.open_interest));
      return data.exchange.open_interest > maxOI;
    },
    severity: 'info',
    getMessage: (data) => ({
      title: 'Open Interest Record',
      message: `OI reached new ATH: $${(data.exchange.open_interest / 1e9).toFixed(2)}B`,
    }),
    getData: (data) => ({
      open_interest: data.exchange.open_interest,
    }),
    cooldown: 60 * 24,
  },

  // Price approaching ATH
  {
    id: 'price_ath_proximity',
    name: 'Approaching ATH',
    condition: (data) => {
      const distanceToATH = (data.price.ath - data.price.usd) / data.price.ath;
      return distanceToATH < 0.15 && distanceToATH > 0;
    },
    severity: 'info',
    getMessage: (data) => ({
      title: 'Approaching ATH',
      message: `Price within 15% of ATH ($${data.price.ath.toFixed(2)})`,
    }),
    getData: (data) => ({
      current_price: data.price.usd,
      ath: data.price.ath,
      distance_percent: ((data.price.ath - data.price.usd) / data.price.ath) * 100,
    }),
    cooldown: 60 * 12,
  },

  // Large price drop (>10% in 24h)
  {
    id: 'price_drop',
    name: 'Large Price Drop',
    condition: (data) => data.price.change_24h < -10,
    severity: 'warning',
    getMessage: (data) => ({
      title: 'Significant Price Drop',
      message: `Price down ${data.price.change_24h.toFixed(1)}% in 24h`,
    }),
    getData: (data) => ({
      price: data.price.usd,
      change_24h: data.price.change_24h,
    }),
    cooldown: 60 * 4,
  },

  // Upcoming vesting unlock
  {
    id: 'vesting_upcoming',
    name: 'Vesting Unlock Soon',
    condition: (data) => {
      const nextUnlock = new Date(data.vesting.next_unlock_date);
      const daysUntil = (nextUnlock.getTime() - Date.now()) / (1000 * 60 * 60 * 24);
      return daysUntil <= 7 && daysUntil > 0;
    },
    severity: 'info',
    getMessage: (data) => ({
      title: 'Vesting Unlock Approaching',
      message: `${(data.vesting.next_unlock_amount / 1e6).toFixed(1)}M HYPE unlocking on ${data.vesting.next_unlock_date.split('T')[0]}`,
    }),
    getData: (data) => ({
      unlock_date: data.vesting.next_unlock_date,
      unlock_amount: data.vesting.next_unlock_amount,
    }),
    cooldown: 60 * 24,
  },
];

async function main() {
  console.log('Evaluating alert conditions...');

  // Load current data
  const latestData = JSON.parse(
    await fs.readFile(path.join(DATA_DIR, 'latest.json'), 'utf-8')
  );

  // Load history
  let history;
  try {
    history = JSON.parse(
      await fs.readFile(path.join(DATA_DIR, 'history.json'), 'utf-8')
    );
  } catch {
    history = { daily: [], monthly: [], bcr_history: [] };
  }

  // Load existing alerts
  let alertsLog;
  try {
    alertsLog = JSON.parse(
      await fs.readFile(path.join(DATA_DIR, 'alerts-log.json'), 'utf-8')
    );
  } catch {
    alertsLog = { alerts: [], notification_settings: {}, last_updated: '' };
  }

  const now = new Date();
  const newAlerts: Alert[] = [];

  // Evaluate each rule
  for (const rule of alertRules) {
    try {
      // Check cooldown
      const lastAlert = alertsLog.alerts.find((a: Alert) => a.type === rule.id);
      if (lastAlert) {
        const lastTriggered = new Date(lastAlert.triggered_at);
        const minutesSince = (now.getTime() - lastTriggered.getTime()) / (1000 * 60);
        if (minutesSince < rule.cooldown) {
          continue; // Skip, still in cooldown
        }
      }

      // Evaluate condition
      if (rule.condition(latestData, history)) {
        const { title, message } = rule.getMessage(latestData);
        const alertData = rule.getData(latestData);

        const alert: Alert = {
          id: `${rule.id}-${now.getTime()}`,
          type: rule.id,
          severity: rule.severity,
          title,
          message,
          triggered_at: now.toISOString(),
          acknowledged: false,
          acknowledged_at: null,
          data: alertData,
        };

        newAlerts.push(alert);
        console.log(`  ALERT: ${title} - ${message}`);
      }
    } catch (error) {
      console.error(`  Error evaluating ${rule.name}:`, error);
    }
  }

  // Add new alerts to log
  if (newAlerts.length > 0) {
    alertsLog.alerts.unshift(...newAlerts);

    // Keep last 100 alerts
    alertsLog.alerts = alertsLog.alerts.slice(0, 100);

    // Update active alerts in latest.json
    latestData.alerts = {
      active: alertsLog.alerts.filter((a: Alert) => !a.acknowledged).slice(0, 10),
      last_triggered: now.toISOString(),
    };

    await fs.writeFile(
      path.join(DATA_DIR, 'latest.json'),
      JSON.stringify(latestData, null, 2)
    );
  }

  // Save alerts log
  alertsLog.last_updated = now.toISOString();
  await fs.writeFile(
    path.join(DATA_DIR, 'alerts-log.json'),
    JSON.stringify(alertsLog, null, 2)
  );

  console.log(`Evaluation complete. ${newAlerts.length} new alerts triggered.`);

  // Return new alerts for notification
  return newAlerts;
}

main().catch(console.error);

export { main as evaluateAlerts };

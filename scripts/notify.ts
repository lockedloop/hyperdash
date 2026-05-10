#!/usr/bin/env tsx
// Notification system - Discord, Telegram, Email webhooks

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
  data: Record<string, any>;
}

interface NotificationConfig {
  discord?: {
    enabled: boolean;
    webhook_url: string;
  };
  telegram?: {
    enabled: boolean;
    bot_token: string;
    chat_id: string;
  };
  email?: {
    enabled: boolean;
    api_key: string;
    from: string;
    to: string[];
  };
}

// Color mapping for Discord embeds
const severityColors: Record<string, number> = {
  info: 0x3b82f6, // Blue
  warning: 0xeab308, // Yellow
  error: 0xef4444, // Red
};

// Emoji mapping for Telegram
const severityEmoji: Record<string, string> = {
  info: 'ℹ️',
  warning: '⚠️',
  error: '🚨',
};

async function sendDiscordNotification(alert: Alert, webhookUrl: string): Promise<boolean> {
  const embed = {
    title: `${severityEmoji[alert.severity]} ${alert.title}`,
    description: alert.message,
    color: severityColors[alert.severity],
    fields: Object.entries(alert.data).map(([key, value]) => ({
      name: key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
      value: typeof value === 'number' ? formatNumber(value) : String(value),
      inline: true,
    })),
    timestamp: alert.triggered_at,
    footer: {
      text: 'HyperWatch',
    },
  };

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        embeds: [embed],
      }),
    });

    if (!response.ok) {
      console.error('Discord webhook error:', response.status, await response.text());
      return false;
    }

    return true;
  } catch (error) {
    console.error('Discord notification error:', error);
    return false;
  }
}

async function sendTelegramNotification(
  alert: Alert,
  botToken: string,
  chatId: string
): Promise<boolean> {
  const emoji = severityEmoji[alert.severity];
  const dataLines = Object.entries(alert.data)
    .map(([key, value]) => {
      const label = key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
      const val = typeof value === 'number' ? formatNumber(value) : String(value);
      return `• ${label}: ${val}`;
    })
    .join('\n');

  const text = `${emoji} *${alert.title}*\n\n${alert.message}\n\n${dataLines}`;

  try {
    const response = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'Markdown',
      }),
    });

    if (!response.ok) {
      console.error('Telegram API error:', response.status, await response.text());
      return false;
    }

    return true;
  } catch (error) {
    console.error('Telegram notification error:', error);
    return false;
  }
}

async function sendEmailNotification(
  alert: Alert,
  apiKey: string,
  from: string,
  to: string[]
): Promise<boolean> {
  // Using Resend API (https://resend.com)
  const dataTable = Object.entries(alert.data)
    .map(([key, value]) => {
      const label = key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
      const val = typeof value === 'number' ? formatNumber(value) : String(value);
      return `<tr><td style="padding: 8px; border-bottom: 1px solid #eee;">${label}</td><td style="padding: 8px; border-bottom: 1px solid #eee;">${val}</td></tr>`;
    })
    .join('');

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto;">
      <div style="background-color: ${alert.severity === 'error' ? '#fee2e2' : alert.severity === 'warning' ? '#fef3c7' : '#dbeafe'}; padding: 20px; border-radius: 8px 8px 0 0;">
        <h1 style="margin: 0; color: ${alert.severity === 'error' ? '#991b1b' : alert.severity === 'warning' ? '#92400e' : '#1e40af'};">
          ${severityEmoji[alert.severity]} ${alert.title}
        </h1>
      </div>
      <div style="padding: 20px; background-color: #fff; border: 1px solid #e5e7eb; border-top: none;">
        <p style="font-size: 16px; color: #374151;">${alert.message}</p>
        <table style="width: 100%; border-collapse: collapse; margin-top: 20px;">
          ${dataTable}
        </table>
        <p style="margin-top: 20px; font-size: 12px; color: #6b7280;">
          Triggered at: ${new Date(alert.triggered_at).toLocaleString()}
        </p>
      </div>
      <div style="background-color: #f3f4f6; padding: 15px; border-radius: 0 0 8px 8px; text-align: center;">
        <a href="https://username.github.io/hyperwatch" style="color: #3b82f6; text-decoration: none;">View Dashboard</a>
      </div>
    </div>
  `;

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from,
        to,
        subject: `[HyperWatch] ${alert.title}`,
        html,
      }),
    });

    if (!response.ok) {
      console.error('Resend API error:', response.status, await response.text());
      return false;
    }

    return true;
  } catch (error) {
    console.error('Email notification error:', error);
    return false;
  }
}

function formatNumber(value: number): string {
  if (Math.abs(value) >= 1e9) return `$${(value / 1e9).toFixed(2)}B`;
  if (Math.abs(value) >= 1e6) return `$${(value / 1e6).toFixed(2)}M`;
  if (Math.abs(value) >= 1e3) return `$${(value / 1e3).toFixed(2)}K`;
  if (Math.abs(value) < 1) return value.toFixed(4);
  return value.toFixed(2);
}

async function getConfig(): Promise<NotificationConfig> {
  return {
    discord: {
      enabled: !!process.env.DISCORD_WEBHOOK_URL,
      webhook_url: process.env.DISCORD_WEBHOOK_URL || '',
    },
    telegram: {
      enabled: !!process.env.TELEGRAM_BOT_TOKEN && !!process.env.TELEGRAM_CHAT_ID,
      bot_token: process.env.TELEGRAM_BOT_TOKEN || '',
      chat_id: process.env.TELEGRAM_CHAT_ID || '',
    },
    email: {
      enabled: !!process.env.RESEND_API_KEY,
      api_key: process.env.RESEND_API_KEY || '',
      from: process.env.EMAIL_FROM || 'alerts@hyperwatch.dev',
      to: (process.env.EMAIL_TO || '').split(',').filter(Boolean),
    },
  };
}

async function main() {
  console.log('Sending notifications for new alerts...');

  // Load alerts
  let alertsLog;
  try {
    alertsLog = JSON.parse(
      await fs.readFile(path.join(DATA_DIR, 'alerts-log.json'), 'utf-8')
    );
  } catch {
    console.log('No alerts to process');
    return;
  }

  // Get unacknowledged alerts from last hour
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const recentAlerts = alertsLog.alerts.filter((a: Alert) => {
    const triggeredAt = new Date(a.triggered_at);
    return triggeredAt > oneHourAgo && !a.acknowledged;
  });

  if (recentAlerts.length === 0) {
    console.log('No recent unacknowledged alerts');
    return;
  }

  const config = await getConfig();
  let notificationsSent = 0;

  for (const alert of recentAlerts) {
    console.log(`Processing alert: ${alert.title}`);

    // Discord
    if (config.discord?.enabled) {
      const sent = await sendDiscordNotification(alert, config.discord.webhook_url);
      if (sent) notificationsSent++;
    }

    // Telegram
    if (config.telegram?.enabled) {
      const sent = await sendTelegramNotification(
        alert,
        config.telegram.bot_token,
        config.telegram.chat_id
      );
      if (sent) notificationsSent++;
    }

    // Email
    if (config.email?.enabled && config.email.to.length > 0) {
      const sent = await sendEmailNotification(
        alert,
        config.email.api_key,
        config.email.from,
        config.email.to
      );
      if (sent) notificationsSent++;
    }

    // Rate limit between alerts
    await new Promise(resolve => setTimeout(resolve, 1000));
  }

  console.log(`Sent ${notificationsSent} notifications for ${recentAlerts.length} alerts`);
}

main().catch(console.error);

export { sendDiscordNotification, sendTelegramNotification, sendEmailNotification };

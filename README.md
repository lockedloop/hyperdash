# HyperWatch - Hyperliquid HYPE Dashboard

A comprehensive live dashboard for tracking Hyperliquid's HYPE token with BCR (Buyback Coverage Ratio) tracking, price projections, and automated alerts.

<!-- markdownlint-disable MD013 -->
## Features

- **Live Price & Market Data** - Real-time price, market cap, volume, and supply metrics
- **BCR (Buyback Coverage Ratio)** - Track buyback vs. distribution ratio with tier indicators
- **Exchange Metrics** - Volume, open interest, funding rates, TVL, staking stats
- **Revenue Tracking** - Daily, weekly, monthly fees and protocol revenue
- **Vesting Schedule** - Track unlock dates, remaining locked supply, progress visualization
- **Buyback History** - Monthly buyback amounts in USD and HYPE
- **Price Projections** - Bear/base/bull scenarios with sensitivity analysis
- **Automated Alerts** - Configurable notifications for BCR changes, volume spikes, funding rate warnings
- **Comparables Analysis** - Compare HYPE with DYDX, GMX, VRTX on P/S ratio and volume
<!-- markdownlint-enable MD013 -->

## BCR (Buyback Coverage Ratio)

The BCR measures how well buybacks cover new token supply from vesting:

```
BCR = Monthly Buyback (USD) / (Monthly Distribution (HYPE) × Current Price)
```

<!-- markdownlint-disable MD013 -->
| Tier | BCR Range | Meaning |
|------|-----------|---------|
| STRONG | ≥ 1.5 | Buybacks significantly exceed new supply value |
| HEALTHY | 1.0 - 1.5 | Buybacks cover new supply |
| WATCH | 0.5 - 1.0 | Buybacks partially cover new supply |
| ALERT | < 0.5 | Buybacks not covering new supply |
<!-- markdownlint-enable MD013 -->

## Quick Start

### Prerequisites

- Node.js 18+
- npm

### Installation

```bash
# Clone the repository
git clone https://github.com/yourusername/hyperwatch.git
cd hyperwatch

# Install dependencies
npm install

# Run data fetch locally
npm run fetch

# Start local dev server
npm run dev
```

Open http://localhost:3000 to view the dashboard.

## Project Structure

```
hyperwatch/
├── docs/                    # GitHub Pages source
│   ├── index.html          # Main dashboard
│   ├── app.js              # Frontend logic
│   ├── styles.css          # Styling with BCR tier colors
│   ├── sw.js               # Service worker for offline support
│   └── data/               # JSON data files
│       ├── latest.json     # Current snapshot
│       ├── history.json    # Historical data
│       ├── intraday.json   # 15-min data points
│       ├── projections.json # Price projections
│       └── alerts-log.json # Alert history
├── scripts/                 # Data fetching scripts (TypeScript)
│   ├── fetch.ts            # Main orchestrator
│   ├── evaluate.ts         # Alert rule engine
│   ├── notify.ts           # Webhook notifications
│   ├── project.ts          # Price projection model
│   └── sources/            # Individual data source modules
│       ├── coingecko.ts
│       ├── hyperliquid-api.ts
│       ├── hyperliquid-stats.ts
│       ├── tokenomist.ts
│       ├── asxn.ts
│       ├── defillama.ts
│       ├── coinalyze.ts
│       ├── token-terminal.ts
│       └── foundation-announcements.ts
├── .github/workflows/       # CI/CD
│   ├── fetch-15min.yml     # Every 15 minutes
│   ├── fetch-hourly.yml    # Every hour
│   ├── fetch-daily.yml     # Daily at 00:00 UTC
│   └── fetch-6th.yml       # 6th of each month
├── package.json
├── tsconfig.json
└── README.md
```

## Data Sources

<!-- markdownlint-disable MD013 -->
| Source | Data | Update Frequency |
|--------|------|------------------|
| CoinGecko | Price, market cap, supply | 15 min |
| Hyperliquid Info API | Volume, OI, funding, staking | 15 min |
| Hyperliquid Stats | Fees, HLP data | Hourly |
| DefiLlama | TVL | Hourly |
| ASXN | Buyback amounts | Hourly |
| Tokenomist | Vesting schedule | Daily |
| Coinalyze | CEX perp data | Hourly |
| Token Terminal | P/S ratios | Daily |
<!-- markdownlint-enable MD013 -->

## GitHub Actions Workflows

<!-- markdownlint-disable MD013 -->
| Workflow | Schedule | Description |
|----------|----------|-------------|
| `fetch-15min.yml` | Every 15 min | Quick fetch: price, volume, OI, funding |
| `fetch-hourly.yml` | Every hour | Full fetch: all sources |
| `fetch-daily.yml` | 00:00 UTC | Full fetch + projections update |
| `fetch-6th.yml` | 6th of month, 08:00 UTC | Foundation distribution tracking |
<!-- markdownlint-enable MD013 -->

## Configuration

### Environment Variables / Secrets

Add these as GitHub repository secrets for full functionality:

```
# Required for notifications
DISCORD_WEBHOOK_URL     # Discord webhook for alerts
TELEGRAM_BOT_TOKEN      # Telegram bot token
TELEGRAM_CHAT_ID        # Telegram chat ID

# Optional for higher rate limits / additional data
COINGECKO_API_KEY       # CoinGecko Pro API key
COINALYZE_API_KEY       # Coinalyze API key
TOKEN_TERMINAL_API_KEY  # Token Terminal API key
RESEND_API_KEY          # Resend email API key
EMAIL_FROM              # From email address
EMAIL_TO                # Comma-separated recipient emails
```

### Alert Thresholds

Customize alert thresholds in `docs/data/alerts-log.json`:

```json
{
  "notification_settings": {
    "thresholds": {
      "bcr_strong": 1.5,
      "bcr_healthy": 1.0,
      "bcr_watch": 0.5,
      "volume_spike_percent": 30,
      "funding_rate_warning": 0.005,
      "funding_rate_critical": 0.01,
      "oi_change_percent": 20,
      "price_ath_proximity": 0.15
    }
  }
}
```

## Deployment

### GitHub Pages

1. Create a new GitHub repository (public for free Pages)
2. Push the code:

```bash
git init -b main
git add .
git commit -m "Initial commit: Hyperliquid HYPE Dashboard"
gh repo create hyperwatch --public --source=. --push
```

3. Enable GitHub Pages:

```bash
gh api repos/{owner}/hyperwatch/pages -X POST \
  -f source.branch=main -f source.path=/docs
```

4. Add secrets for notifications:

```bash
gh secret set DISCORD_WEBHOOK_URL
```

5. Your dashboard will be live at: `https://{username}.github.io/hyperwatch`

## Local Development

```bash
# Install dependencies
npm install

# Run data fetch
npm run fetch

# Run in quick mode (price/volume only)
npm run fetch:quick

# Evaluate alerts
npm run evaluate

# Generate projections
npm run project

# Type check
npm run typecheck

# Start local server
npm run dev
```

## API Reference

### Latest Data Schema

```typescript
interface LatestData {
  timestamp: string;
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
  exchange: {
    volume_24h: number;
    open_interest: number;
    funding_rate: number;
    funding_rate_annualized: number;
    total_value_locked: number;
    hype_staked: number;
    hype_staked_percent: number;
  };
  revenue: {
    fees_24h: number;
    fees_7d: number;
    fees_30d: number;
    fees_annualized: number;
    protocol_revenue_30d: number;
    ps_ratio: number;
  };
  buyback: {
    current_month: { amount_usd: number; amount_hype: number; };
    last_month: { amount_usd: number; amount_hype: number; };
    cumulative: { amount_usd: number; amount_hype: number; };
  };
  vesting: {
    monthly_distribution: number;
    next_unlock_date: string;
    next_unlock_amount: number;
    remaining_locked: number;
    vesting_end_date: string;
  };
  bcr: {
    current: number;
    previous_month: number;
    tier: string;
    trend: string;
    three_month_avg: number;
  };
}
```

## Contributing

Contributions are welcome! Please open an issue or submit a pull request.

## License

MIT License - see [LICENSE](LICENSE) for details.

## Disclaimer

This dashboard is for informational purposes only. It is not financial advice. Always do your own research before making investment decisions.

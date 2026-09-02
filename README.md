# Point Taken

An evidence-led sports-intelligence board by Joel Philip.

Live: https://point-taken-joel.vercel.app

## What it does

- Pulls the current NBA and MLB schedules/scores from ESPN's public scoreboard.
- Optionally surfaces current moneylines, spreads, and totals from The Odds API when `ODDS_API_KEY` is set.
- Gives each selected game a transparent market read rather than fabricated "locks."
- Supports an evidence-limited analyst chat when `GEMINI_API_KEY` is configured.

## Environment variables

```bash
ODDS_API_KEY=your_free_tier_odds_provider_key
GEMINI_API_KEY=your_google_ai_studio_key
GEMINI_MODEL=gemini-2.5-flash
```

Keys are server-side only. This product is research and information, not a guarantee of outcomes or betting advice.

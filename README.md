# Point Taken

Evidence-led sports research for people who prefer a clean read to a loud prediction.

**Live app:** https://point-taken-app.vercel.app

Created by Joel Philip.

## What it does

- Builds a date-aware multi-sport board from ESPN's public scoreboard: NBA, WNBA, MLB, NFL, college football, NHL, MLS, and Premier League when they are in season.
- Filters by live state, sport, league, and searched matchup; saved games and private notes stay in the browser.
- Opens a live matchup workspace with game status, score, venue, broadcast context, leaders, team stats, and recent scoring where ESPN provides them.
- Shows best-available moneylines by side plus a book-by-book spread/total comparison when the optional odds source is connected.
- Calculates a transparent sport-adjusted baseline from record strength, home context, rest days, schedule density, and recent road load; it shows probability, market comparison, input score, evidence grade, and volatility tier for every matchup.
- Surfaces a research queue of the best-covered upcoming matchups, ordered by evidence coverage rather than a promised result.
- Displays whether market context is connected, unavailable, or not configured instead of filling gaps with made-up prices.
- Includes an optional Gemini-powered analyst for question-led research on the selected game.
- Uses responsive layouts designed for desktop, tablet, and phone—not just a scaled desktop dashboard.

## What it does not do

Point Taken is not a sportsbook, a betting advisor, or a prediction guarantee. It does not place wagers, call anything a lock, or recommend stakes. Markets move and availability changes; verify current information before making any decision.

The current model deliberately excludes injuries, confirmed lineups, travel distance, matchup history, weather, starting pitchers, player props, and market movement unless a reliable live source is connected. It labels those limits beside every model read rather than implying a complete forecast. It does not create parlays or label anything "easy"—those would be invented advice without verified availability and market feeds.

## Stack

- Next.js App Router, TypeScript, React, and Tailwind CSS
- Vercel for hosting
- ESPN public scoreboard for schedules and scores
- The Odds API for optional moneyline, spread, total, and book-comparison snapshots
- Google AI Studio / Gemini Flash for the optional analyst

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Environment variables

The live schedule works without keys. Add these only to enable the optional capabilities:

```bash
ODDS_API_KEY=your_free_tier_odds_provider_key
GEMINI_API_KEY=your_google_ai_studio_key
GEMINI_MODEL=gemini-2.5-flash
```

Keep keys server-side in `.env.local` locally and Vercel environment variables in production. Never expose them in browser code.

## Repository map

```text
app/page.tsx                 Application entry point
app/api/slate/route.ts       Date-aware live schedule and optional odds aggregation
app/api/game/route.ts        ESPN matchup detail: leaders, stats, and scoring
app/api/analyst/route.ts     Guardrailed Gemini research endpoint
components/PointTakenDashboard.tsx  Responsive research-board interface
lib/sports.ts                Shared game and odds types
```

## Roadmap

- Add verified injury/status, lineup, weather, and starting-pitcher feeds before those factors affect the model.
- Add player-prop market support only where a provider returns the market, pricing, and timestamp for a specific event.
- Add comparison views for saved games, line movement, calibration checks, and backtests when licensed historical data is connected.
- Add more in-season leagues from the same source configuration without changing the shared board or model contracts.
- Improve analyst citations and make data gaps easier to inspect.
- Add optional accounts and shareable research boards only with clear privacy controls.

## Development checks

```bash
npm run lint
npm run build
```

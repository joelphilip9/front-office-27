import { NextResponse } from "next/server";
import type { MarketOdds, SlateGame, SlateResponse } from "@/lib/sports";

export const runtime = "nodejs";
export const maxDuration = 20;

const ESPN_LEAGUES = [
  { key: "NBA", sport: "basketball", league: "nba" },
  { key: "MLB", sport: "baseball", league: "mlb" },
] as const;

type EspnCompetitor = { homeAway?: "home" | "away"; team?: { displayName?: string; abbreviation?: string }; score?: string; records?: Array<{ summary?: string }> };
type EspnEvent = { id?: string; date?: string; status?: { type?: { shortDetail?: string } }; competitions?: Array<{ competitors?: EspnCompetitor[]; venue?: { fullName?: string } }> };
type OddsEvent = { home_team?: string; away_team?: string; bookmakers?: Array<{ title?: string; last_update?: string; markets?: Array<{ key?: string; outcomes?: Array<{ name?: string; price?: number; point?: number }> }> }> };

function dateKey() {
  const formatter = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });
  const parts = Object.fromEntries(formatter.formatToParts(new Date()).filter((part) => part.type !== "literal").map((part) => [part.type, part.value]));
  return `${parts.year}${parts.month}${parts.day}`;
}

function mapOdds(event: OddsEvent, homeName: string, awayName: string): MarketOdds | undefined {
  const book = event.bookmakers?.[0];
  if (!book) return undefined;
  const moneyline = book.markets?.find((market) => market.key === "h2h")?.outcomes || [];
  const spread = book.markets?.find((market) => market.key === "spreads")?.outcomes || [];
  const total = book.markets?.find((market) => market.key === "totals")?.outcomes || [];
  const homeLine = moneyline.find((outcome) => outcome.name === homeName)?.price;
  const awayLine = moneyline.find((outcome) => outcome.name === awayName)?.price;
  const homeSpread = spread.find((outcome) => outcome.name === homeName)?.point;
  const totalPoint = total.find((outcome) => outcome.name === "Over")?.point;
  return { homeMoneyline: homeLine, awayMoneyline: awayLine, spread: homeSpread === undefined ? undefined : `${homeSpread > 0 ? "+" : ""}${homeSpread}`, total: totalPoint === undefined ? undefined : `O/U ${totalPoint}`, bookmaker: book.title, updatedAt: book.last_update };
}

export async function GET() {
  const date = dateKey();
  try {
    const scoreboards = await Promise.all(ESPN_LEAGUES.map(async (source) => {
      const response = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${source.sport}/${source.league}/scoreboard?dates=${date}`, { next: { revalidate: 300 }, signal: AbortSignal.timeout(8_000) });
      if (!response.ok) return [] as SlateGame[];
      const payload = await response.json() as { events?: EspnEvent[] };
      return (payload.events || []).flatMap((event): SlateGame[] => {
        const competitors = event.competitions?.[0]?.competitors || [];
        const home = competitors.find((team) => team.homeAway === "home");
        const away = competitors.find((team) => team.homeAway === "away");
        if (!event.id || !event.date || !home?.team?.displayName || !away?.team?.displayName) return [];
        return [{ id: `${source.key}-${event.id}`, league: source.key, startTime: event.date, status: event.status?.type?.shortDetail || "Scheduled", venue: event.competitions?.[0]?.venue?.fullName, home: { name: home.team.displayName, abbreviation: home.team.abbreviation || "HOME", record: home.records?.[0]?.summary, score: home.score }, away: { name: away.team.displayName, abbreviation: away.team.abbreviation || "AWAY", record: away.records?.[0]?.summary, score: away.score } }];
      });
    }));
    const games = scoreboards.flat();
    let oddsStatus: SlateResponse["oddsStatus"] = "not-configured";
    if (process.env.ODDS_API_KEY) {
      try {
        const [nba, mlb] = await Promise.all(["basketball_nba", "baseball_mlb"].map(async (sport) => {
          const response = await fetch(`https://api.the-odds-api.com/v4/sports/${sport}/odds/?apiKey=${encodeURIComponent(process.env.ODDS_API_KEY!)}&regions=us&markets=h2h,spreads,totals&oddsFormat=american`, { next: { revalidate: 120 }, signal: AbortSignal.timeout(8_000) });
          if (!response.ok) throw new Error("Odds provider unavailable");
          return response.json() as Promise<OddsEvent[]>;
        }));
        const oddsEvents = [...nba, ...mlb];
        for (const game of games) {
          const matching = oddsEvents.find((event) => event.home_team === game.home.name && event.away_team === game.away.name);
          if (matching) game.odds = mapOdds(matching, game.home.name, game.away.name);
        }
        oddsStatus = "connected";
      } catch {
        oddsStatus = "unavailable";
      }
    }
    return NextResponse.json({ generatedAt: new Date().toISOString(), games, oddsStatus, sourceNote: "Schedules and scores: ESPN public scoreboard. Odds: configured provider when available." } satisfies SlateResponse, { headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=300" } });
  } catch {
    return NextResponse.json({ error: "The live slate is temporarily unavailable." }, { status: 502 });
  }
}

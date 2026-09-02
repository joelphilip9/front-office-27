import { NextRequest, NextResponse } from "next/server";
import type { BookLine, League, MarketOdds, SlateGame, SlateResponse } from "@/lib/sports";

export const runtime = "nodejs";
export const maxDuration = 20;

const LEAGUES = [
  { key: "NBA", sport: "basketball", league: "nba", oddsKey: "basketball_nba" },
  { key: "MLB", sport: "baseball", league: "mlb", oddsKey: "baseball_mlb" },
] as const;

type EspnCompetitor = { homeAway?: "home" | "away"; team?: { displayName?: string; abbreviation?: string; logos?: Array<{ href?: string }> }; score?: string; records?: Array<{ summary?: string }> };
type EspnEvent = { id?: string; date?: string; status?: { type?: { state?: "pre" | "in" | "post"; shortDetail?: string; detail?: string; completed?: boolean }; displayClock?: string; period?: number }; competitions?: Array<{ competitors?: EspnCompetitor[]; venue?: { fullName?: string }; broadcasts?: Array<{ names?: string[] }> }> };
type OddsOutcome = { name?: string; price?: number; point?: number };
type OddsEvent = { home_team?: string; away_team?: string; bookmakers?: Array<{ title?: string; last_update?: string; markets?: Array<{ key?: string; outcomes?: OddsOutcome[] }> }> };

function easternDate(offset = 0) {
  const value = new Date(Date.now() + offset * 86_400_000);
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(value).filter((part) => part.type !== "literal").map((part) => [part.type, part.value]));
  return `${parts.year}${parts.month}${parts.day}`;
}

function validDate(value: string | null) {
  if (!value || !/^\d{8}$/.test(value)) return easternDate();
  const today = easternDate();
  const target = Date.UTC(Number(value.slice(0, 4)), Number(value.slice(4, 6)) - 1, Number(value.slice(6, 8)));
  const current = Date.UTC(Number(today.slice(0, 4)), Number(today.slice(4, 6)) - 1, Number(today.slice(6, 8)));
  return Math.abs(target - current) <= 14 * 86_400_000 ? value : easternDate();
}

function marketBooks(event: OddsEvent, homeName: string, awayName: string) {
  return (event.bookmakers || []).flatMap((book): BookLine[] => {
    const markets = book.markets || [];
    const moneyline = markets.find((market) => market.key === "h2h")?.outcomes || [];
    const spread = markets.find((market) => market.key === "spreads")?.outcomes || [];
    const total = markets.find((market) => market.key === "totals")?.outcomes || [];
    const homeMoneyline = moneyline.find((outcome) => outcome.name === homeName)?.price;
    const awayMoneyline = moneyline.find((outcome) => outcome.name === awayName)?.price;
    const homeSpread = spread.find((outcome) => outcome.name === homeName)?.point;
    const totalPoint = total.find((outcome) => outcome.name === "Over")?.point;
    if (homeMoneyline === undefined && awayMoneyline === undefined && homeSpread === undefined && totalPoint === undefined) return [];
    return [{ bookmaker: book.title || "Market", homeMoneyline, awayMoneyline, homeSpread, total: totalPoint, updatedAt: book.last_update }];
  });
}

function bestMoneyline(lines: BookLine[], key: "homeMoneyline" | "awayMoneyline") {
  const values = lines.map((line) => line[key]).filter((value): value is number => typeof value === "number");
  return values.length ? Math.max(...values) : undefined;
}

function mapOdds(event: OddsEvent, homeName: string, awayName: string): MarketOdds | undefined {
  const books = marketBooks(event, homeName, awayName);
  if (!books.length) return undefined;
  const reference = books[0];
  return { homeMoneyline: bestMoneyline(books, "homeMoneyline"), awayMoneyline: bestMoneyline(books, "awayMoneyline"), spread: reference.homeSpread === undefined ? undefined : `${reference.homeSpread > 0 ? "+" : ""}${reference.homeSpread}`, total: reference.total === undefined ? undefined : `O/U ${reference.total}`, bookmaker: reference.bookmaker, updatedAt: reference.updatedAt, books };
}

function toGames(source: (typeof LEAGUES)[number], payload: { events?: EspnEvent[] }): SlateGame[] {
  return (payload.events || []).flatMap((event): SlateGame[] => {
    const competition = event.competitions?.[0];
    const home = competition?.competitors?.find((team) => team.homeAway === "home");
    const away = competition?.competitors?.find((team) => team.homeAway === "away");
    if (!event.id || !event.date || !home?.team?.displayName || !away?.team?.displayName) return [];
    const status = event.status;
    return [{ id: `${source.key}-${event.id}`, eventId: event.id, league: source.key as League, startTime: event.date, state: status?.type?.state || (status?.type?.completed ? "post" : "pre"), status: status?.type?.shortDetail || "Scheduled", detail: status?.type?.detail, clock: status?.displayClock, period: status?.period, venue: competition?.venue?.fullName, broadcast: competition?.broadcasts?.flatMap((item) => item.names || []).join(", ") || undefined, home: { name: home.team.displayName, abbreviation: home.team.abbreviation || "HOME", record: home.records?.[0]?.summary, score: home.score, logo: home.team.logos?.[0]?.href }, away: { name: away.team.displayName, abbreviation: away.team.abbreviation || "AWAY", record: away.records?.[0]?.summary, score: away.score, logo: away.team.logos?.[0]?.href } }];
  });
}

export async function GET(request: NextRequest) {
  const date = validDate(request.nextUrl.searchParams.get("date"));
  try {
    const scoreboards = await Promise.all(LEAGUES.map(async (source) => {
      const response = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${source.sport}/${source.league}/scoreboard?dates=${date}`, { next: { revalidate: 45 }, signal: AbortSignal.timeout(8_000) });
      if (!response.ok) return [] as SlateGame[];
      return toGames(source, await response.json() as { events?: EspnEvent[] });
    }));
    const games = scoreboards.flat().sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
    let oddsStatus: SlateResponse["oddsStatus"] = "not-configured";
    if (process.env.ODDS_API_KEY) {
      try {
        const payloads = await Promise.all(LEAGUES.map(async (source) => {
          const response = await fetch(`https://api.the-odds-api.com/v4/sports/${source.oddsKey}/odds/?apiKey=${encodeURIComponent(process.env.ODDS_API_KEY!)}&regions=us&markets=h2h,spreads,totals&oddsFormat=american`, { next: { revalidate: 60 }, signal: AbortSignal.timeout(8_000) });
          if (!response.ok) throw new Error("Odds provider unavailable");
          return response.json() as Promise<OddsEvent[]>;
        }));
        const oddsEvents = payloads.flat();
        for (const game of games) {
          const match = oddsEvents.find((event) => event.home_team === game.home.name && event.away_team === game.away.name);
          if (match) game.odds = mapOdds(match, game.home.name, game.away.name);
        }
        oddsStatus = "connected";
      } catch { oddsStatus = "unavailable"; }
    }
    return NextResponse.json({ generatedAt: new Date().toISOString(), date, games, oddsStatus, sourceNote: "Scores, game status, broadcasts, leaders, and team stats: ESPN public endpoints. Market prices: optional The Odds API snapshot." } satisfies SlateResponse, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } });
  } catch {
    return NextResponse.json({ error: "The live slate is temporarily unavailable." }, { status: 502 });
  }
}

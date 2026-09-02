import { NextRequest, NextResponse } from "next/server";
import { impliedProbability, LEAGUE_META, type BookLine, type League, type MarketOdds, type ModelSignal, type SlateGame, type SlateResponse } from "@/lib/sports";

export const runtime = "nodejs";
export const maxDuration = 20;

const LEAGUES = [
  { key: "NBA", sport: "basketball", league: "nba", oddsKey: "basketball_nba" },
  { key: "WNBA", sport: "basketball", league: "wnba", oddsKey: "basketball_wnba" },
  { key: "MLB", sport: "baseball", league: "mlb", oddsKey: "baseball_mlb" },
  { key: "NFL", sport: "football", league: "nfl", oddsKey: "americanfootball_nfl" },
  { key: "NCAAF", sport: "football", league: "college-football", oddsKey: "americanfootball_ncaaf" },
  { key: "NHL", sport: "hockey", league: "nhl", oddsKey: "icehockey_nhl" },
  { key: "MLS", sport: "soccer", league: "usa.1", oddsKey: "soccer_usa_mls" },
  { key: "EPL", sport: "soccer", league: "eng.1", oddsKey: "soccer_epl" },
] as const;

type EspnCompetitor = { homeAway?: "home" | "away"; team?: { displayName?: string; abbreviation?: string; logos?: Array<{ href?: string }> }; score?: string; records?: Array<{ summary?: string }> };
type EspnEvent = { id?: string; date?: string; status?: { type?: { state?: "pre" | "in" | "post"; shortDetail?: string; detail?: string; completed?: boolean }; displayClock?: string; period?: number }; competitions?: Array<{ competitors?: EspnCompetitor[]; venue?: { fullName?: string }; broadcasts?: Array<{ names?: string[] }> }> };
type OddsOutcome = { name?: string; price?: number; point?: number };
type OddsEvent = { home_team?: string; away_team?: string; bookmakers?: Array<{ title?: string; last_update?: string; markets?: Array<{ key?: string; outcomes?: OddsOutcome[] }> }> };
type HistoryGame = { league: League; startTime: string; home: string; away: string };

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

function dateBefore(date: string, days: number) {
  const value = new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(4, 6)) - 1, Number(date.slice(6, 8)) - days));
  return `${value.getUTCFullYear()}${String(value.getUTCMonth() + 1).padStart(2, "0")}${String(value.getUTCDate()).padStart(2, "0")}`;
}

function recordRate(record?: string) {
  const match = record?.match(/(\d+)\s*-\s*(\d+)(?:\s*-\s*(\d+))?/);
  if (!match) return undefined;
  const wins = Number(match[1]); const losses = Number(match[2]); const draws = Number(match[3] || 0);
  return wins + losses + draws ? (wins + draws * 0.5) / (wins + losses + draws) : undefined;
}

function historyFrom(source: (typeof LEAGUES)[number], payload: { events?: EspnEvent[] }): HistoryGame[] {
  return (payload.events || []).flatMap((event): HistoryGame[] => {
    const competitors = event.competitions?.[0]?.competitors || [];
    const home = competitors.find((team) => team.homeAway === "home")?.team?.displayName;
    const away = competitors.find((team) => team.homeAway === "away")?.team?.displayName;
    return event.date && home && away ? [{ league: source.key, startTime: event.date, home, away }] : [];
  });
}

function scheduleLoad(team: string, league: League, gameStart: string, history: HistoryGame[]) {
  const start = new Date(gameStart).getTime();
  const prior = history.filter((game) => game.league === league && (game.home === team || game.away === team) && new Date(game.startTime).getTime() < start).sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime());
  const last = prior[0];
  const restDays = last ? Math.max(0, Math.floor((start - new Date(last.startTime).getTime()) / 86_400_000) - 1) : undefined;
  const lastThree = prior.slice(0, 3);
  return { restDays, backToBack: restDays === 0, roadLoad: lastThree.filter((game) => game.away === team).length };
}

function modelFor(game: SlateGame, history: HistoryGame[]): ModelSignal {
  const homeRate = recordRate(game.home.record); const awayRate = recordRate(game.away.record);
  const homeLoad = scheduleLoad(game.home.name, game.league, game.startTime, history);
  const awayLoad = scheduleLoad(game.away.name, game.league, game.startTime, history);
  const sport = LEAGUE_META[game.league].sport;
  const settings = sport === "SOCCER"
    ? { home: 0.032, form: 1.05, rest: 0.006, fatigue: 0.022, road: 0.009, scale: 2.45 }
    : sport === "FOOTBALL"
      ? { home: 0.038, form: 1.22, rest: 0.006, fatigue: 0.018, road: 0.008, scale: 2.9 }
      : sport === "BASEBALL"
        ? { home: 0.028, form: 1.1, rest: 0.003, fatigue: 0.005, road: 0.008, scale: 2.7 }
        : { home: 0.045, form: 1.3, rest: 0.008, fatigue: 0.04, road: 0.011, scale: 3.15 };
  const rest = (load: ReturnType<typeof scheduleLoad>) => Math.min(load.restDays ?? 1, 4) * settings.rest;
  const fatigue = (load: ReturnType<typeof scheduleLoad>) => (load.backToBack ? settings.fatigue : 0) + load.roadLoad * settings.road;
  const homeRating = ((homeRate ?? 0.5) - 0.5) * settings.form + settings.home + rest(homeLoad) - fatigue(homeLoad);
  const awayRating = ((awayRate ?? 0.5) - 0.5) * settings.form + rest(awayLoad) - fatigue(awayLoad);
  const homeProbability = Math.round((1 / (1 + Math.exp(-(homeRating - awayRating) * settings.scale))) * 1000) / 10;
  const side = homeProbability >= 50 ? "home" : "away";
  const probability = side === "home" ? homeProbability : Math.round((100 - homeProbability) * 10) / 10;
  const price = side === "home" ? game.odds?.homeMoneyline : game.odds?.awayMoneyline;
  const marketProbability = typeof price === "number" ? impliedProbability(price) : undefined;
  const priceEdge = marketProbability === undefined ? undefined : Math.round((probability - marketProbability) * 10) / 10;
  const score = (homeRate !== undefined && awayRate !== undefined ? 35 : 0) + 30 + (game.odds ? 20 : 0) + (game.state === "pre" ? 15 : 5);
  const volatility = score >= 80 && probability >= 62 && !homeLoad.backToBack && !awayLoad.backToBack ? "LOW" : probability >= 56 ? "MEDIUM" : "HIGH";
  const dataGrade = score >= 80 ? "STRONG" : score >= 60 ? "PARTIAL" : "THIN";
  return { side, team: side === "home" ? game.home.name : game.away.name, winProbability: probability, marketProbability, priceEdge, volatility, dataGrade, score, inputs: { homeWinRate: homeRate, awayWinRate: awayRate, homeRestDays: homeLoad.restDays, awayRestDays: awayLoad.restDays, homeBackToBack: homeLoad.backToBack, awayBackToBack: awayLoad.backToBack, homeRoadLoad: homeLoad.roadLoad, awayRoadLoad: awayLoad.roadLoad, injuryStatus: "not-connected", lineupStatus: "not-connected" }, caveat: "Transparent sport-adjusted baseline: record strength, home context, rest, schedule density, and recent road load. It does not infer injuries, starting lineups, travel distance, weather, pitchers, or market movement." };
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
    return [{ id: `${source.key}-${event.id}`, eventId: event.id, league: source.key as League, sport: LEAGUE_META[source.key].sport, startTime: event.date, state: status?.type?.state || (status?.type?.completed ? "post" : "pre"), status: status?.type?.shortDetail || "Scheduled", detail: status?.type?.detail, clock: status?.displayClock, period: status?.period, venue: competition?.venue?.fullName, broadcast: competition?.broadcasts?.flatMap((item) => item.names || []).join(", ") || undefined, home: { name: home.team.displayName, abbreviation: home.team.abbreviation || "HOME", record: home.records?.[0]?.summary, score: home.score, logo: home.team.logos?.[0]?.href }, away: { name: away.team.displayName, abbreviation: away.team.abbreviation || "AWAY", record: away.records?.[0]?.summary, score: away.score, logo: away.team.logos?.[0]?.href } }];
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
    const historyPayloads = await Promise.all(LEAGUES.flatMap((source) => Array.from({ length: 4 }, async (_, index) => {
      const response = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${source.sport}/${source.league}/scoreboard?dates=${dateBefore(date, index + 1)}`, { next: { revalidate: 900 }, signal: AbortSignal.timeout(8_000) });
      return response.ok ? historyFrom(source, await response.json() as { events?: EspnEvent[] }) : [] as HistoryGame[];
    })));
    const history = historyPayloads.flat();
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
    for (const game of games) game.model = modelFor(game, history);
    const coverage = LEAGUES.map((source) => ({ league: source.key, sport: LEAGUE_META[source.key].sport, games: games.filter((game) => game.league === source.key).length }));
    return NextResponse.json({ generatedAt: new Date().toISOString(), date, games, oddsStatus, coverage, sourceNote: "Schedules, game status, broadcasts, leaders, and team stats: ESPN public endpoints. Market prices: optional The Odds API snapshot. Injury, lineup, weather, pitcher, and player-prop feeds require verified providers and are never inferred." } satisfies SlateResponse, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } });
  } catch {
    return NextResponse.json({ error: "The live slate is temporarily unavailable." }, { status: 502 });
  }
}

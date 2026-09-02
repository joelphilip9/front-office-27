import { NextRequest, NextResponse } from "next/server";
import type { GameDetail, League } from "@/lib/sports";

export const runtime = "nodejs";
export const maxDuration = 15;

const SOURCES: Record<League, { sport: string; league: string }> = {
  NBA: { sport: "basketball", league: "nba" },
  WNBA: { sport: "basketball", league: "wnba" },
  MLB: { sport: "baseball", league: "mlb" },
  NFL: { sport: "football", league: "nfl" },
  NCAAF: { sport: "football", league: "college-football" },
  NHL: { sport: "hockey", league: "nhl" },
  MLS: { sport: "soccer", league: "usa.1" },
  EPL: { sport: "soccer", league: "eng.1" },
};

type SummaryPayload = {
  leaders?: Array<{ team?: { homeAway?: "home" | "away" }; leaders?: Array<{ displayName?: string; leaders?: Array<{ athlete?: { displayName?: string }; displayValue?: string }> }> }>;
  boxscore?: { teams?: Array<{ homeAway?: "home" | "away"; statistics?: Array<{ name?: string; displayValue?: string }> }> };
  scoringPlays?: Array<{ team?: { homeAway?: "home" | "away" }; text?: string; shortText?: string; clock?: { displayValue?: string } }>;
};

function isLeague(value: string | null): value is League {
  return value === "NBA" || value === "WNBA" || value === "MLB" || value === "NFL" || value === "NCAAF" || value === "NHL" || value === "MLS" || value === "EPL";
}

export async function GET(request: NextRequest) {
  const league = request.nextUrl.searchParams.get("league");
  const eventId = request.nextUrl.searchParams.get("eventId");
  if (!isLeague(league) || !eventId || !/^\d+$/.test(eventId)) return NextResponse.json({ error: "A valid league and game are required." }, { status: 400 });

  try {
    const source = SOURCES[league];
    const response = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${source.sport}/${source.league}/summary?event=${eventId}`, { next: { revalidate: 30 }, signal: AbortSignal.timeout(8_000) });
    if (!response.ok) throw new Error("Summary unavailable");
    const payload = await response.json() as SummaryPayload;
    const leaders = (payload.leaders || []).flatMap((group) => (group.leaders || []).flatMap((category) => {
      const lead = category.leaders?.[0];
      if (!lead?.athlete?.displayName || !lead.displayValue) return [];
      return [{ team: group.team?.homeAway || "away", title: category.displayName || "Leader", athlete: lead.athlete.displayName, value: lead.displayValue }];
    }));
    const teams = payload.boxscore?.teams || [];
    const homeStats = teams.find((team) => team.homeAway === "home")?.statistics || [];
    const awayStats = teams.find((team) => team.homeAway === "away")?.statistics || [];
    const statNames = [...new Set([...homeStats, ...awayStats].map((stat) => stat.name).filter((name): name is string => Boolean(name)))].slice(0, 8);
    const teamStats = statNames.map((name) => ({ name, home: homeStats.find((stat) => stat.name === name)?.displayValue, away: awayStats.find((stat) => stat.name === name)?.displayValue }));
    const scoring = (payload.scoringPlays || []).slice(-12).flatMap((play) => play.text || play.shortText ? [{ team: play.team?.homeAway || "away", text: play.text || play.shortText || "Scoring play", clock: play.clock?.displayValue }] : []);
    return NextResponse.json({ eventId, league, updatedAt: new Date().toISOString(), note: "Live game detail supplied by ESPN public endpoints.", leaders, teamStats, scoring } satisfies GameDetail, { headers: { "Cache-Control": "public, s-maxage=20, stale-while-revalidate=45" } });
  } catch {
    return NextResponse.json({ error: "Live game detail is temporarily unavailable." }, { status: 502 });
  }
}

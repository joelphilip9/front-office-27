import { NextResponse } from "next/server";
import type { LeagueSnapshot, RosterPlayer, RosterTeam } from "@/lib/league-data";

export const runtime = "nodejs";
export const maxDuration = 60;

const ESPN_BASE = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba";
const CACHE_MS = 6 * 60 * 60 * 1_000;
let cachedSnapshot: { value: LeagueSnapshot; expiresAt: number } | null = null;

type EspnTeam = { id?: string; displayName?: string; abbreviation?: string };
type EspnAthlete = {
  id?: string;
  displayName?: string;
  age?: number;
  jersey?: string;
  position?: { abbreviation?: string };
};

async function getJson<T>(url: string) {
  const response = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(12_000) });
  if (!response.ok) throw new Error(`Roster source returned ${response.status}.`);
  return response.json() as Promise<T>;
}

async function mapWithConcurrency<T, R>(items: T[], limit: number, mapper: (item: T) => Promise<R>) {
  const results: R[] = [];
  let nextIndex = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex++;
      results[currentIndex] = await mapper(items[currentIndex]);
    }
  }));
  return results;
}

async function createSnapshot(): Promise<LeagueSnapshot> {
  const directory = await getJson<{ sports?: Array<{ leagues?: Array<{ season?: { displayName?: string }; teams?: Array<{ team?: EspnTeam }> }> }> }>(`${ESPN_BASE}/teams`);
  const league = directory.sports?.[0]?.leagues?.[0];
  const teams = (league?.teams || []).map((entry) => entry.team).filter((team): team is Required<EspnTeam> => Boolean(team?.id && team.displayName && team.abbreviation));

  const rosterTeams = await mapWithConcurrency(teams, 5, async (team): Promise<RosterTeam> => {
    const roster = await getJson<{ athletes?: EspnAthlete[] }>(`${ESPN_BASE}/teams/${team.id}/roster`);
    const athletes: RosterPlayer[] = (roster.athletes || []).filter((athlete): athlete is Required<Pick<EspnAthlete, "id" | "displayName">> & EspnAthlete => Boolean(athlete.id && athlete.displayName)).map((athlete) => ({
      id: athlete.id,
      name: athlete.displayName,
      age: typeof athlete.age === "number" ? athlete.age : null,
      position: athlete.position?.abbreviation || "—",
      jersey: athlete.jersey || null,
    }));
    return { id: team.id, name: team.displayName, abbreviation: team.abbreviation, athletes };
  });

  return { season: league?.season?.displayName || "Current season", source: "ESPN public scoreboard data", syncedAt: new Date().toISOString(), teams: rosterTeams };
}

export async function GET() {
  if (cachedSnapshot && cachedSnapshot.expiresAt > Date.now()) {
    return NextResponse.json(cachedSnapshot.value, { headers: { "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=3600", "X-Front-Office-Cache": "HIT" } });
  }

  try {
    const value = await createSnapshot();
    cachedSnapshot = { value, expiresAt: Date.now() + CACHE_MS };
    return NextResponse.json(value, { headers: { "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=3600" } });
  } catch (error) {
    console.error("League roster sync failed", error);
    return NextResponse.json({ error: "Roster sync is unavailable. Try again shortly." }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}

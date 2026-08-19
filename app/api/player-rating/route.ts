import { NextRequest, NextResponse } from "next/server";
import { rateFromSeasonLines, type SeasonLine, type SourcePosition } from "@/lib/ratings";

export const runtime = "nodejs";
const STATS_BASE = "https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes";
const positions = new Set<SourcePosition>(["PG", "SG", "SF", "PF", "C", "G", "F"]);
type StatsCategory = { name?: string; names?: string[]; statistics?: Array<{ season?: { year?: number }; stats?: string[] }> };
const numberValue = (value: string | undefined) => { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : 0; };

function parseLines(categories: StatsCategory[]): SeasonLine[] {
  const category = categories.find((entry) => entry.name === "averages");
  if (!category?.names || !category.statistics) return [];
  const index = (name: string) => category.names!.indexOf(name);
  const stat = (stats: string[], name: string) => stats[index(name)];
  return category.statistics.map((entry) => {
    const stats = entry.stats || [];
    const threes = stat(stats, "avgThreePointFieldGoalsMade-avgThreePointFieldGoalsAttempted")?.split("-") || [];
    return { season: entry.season?.year || 0, games: numberValue(stat(stats, "gamesPlayed")), minutes: numberValue(stat(stats, "avgMinutes")), points: numberValue(stat(stats, "avgPoints")), rebounds: numberValue(stat(stats, "avgRebounds")), assists: numberValue(stat(stats, "avgAssists")), steals: numberValue(stat(stats, "avgSteals")), blocks: numberValue(stat(stats, "avgBlocks")), fieldGoalPct: numberValue(stat(stats, "fieldGoalPct")), threePointPct: numberValue(stat(stats, "threePointFieldGoalPct")), threePointAttempts: numberValue(threes[1]), turnovers: numberValue(stat(stats, "avgTurnovers")) };
  }).filter((line) => line.season && line.games);
}

export async function GET(request: NextRequest) {
  const athleteId = request.nextUrl.searchParams.get("athleteId");
  const position = request.nextUrl.searchParams.get("position");
  const age = Number(request.nextUrl.searchParams.get("age"));
  if (!athleteId || !/^[0-9]+$/.test(athleteId) || !position || !positions.has(position as SourcePosition) || !Number.isFinite(age)) return NextResponse.json({ error: "athleteId, position, and age are required." }, { status: 400 });
  try {
    const response = await fetch(`${STATS_BASE}/${athleteId}/stats`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(12_000) });
    if (!response.ok) throw new Error(`Player stats source returned ${response.status}.`);
    const data = await response.json() as { categories?: StatsCategory[] };
    const lines = parseLines(data.categories || []);
    if (!lines.length) return NextResponse.json({ error: "No usable season statistics were found." }, { status: 404 });
    return NextResponse.json({ athleteId, profile: rateFromSeasonLines(lines, position as SourcePosition, age), lines }, { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=3600" } });
  } catch (error) {
    console.error("Player rating request failed", error);
    return NextResponse.json({ error: "Player rating is unavailable. Try again shortly." }, { status: 502 });
  }
}

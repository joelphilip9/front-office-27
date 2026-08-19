import type { PlayerRatings, Position } from "@/lib/types";

export type SourcePosition = Position | "G" | "F";

export type SeasonLine = {
  season: number; games: number; minutes: number; points: number; rebounds: number; assists: number; steals: number; blocks: number; fieldGoalPct: number; threePointPct: number; threePointAttempts: number; turnovers: number;
};

export type PerformanceProfile = { ratings: PlayerRatings; overall: number; sample: "current-season" | "historical" | "limited"; notes: string[] };

const clamp = (value: number) => Math.round(Math.min(99, Math.max(25, value)));

function positionBaseline(position: SourcePosition) {
  if (position === "C") return { interior: 69, rebound: 72, perimeter: 48, athleticism: 66 };
  if (position === "PF") return { interior: 62, rebound: 66, perimeter: 58, athleticism: 69 };
  if (position === "SF" || position === "F") return { interior: 55, rebound: 58, perimeter: 65, athleticism: 72 };
  if (position === "SG") return { interior: 43, rebound: 48, perimeter: 67, athleticism: 73 };
  return { interior: 38, rebound: 42, perimeter: 65, athleticism: 74 };
}

export function rateFromSeasonLines(lines: SeasonLine[], position: SourcePosition, age: number): PerformanceProfile {
  const ordered = [...lines].sort((left, right) => right.season - left.season);
  const current = ordered[0];
  if (!current) throw new Error("At least one season line is required to rate a player.");
  const previous = ordered[1];
  const baseline = positionBaseline(position);
  const per36 = (value: number) => current.minutes > 0 ? value / current.minutes * 36 : 0;
  const shooting = clamp(42 + current.threePointPct * 0.62 + Math.min(11, current.threePointAttempts) * 1.1 + Math.min(8, current.points) * 0.45);
  const finishing = clamp(40 + current.fieldGoalPct * 0.55 + Math.min(11, current.points) * 0.65 + (position === "C" || position === "PF" ? 3 : 0));
  const playmaking = clamp(40 + per36(current.assists) * 4.7 - per36(current.turnovers) * 1.1);
  const perimeterDefense = clamp(baseline.perimeter + per36(current.steals) * 6 + Math.min(12, current.games) * 0.12);
  const interiorDefense = clamp(baseline.interior + per36(current.blocks) * 7 + (position === "C" ? 3 : 0));
  const rebounding = clamp(baseline.rebound + per36(current.rebounds) * 2.1);
  const ageAthleticAdjustment = age <= 23 ? 3 : age >= 35 ? -8 : age >= 31 ? -3 : 0;
  const athleticism = clamp(baseline.athleticism + ageAthleticAdjustment + Math.min(5, current.minutes / 8));
  const availability = Math.min(1, current.games / 65);
  const durability = clamp(50 + availability * 31 + (previous ? Math.min(1, previous.games / 65) * 12 : 0) - (age >= 34 ? (age - 33) * 2 : 0));
  const ratings = { finishing, shooting, playmaking, perimeterDefense, interiorDefense, rebounding, athleticism, durability };
  const overall = Math.round(finishing * 0.13 + shooting * 0.18 + playmaking * 0.16 + perimeterDefense * 0.13 + interiorDefense * 0.1 + rebounding * 0.1 + athleticism * 0.12 + durability * 0.08);
  const sample = current.games >= 35 ? "current-season" : previous ? "historical" : "limited";
  return { ratings, overall, sample, notes: [`Based on ${current.games} games and ${current.minutes.toFixed(1)} minutes per game in ${current.season}.`, "Ratings are performance-derived estimates, not proprietary scouting grades.", sample === "limited" ? "Small sample: this profile should carry high simulation variance." : ""].filter(Boolean) };
}

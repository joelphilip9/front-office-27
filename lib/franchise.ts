import type { LeagueSnapshot, RosterPlayer } from "@/lib/league-data";
import type { Player, PlayerRatings, Position, Team } from "@/lib/types";

const eastTeams = new Set([
  "Atlanta Hawks", "Boston Celtics", "Brooklyn Nets", "Charlotte Hornets", "Chicago Bulls",
  "Cleveland Cavaliers", "Detroit Pistons", "Indiana Pacers", "Miami Heat", "Milwaukee Bucks",
  "New York Knicks", "Orlando Magic", "Philadelphia 76ers", "Toronto Raptors", "Washington Wizards",
]);

function hash(value: string) {
  let result = 2_166_136_261;
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16_777_619);
  }
  return result >>> 0;
}

function seeded(value: string, minimum: number, maximum: number) {
  return minimum + (hash(value) % (maximum - minimum + 1));
}

function normalizePosition(position: string, key: string): Position {
  if (position === "PG" || position === "SG" || position === "SF" || position === "PF" || position === "C") return position;
  const options: Position[] = position === "G" ? ["PG", "SG"] : position === "F" ? ["SF", "PF"] : ["PG", "SG", "SF", "PF", "C"];
  return options[hash(key) % options.length];
}

function playerFromRoster(athlete: RosterPlayer): Player {
  const age = athlete.age ?? 25;
  const position = normalizePosition(athlete.position, athlete.id);
  const baseline = seeded(`${athlete.id}-baseline`, 62, 78) + (age <= 23 ? 2 : age >= 34 ? -3 : 0);
  const positionBoosts: Record<Position, Partial<PlayerRatings>> = {
    PG: { playmaking: 7, shooting: 3, perimeterDefense: 2 },
    SG: { shooting: 7, perimeterDefense: 3, finishing: 2 },
    SF: { perimeterDefense: 5, finishing: 4, rebounding: 3 },
    PF: { rebounding: 7, interiorDefense: 4, finishing: 3 },
    C: { interiorDefense: 8, rebounding: 8, finishing: 4 },
  };
  const rating = (name: keyof PlayerRatings) => Math.max(45, Math.min(94, baseline + seeded(`${athlete.id}-${name}`, -9, 9) + (positionBoosts[position][name] ?? 0)));
  const potential = Math.max(baseline, Math.min(94, baseline + (age <= 21 ? seeded(athlete.id, 9, 16) : age <= 24 ? seeded(athlete.id, 4, 11) : seeded(athlete.id, 0, 5))));
  const archetype: Player["archetype"] = position === "C" ? "rim protector" : position === "PG" ? "creator" : position === "SG" ? "shooter" : position === "SF" ? "two-way wing" : "connector";
  return {
    id: athlete.id,
    name: athlete.name,
    age,
    position,
    archetype,
    ratings: { finishing: rating("finishing"), shooting: rating("shooting"), playmaking: rating("playmaking"), perimeterDefense: rating("perimeterDefense"), interiorDefense: rating("interiorDefense"), rebounding: rating("rebounding"), athleticism: rating("athleticism"), durability: rating("durability") },
    potential,
    volatility: age <= 23 ? 14 : age >= 34 ? 10 : 7,
    yearsPro: Math.max(0, age - 19),
    salary: 1_800_000 + seeded(`${athlete.id}-salary`, 0, 30) * 1_000_000,
    contractYears: seeded(`${athlete.id}-contract`, 1, 4),
  };
}

export function buildFranchiseTeams(snapshot: LeagueSnapshot): Team[] {
  return snapshot.teams.map((source) => ({
    id: source.id,
    name: source.name,
    abbreviation: source.abbreviation,
    conference: eastTeams.has(source.name) ? "East" : "West",
    strategy: "balanced",
    roster: source.athletes.map(playerFromRoster),
    picks: [],
    capSpace: 0,
  }));
}

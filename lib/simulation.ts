import type { GameResult, Player, PlayerProjection, PlayerRatings, ScheduledGame, Standing, Team } from "@/lib/types";

const ratingWeights: Record<keyof PlayerRatings, number> = {
  finishing: 0.13,
  shooting: 0.18,
  playmaking: 0.16,
  perimeterDefense: 0.13,
  interiorDefense: 0.1,
  rebounding: 0.1,
  athleticism: 0.12,
  durability: 0.08,
};

export function overall(player: Player) {
  return Math.round(Object.entries(ratingWeights).reduce((total, [rating, weight]) => total + player.ratings[rating as keyof PlayerRatings] * weight, 0));
}

export function projectedChange(player: Player) {
  const ageCurve = player.age <= 21 ? 2.2 : player.age <= 24 ? 1.25 : player.age <= 28 ? 0.35 : player.age <= 31 ? -0.45 : player.age <= 34 ? -1.2 : -2.15;
  const potentialRoom = Math.max(0, player.potential - overall(player));
  const upside = player.age <= 24 ? potentialRoom * 0.08 : 0;
  const athleticPenalty = player.age >= 33 && player.ratings.athleticism > 75 ? -0.35 : 0;
  return Math.round((ageCurve + upside + athleticPenalty) * 10) / 10;
}

export function projectPlayer(player: Player): PlayerProjection {
  const change = projectedChange(player);
  const confidence = player.age <= 22 || player.volatility >= 12 ? "low" : player.age >= 34 ? "medium" : "high";
  const direction = change > 0.6 ? "growth" : change < -0.6 ? "decline" : "stability";
  return {
    overall: overall(player),
    nextSeasonDelta: change,
    confidence,
    explanation: `${player.age}-year-old ${player.archetype}: ${direction} reflects age, skill profile, remaining potential, and uncertainty—not a guaranteed outcome.`,
  };
}

export function advanceLeagueOneYear(teams: Team[], seed: number): Team[] {
  return teams.map((team, teamIndex) => ({
    ...team,
    roster: team.roster.map((player, playerIndex) => {
      const random = randomFromSeed(seed + teamIndex * 9_973 + playerIndex * 521);
      // The projection is a center of a range, not a fixed fate. Volatility
      // creates different yet repeatable saves when the league seed changes.
      const change = projectedChange(player) + normal(random) * (player.volatility / 14);
      const changedRatings = Object.fromEntries(
        Object.entries(player.ratings).map(([key, value]) => {
          const agingWeight = key === "athleticism" && player.age >= 30 ? 1.35 : 1;
          const adjustment = change * (0.7 + random() * 0.55) * agingWeight;
          return [key, Math.max(35, Math.min(99, Math.round(value + adjustment)))];
        }),
      ) as PlayerRatings;
      return {
        ...player,
        age: player.age + 1,
        yearsPro: player.yearsPro + 1,
        ratings: changedRatings,
        potential: Math.max(overall({ ...player, ratings: changedRatings }), Math.min(99, player.potential + (player.age <= 23 ? 1 : 0))),
        contractYears: Math.max(0, player.contractYears - 1),
      };
    }),
  }));
}

function randomFromSeed(seed: number) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function normal(random: () => number) {
  const first = Math.max(random(), Number.EPSILON);
  const second = random();
  return Math.sqrt(-2 * Math.log(first)) * Math.cos(2 * Math.PI * second);
}

export function teamProfile(team: Team) {
  const rotation = [...team.roster].sort((a, b) => overall(b) - overall(a)).slice(0, 10);
  const weighted = rotation.map((player, index) => ({ player, weight: index < 5 ? 1 : 0.45 }));
  const weightTotal = weighted.reduce((total, entry) => total + entry.weight, 0);
  const average = (key: keyof PlayerRatings) => weighted.reduce((total, entry) => total + entry.player.ratings[key] * entry.weight, 0) / weightTotal;
  return {
    offense: average("finishing") * 0.24 + average("shooting") * 0.36 + average("playmaking") * 0.28 + average("athleticism") * 0.12,
    defense: average("perimeterDefense") * 0.42 + average("interiorDefense") * 0.28 + average("rebounding") * 0.18 + average("athleticism") * 0.12,
    depth: rotation.length / 10,
  };
}

export function createSeasonSchedule(teams: Team[]): ScheduledGame[] {
  if (teams.length < 2 || teams.length % 2) throw new Error("Season scheduling requires an even number of teams.");
  const games: ScheduledGame[] = [];
  const addGame = (homeTeamId: string, awayTeamId: string, week: number) => games.push({ id: `${week}-${homeTeamId}-${awayTeamId}-${games.length}`, homeTeamId, awayTeamId, week });

  // Every pair plays home-and-away (58 games each in a 30-team league).
  for (let first = 0; first < teams.length; first += 1) {
    for (let second = first + 1; second < teams.length; second += 1) {
      addGame(teams[first].id, teams[second].id, (first + second) % 24);
      addGame(teams[second].id, teams[first].id, (first * 3 + second) % 24);
    }
  }

  // Twenty-four added round-robin rounds create exactly 82 games per team.
  const wheel = teams.map((team) => team.id);
  for (let round = 0; round < 24; round += 1) {
    for (let index = 0; index < wheel.length / 2; index += 1) {
      const left = wheel[index];
      const right = wheel[wheel.length - 1 - index];
      addGame((round + index) % 2 ? left : right, (round + index) % 2 ? right : left, round);
    }
    wheel.splice(1, 0, wheel.pop()!);
  }
  return games;
}

export function simulateGame(game: ScheduledGame, teamsById: Map<string, Team>, seed: number): GameResult {
  const home = teamsById.get(game.homeTeamId);
  const away = teamsById.get(game.awayTeamId);
  if (!home || !away) throw new Error("Game references an unknown team.");
  const homeProfile = teamProfile(home);
  const awayProfile = teamProfile(away);
  const advantage = (homeProfile.offense - awayProfile.defense) - (awayProfile.offense - homeProfile.defense) + 2.4;
  const homeWinProbability = 1 / (1 + Math.exp(-advantage / 8));
  const random = randomFromSeed(seed);
  const margin = advantage * 0.7 + normal(random) * 11;
  const pace = 108 + normal(random) * 5;
  let homeScore = Math.max(70, Math.round(pace + margin / 2));
  let awayScore = Math.max(70, Math.round(pace - margin / 2));
  const homeWins = homeScore === awayScore ? random() < homeWinProbability : homeScore > awayScore;
  if (homeWins && homeScore <= awayScore) homeScore = awayScore + 1;
  if (!homeWins && awayScore <= homeScore) awayScore = homeScore + 1;
  return { ...game, homeScore, awayScore, winnerTeamId: homeWins ? home.id : away.id, homeWinProbability: Math.round(homeWinProbability * 1000) / 1000 };
}

export function simulateSeason(teams: Team[], seed = 27) {
  const teamsById = new Map(teams.map((team) => [team.id, team]));
  const schedule = createSeasonSchedule(teams);
  const standings = new Map<string, Standing>(teams.map((team) => [team.id, { teamId: team.id, wins: 0, losses: 0, pointsFor: 0, pointsAgainst: 0 }]));
  const results = schedule.map((game, index) => simulateGame(game, teamsById, seed + index * 7_919));
  for (const result of results) {
    const home = standings.get(result.homeTeamId)!;
    const away = standings.get(result.awayTeamId)!;
    home.pointsFor += result.homeScore; home.pointsAgainst += result.awayScore;
    away.pointsFor += result.awayScore; away.pointsAgainst += result.homeScore;
    if (result.winnerTeamId === home.teamId) { home.wins += 1; away.losses += 1; } else { away.wins += 1; home.losses += 1; }
  }
  return { results, standings: [...standings.values()].sort((left, right) => right.wins - left.wins || (right.pointsFor - right.pointsAgainst) - (left.pointsFor - left.pointsAgainst)) };
}

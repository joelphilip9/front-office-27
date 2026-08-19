export type Position = "PG" | "SG" | "SF" | "PF" | "C";

export type PlayerRatings = {
  finishing: number;
  shooting: number;
  playmaking: number;
  perimeterDefense: number;
  interiorDefense: number;
  rebounding: number;
  athleticism: number;
  durability: number;
};

export type Player = {
  id: string;
  name: string;
  age: number;
  position: Position;
  archetype: "creator" | "shooter" | "two-way wing" | "rim protector" | "connector";
  ratings: PlayerRatings;
  potential: number;
  volatility: number;
  yearsPro: number;
  salary: number;
  contractYears: number;
};

export type Team = {
  id: string;
  name: string;
  abbreviation: string;
  conference: "East" | "West";
  strategy: "contend" | "balanced" | "rebuild";
  roster: Player[];
  picks: DraftPick[];
  capSpace: number;
};

export type DraftPick = {
  year: number;
  round: 1 | 2;
  originalTeamId: string;
  ownerTeamId: string;
  protection?: string;
};

export type PlayerProjection = {
  overall: number;
  nextSeasonDelta: number;
  confidence: "high" | "medium" | "low";
  explanation: string;
};

export type ScheduledGame = {
  id: string;
  homeTeamId: string;
  awayTeamId: string;
  week: number;
};

export type GameResult = ScheduledGame & {
  homeScore: number;
  awayScore: number;
  winnerTeamId: string;
  homeWinProbability: number;
};

export type Standing = {
  teamId: string;
  wins: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
};

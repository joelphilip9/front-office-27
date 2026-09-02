export type League = "NBA" | "MLB";

export type BookLine = {
  bookmaker: string;
  homeMoneyline?: number;
  awayMoneyline?: number;
  homeSpread?: number;
  total?: number;
  updatedAt?: string;
};

export type MarketOdds = {
  homeMoneyline?: number;
  awayMoneyline?: number;
  spread?: string;
  total?: string;
  bookmaker?: string;
  updatedAt?: string;
  books: BookLine[];
};

export type TeamSnapshot = {
  name: string;
  abbreviation: string;
  record?: string;
  score?: string;
  logo?: string;
};

export type SlateGame = {
  id: string;
  eventId: string;
  league: League;
  startTime: string;
  status: string;
  state: "pre" | "in" | "post";
  detail?: string;
  clock?: string;
  period?: number;
  home: TeamSnapshot;
  away: TeamSnapshot;
  venue?: string;
  broadcast?: string;
  odds?: MarketOdds;
  model?: ModelSignal;
};

export type ModelSignal = {
  side: "home" | "away";
  team: string;
  winProbability: number;
  marketProbability?: number;
  priceEdge?: number;
  volatility: "LOW" | "MEDIUM" | "HIGH";
  score: number;
  inputs: {
    homeWinRate?: number;
    awayWinRate?: number;
    homeRestDays?: number;
    awayRestDays?: number;
    homeBackToBack: boolean;
    awayBackToBack: boolean;
    homeRoadLoad: number;
    awayRoadLoad: number;
  };
  caveat: string;
};

export type SlateResponse = {
  generatedAt: string;
  date: string;
  games: SlateGame[];
  oddsStatus: "connected" | "not-configured" | "unavailable";
  sourceNote: string;
};

export type GameDetail = {
  eventId: string;
  league: League;
  updatedAt: string;
  note: string;
  leaders: Array<{ team: "home" | "away"; title: string; athlete: string; value: string }>;
  teamStats: Array<{ name: string; home?: string; away?: string }>;
  scoring: Array<{ team: "home" | "away"; text: string; detail?: string; clock?: string }>;
};

export function impliedProbability(american: number) {
  return american < 0
    ? Math.round((Math.abs(american) / (Math.abs(american) + 100)) * 1000) / 10
    : Math.round((100 / (american + 100)) * 1000) / 10;
}

export function formatAmerican(value?: number) {
  if (value === undefined) return "—";
  return value > 0 ? `+${value}` : String(value);
}

export function formatSpread(value?: number) {
  if (value === undefined) return "—";
  return value > 0 ? `+${value}` : String(value);
}

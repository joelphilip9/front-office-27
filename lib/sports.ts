export type League = "NBA" | "WNBA" | "MLB" | "NFL" | "NCAAF" | "NHL" | "MLS" | "EPL";
export type Sport = "BASKETBALL" | "BASEBALL" | "FOOTBALL" | "HOCKEY" | "SOCCER";

export const LEAGUE_META: Record<League, { sport: Sport; label: string; shortLabel: string }> = {
  NBA: { sport: "BASKETBALL", label: "NBA", shortLabel: "NBA" },
  WNBA: { sport: "BASKETBALL", label: "WNBA", shortLabel: "WNBA" },
  MLB: { sport: "BASEBALL", label: "MLB", shortLabel: "MLB" },
  NFL: { sport: "FOOTBALL", label: "NFL", shortLabel: "NFL" },
  NCAAF: { sport: "FOOTBALL", label: "College Football", shortLabel: "NCAAF" },
  NHL: { sport: "HOCKEY", label: "NHL", shortLabel: "NHL" },
  MLS: { sport: "SOCCER", label: "MLS", shortLabel: "MLS" },
  EPL: { sport: "SOCCER", label: "Premier League", shortLabel: "EPL" },
};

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
  sport: Sport;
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
  dataGrade: "STRONG" | "PARTIAL" | "THIN";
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
    injuryStatus: "not-connected" | "reported";
    lineupStatus: "not-connected" | "confirmed";
  };
  caveat: string;
};

export type SlateResponse = {
  generatedAt: string;
  date: string;
  games: SlateGame[];
  oddsStatus: "connected" | "not-configured" | "unavailable";
  sourceNote: string;
  coverage: Array<{ league: League; sport: Sport; games: number }>;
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

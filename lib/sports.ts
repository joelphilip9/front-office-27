export type MarketOdds = {
  homeMoneyline?: number;
  awayMoneyline?: number;
  spread?: string;
  total?: string;
  bookmaker?: string;
  updatedAt?: string;
};

export type SlateGame = {
  id: string;
  league: "NBA" | "MLB";
  startTime: string;
  status: string;
  home: { name: string; abbreviation: string; record?: string; score?: string };
  away: { name: string; abbreviation: string; record?: string; score?: string };
  venue?: string;
  odds?: MarketOdds;
};

export type SlateResponse = {
  generatedAt: string;
  games: SlateGame[];
  oddsStatus: "connected" | "not-configured" | "unavailable";
  sourceNote: string;
};

export function impliedProbability(american: number) {
  return american < 0 ? Math.round((Math.abs(american) / (Math.abs(american) + 100)) * 1000) / 10 : Math.round((100 / (american + 100)) * 1000) / 10;
}

export function formatAmerican(value?: number) {
  if (value === undefined) return "—";
  return value > 0 ? `+${value}` : String(value);
}

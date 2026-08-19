export type RosterPlayer = {
  id: string;
  name: string;
  age: number | null;
  position: string;
  jersey: string | null;
};

export type RosterTeam = {
  id: string;
  name: string;
  abbreviation: string;
  athletes: RosterPlayer[];
};

export type LeagueSnapshot = {
  season: string;
  source: "ESPN public scoreboard data";
  syncedAt: string;
  teams: RosterTeam[];
};

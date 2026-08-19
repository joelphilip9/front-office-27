"use client";

import { useEffect, useMemo, useState } from "react";
import { buildFranchiseTeams } from "@/lib/franchise";
import type { LeagueSnapshot } from "@/lib/league-data";
import { advanceLeagueOneYear, overall, simulateSeason, teamProfile } from "@/lib/simulation";
import type { Player, Team } from "@/lib/types";

type RatingResponse = { profile?: { overall: number; notes: string[] }; error?: string };

function record(teamId: string, standings: ReturnType<typeof simulateSeason>["standings"]) {
  const entry = standings.find((standing) => standing.teamId === teamId);
  return entry ? `${entry.wins}-${entry.losses}` : "—";
}

export default function FranchiseSimulator() {
  const [snapshot, setSnapshot] = useState<LeagueSnapshot | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState("");
  const [seasonSeed, setSeasonSeed] = useState(2027);
  const [leagueYear, setLeagueYear] = useState(2026);
  const [season, setSeason] = useState<ReturnType<typeof simulateSeason> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [scouted, setScouted] = useState<{ playerId: string; profile: RatingResponse["profile"] } | null>(null);
  const [scoutingId, setScoutingId] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/league")
      .then(async (response) => {
        const value = (await response.json()) as LeagueSnapshot & { error?: string };
        if (!response.ok) throw new Error(value.error || "Could not load the league file.");
        return value;
      })
      .then((value) => {
        if (!active) return;
        const leagueTeams = buildFranchiseTeams(value).filter((team) => team.roster.length >= 5);
        setSnapshot(value);
        setTeams(leagueTeams);
        setSelectedTeamId(leagueTeams[0]?.id || "");
      })
      .catch((cause: unknown) => active && setError(cause instanceof Error ? cause.message : "Could not load the league file."))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  const selectedTeam = useMemo(() => teams.find((team) => team.id === selectedTeamId) ?? null, [teams, selectedTeamId]);
  const rotation = useMemo(() => selectedTeam ? [...selectedTeam.roster].sort((a, b) => overall(b) - overall(a)).slice(0, 12) : [], [selectedTeam]);
  const profile = useMemo(() => selectedTeam ? teamProfile(selectedTeam) : null, [selectedTeam]);
  const selectedGames = useMemo(() => !season || !selectedTeam ? [] : season.results.filter((game) => game.homeTeamId === selectedTeam.id || game.awayTeamId === selectedTeam.id).slice(0, 8), [season, selectedTeam]);

  function runSeason() {
    if (teams.length < 2) return;
    setSeason(simulateSeason(teams, seasonSeed + leagueYear));
  }

  function advanceYear() {
    if (!season || teams.length < 2) return;
    const nextYear = leagueYear + 1;
    const nextTeams = advanceLeagueOneYear(teams, seasonSeed + nextYear * 10_007);
    setTeams(nextTeams);
    setLeagueYear(nextYear);
    setScouted(null);
    setSeason(simulateSeason(nextTeams, seasonSeed + nextYear));
  }

  async function scout(player: Player) {
    if (!snapshot) return;
    setScoutingId(player.id);
    setScouted(null);
    try {
      const params = new URLSearchParams({ athleteId: player.id, position: player.position, age: String(player.age) });
      const response = await fetch(`/api/player-rating?${params}`);
      const value = (await response.json()) as RatingResponse;
      if (!response.ok || !value.profile) throw new Error(value.error || "Scouting report unavailable.");
      setScouted({ playerId: player.id, profile: value.profile });
    } catch (cause) {
      setScouted({ playerId: player.id, profile: { overall: overall(player), notes: [cause instanceof Error ? cause.message : "Scouting report unavailable."] } });
    } finally {
      setScoutingId("");
    }
  }

  return (
    <section className="mx-auto max-w-7xl pb-14" aria-live="polite">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4 border-t border-white/10 pt-7">
        <div><p className="text-xs font-bold tracking-[.18em] text-[#e7ff58]">PLAYABLE PROTOTYPE</p><h2 className="mt-2 text-3xl font-black tracking-tight">Start a franchise file.</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400">Pick a current roster, run a full deterministic 82-game league, then inspect your rotation and real-stat scouting reports.</p></div>
        <p className="text-xs text-zinc-500">{snapshot ? `${snapshot.teams.length} teams · synced ${new Date(snapshot.syncedAt).toLocaleDateString()}` : "Loading current roster file…"}</p>
      </div>

      {loading && <div className="border border-white/10 bg-white/[.03] p-8 text-zinc-400">Loading league rosters from the public data source…</div>}
      {error && <div className="border border-red-400/30 bg-red-400/10 p-6 text-sm text-red-100">{error} Refresh to try the roster sync again.</div>}
      {!loading && !error && selectedTeam && profile && (
        <div className="grid gap-5 lg:grid-cols-[.86fr_1.14fr]">
          <aside className="border border-white/10 bg-[#101217] p-5">
            <label className="text-xs font-bold tracking-[.15em] text-zinc-500" htmlFor="franchise-team">CHOOSE YOUR FRONT OFFICE</label>
            <select id="franchise-team" value={selectedTeamId} onChange={(event) => { setSelectedTeamId(event.target.value); setSeason(null); setScouted(null); }} className="mt-3 w-full rounded-none border border-white/15 bg-[#090a0d] px-3 py-3 text-sm font-bold outline-none focus:border-[#e7ff58]">
              {teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
            </select>
            <div className="mt-5 grid grid-cols-3 gap-px bg-white/10 text-center"><Metric label="OFF" value={Math.round(profile.offense)} /><Metric label="DEF" value={Math.round(profile.defense)} /><Metric label="DEPTH" value={`${Math.round(profile.depth * 100)}%`} /></div>
            <div className="mt-6 border-t border-white/10 pt-5"><p className="text-xs font-bold tracking-[.15em] text-zinc-500">SIMULATION CONTROL</p><label className="mt-3 block text-xs text-zinc-400" htmlFor="season-seed">Alternate-universe seed</label><input id="season-seed" min="1" max="999999" type="number" value={seasonSeed} onChange={(event) => setSeasonSeed(Number(event.target.value) || 2027)} className="mt-1 w-full border border-white/15 bg-[#090a0d] px-3 py-2.5 text-sm outline-none focus:border-[#e7ff58]" />
              <button onClick={runSeason} className="mt-3 w-full bg-[#e7ff58] px-4 py-3 text-sm font-black text-black transition hover:bg-[#f1ff96]">SIMULATE {leagueYear}–{String(leagueYear + 1).slice(-2)} SEASON →</button>
              <p className="mt-3 text-xs leading-5 text-zinc-500">Same seed + same roster = same results. Change the seed to explore a new plausible timeline.</p>
              {season && <button onClick={advanceYear} className="mt-3 w-full border border-white/20 px-4 py-3 text-sm font-bold text-white transition hover:border-[#e7ff58] hover:text-[#e7ff58]">ADVANCE TO {leagueYear + 1}–{String(leagueYear + 2).slice(-2)} →</button>}
              {season && <p className="mt-2 text-xs leading-5 text-zinc-500">Advancing applies age, development, decline, contract expiry, and volatility before automatically simulating the next season.</p>}
            </div>
          </aside>

          <div className="border border-white/10 bg-[#101217] p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold tracking-[.15em] text-zinc-500">{selectedTeam.abbreviation} / ROTATION BOARD</p><h3 className="mt-1 text-2xl font-black">{selectedTeam.name}</h3></div>{season && <div className="border border-[#e7ff58]/30 px-3 py-2 text-right"><p className="text-[10px] font-bold tracking-[.14em] text-zinc-500">LEAGUE RECORD</p><p className="text-xl font-black text-[#e7ff58]">{record(selectedTeam.id, season.standings)}</p></div>}</div>
            <div className="mt-5 divide-y divide-white/10 border-y border-white/10">
              {rotation.map((player, index) => <button key={player.id} onClick={() => scout(player)} className="grid w-full grid-cols-[2rem_1fr_auto] items-center gap-3 py-3 text-left transition hover:bg-white/[.035]"><span className="text-xs font-bold text-zinc-600">{index + 1}</span><span><span className="block text-sm font-bold">{player.name}</span><span className="mt-0.5 block text-xs text-zinc-500">{player.position} · age {player.age} · {player.archetype}</span></span><span className="text-right"><span className="block text-lg font-black">{overall(player)}</span><span className="block text-[10px] font-bold text-zinc-500">OVR · SCOUT</span></span></button>)}
            </div>
            {scouted && <div className="mt-4 border-l-2 border-[#e7ff58] bg-[#090a0d] px-4 py-3"><p className="text-xs font-bold text-[#e7ff58]">SCOUTING REPORT · {scouted.profile?.overall ?? "—"} EST. OVR</p><p className="mt-1 text-sm text-zinc-300">{scouted.profile?.notes?.join(" ")}</p></div>}
            {scoutingId && <p className="mt-4 text-xs text-[#e7ff58]">Building scouting report from recent public stat lines…</p>}
            {!scouted && !scoutingId && <p className="mt-4 text-xs text-zinc-500">Select a player for a stat-derived scouting report. Rotation ratings are transparent simulation priors until scouted.</p>}
          </div>
        </div>
      )}

      {season && selectedTeam && <div className="mt-5 grid gap-5 lg:grid-cols-[1.05fr_.95fr]">
        <section className="border border-white/10 bg-[#101217] p-5"><p className="text-xs font-bold tracking-[.15em] text-zinc-500">LEAGUE TABLE / SEED {seasonSeed}</p><div className="mt-4 grid gap-1 sm:grid-cols-2">{season.standings.map((standing, index) => { const team = teams.find((candidate) => candidate.id === standing.teamId); const mine = standing.teamId === selectedTeam.id; return <div key={standing.teamId} className={`flex items-center justify-between px-3 py-2 text-sm ${mine ? "bg-[#e7ff58] font-black text-black" : "bg-white/[.035] text-zinc-300"}`}><span>{index + 1}. {team?.abbreviation ?? "UNK"}</span><span>{standing.wins}-{standing.losses}</span></div>; })}</div></section>
        <section className="border border-white/10 bg-[#101217] p-5"><p className="text-xs font-bold tracking-[.15em] text-zinc-500">YOUR FIRST EIGHT RESULTS</p><div className="mt-4 divide-y divide-white/10 border-y border-white/10">{selectedGames.map((game) => { const home = teams.find((team) => team.id === game.homeTeamId); const away = teams.find((team) => team.id === game.awayTeamId); const isHome = game.homeTeamId === selectedTeam.id; const opponent = isHome ? away : home; const ownScore = isHome ? game.homeScore : game.awayScore; const opponentScore = isHome ? game.awayScore : game.homeScore; const won = game.winnerTeamId === selectedTeam.id; return <div key={game.id} className="flex items-center justify-between py-3 text-sm"><span className="text-zinc-400">{isHome ? "vs" : "@"} {opponent?.abbreviation}</span><span className={won ? "font-black text-[#e7ff58]" : "font-bold text-orange-200"}>{won ? "W" : "L"} {ownScore}–{opponentScore}</span></div>; })}</div></section>
      </div>}
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return <div className="bg-[#090a0d] px-2 py-3"><p className="text-[10px] font-bold tracking-[.12em] text-zinc-600">{label}</p><p className="mt-1 text-lg font-black">{value}</p></div>;
}

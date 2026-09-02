"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  formatAmerican,
  impliedProbability,
  type SlateGame,
  type SlateResponse,
} from "@/lib/sports";

const BOARD_KEY = "point-taken-research-board";
const starters = [
  "What is the market pricing in?",
  "What evidence is still missing?",
  "What could change this read?",
];

function localTime(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(value));
}

function matchup(game: SlateGame) {
  return `${game.away.abbreviation} at ${game.home.abbreviation}`;
}

function gameContext(game: SlateGame | null) {
  if (!game) return "No game is selected.";

  return [
    `${game.league}: ${game.away.name} (${game.away.record || "record unavailable"}) at ${game.home.name} (${game.home.record || "record unavailable"}).`,
    `Status: ${game.status}. Venue: ${game.venue || "unavailable"}.`,
    `Market: away ML ${formatAmerican(game.odds?.awayMoneyline)}, home ML ${formatAmerican(game.odds?.homeMoneyline)}, spread ${game.odds?.spread || "unavailable"}, total ${game.odds?.total || "unavailable"}.`,
  ].join(" ");
}

function evidenceScore(game: SlateGame) {
  return (
    (game.odds ? 45 : 0) +
    (game.away.record && game.home.record ? 35 : 0) +
    (game.venue ? 20 : 0)
  );
}

export default function PointTakenDashboard() {
  const [slate, setSlate] = useState<SlateResponse | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [asking, setAsking] = useState(false);
  const [leagueFilter, setLeagueFilter] = useState<"ALL" | "NBA" | "MLB">("ALL");
  const [saved, setSaved] = useState<string[]>([]);
  const [onlySaved, setOnlySaved] = useState(false);

  async function refreshSlate() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/slate");
      const data = (await response.json()) as SlateResponse & { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not refresh the live slate.");
      setSlate(data);
      setSelectedId((current) => current || data.games[0]?.id || "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not refresh the live slate.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refreshSlate();
      try {
        const stored = JSON.parse(window.localStorage.getItem(BOARD_KEY) || "[]");
        if (Array.isArray(stored)) setSaved(stored.filter((id): id is string => typeof id === "string"));
      } catch {
        // Saving a personal board is optional.
      }
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  const selected = useMemo(
    () => slate?.games.find((game) => game.id === selectedId) || slate?.games[0] || null,
    [slate, selectedId],
  );

  const games = useMemo(
    () =>
      (slate?.games || []).filter(
        (game) =>
          (leagueFilter === "ALL" || game.league === leagueFilter) &&
          (!onlySaved || saved.includes(game.id)),
      ),
    [leagueFilter, onlySaved, saved, slate],
  );

  const savedGames = useMemo(
    () => (slate?.games || []).filter((game) => saved.includes(game.id)),
    [saved, slate],
  );

  function toggleSaved(gameId: string) {
    setSaved((current) => {
      const next = current.includes(gameId)
        ? current.filter((id) => id !== gameId)
        : [...current, gameId];
      try {
        window.localStorage.setItem(BOARD_KEY, JSON.stringify(next));
      } catch {
        // The live board still works when browser storage is disabled.
      }
      return next;
    });
  }

  async function askAnalyst(event: FormEvent) {
    event.preventDefault();
    if (!question.trim() || asking || !selected) return;

    setAsking(true);
    setAnswer("");
    try {
      const response = await fetch("/api/analyst", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, context: gameContext(selected) }),
      });
      const data = (await response.json()) as { answer?: string; error?: string };
      if (!response.ok || !data.answer) throw new Error(data.error || "No analyst response.");
      setAnswer(data.answer);
    } catch (cause) {
      setAnswer(cause instanceof Error ? cause.message : "The analyst is unavailable.");
    } finally {
      setAsking(false);
    }
  }

  const selectedScore = selected ? evidenceScore(selected) : 0;

  return (
    <main className="min-h-screen overflow-x-hidden bg-[#090d0b] text-[#f5f1e7]">
      <div className="pointer-events-none fixed inset-0 opacity-70 [background-image:linear-gradient(rgba(255,255,255,.025)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.025)_1px,transparent_1px)] [background-size:52px_52px]" />
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_72%_2%,rgba(201,245,107,.14),transparent_24%),radial-gradient(circle_at_5%_64%,rgba(255,113,62,.09),transparent_27%)]" />

      <div className="relative mx-auto max-w-[1580px] px-4 pb-10 pt-4 sm:px-6 lg:px-8">
        <header className="flex items-center justify-between border-b border-white/10 pb-4">
          <a href="#top" className="group flex items-center gap-3" aria-label="Point Taken home">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-[#c9f56b] text-sm font-black tracking-[-.08em] text-[#090d0b] shadow-[0_0_34px_rgba(201,245,107,.26)] transition group-hover:scale-105">
              PT
            </span>
            <span>
              <span className="block text-sm font-black tracking-[-.05em]">POINT TAKEN</span>
              <span className="block text-[9px] font-bold tracking-[.2em] text-[#9b9f94]">THE RESEARCH BOARD</span>
            </span>
          </a>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setOnlySaved((value) => !value)}
              className={`hidden border px-3 py-2 text-[10px] font-black tracking-[.14em] transition sm:block ${
                onlySaved
                  ? "border-[#c9f56b] bg-[#c9f56b] text-[#090d0b]"
                  : "border-white/15 text-[#c7c9c0] hover:border-[#c9f56b] hover:text-[#c9f56b]"
              }`}
            >
              RESEARCH BOARD · {saved.length}
            </button>
            <span className="hidden text-xs text-[#92968c] md:block">Numbers change. Receipts matter.</span>
            <span className="h-2 w-2 rounded-full bg-[#c9f56b] shadow-[0_0_15px_#c9f56b]" />
          </div>
        </header>

        <section id="top" className="grid gap-5 py-7 xl:grid-cols-[1fr_360px] xl:py-10">
          <div className="max-w-5xl">
            <p className="text-[10px] font-black tracking-[.22em] text-[#c9f56b]">LIVE SPORTS RESEARCH · MADE FOR DISCIPLINE</p>
            <h1 className="mt-3 text-[clamp(3.8rem,9vw,8.8rem)] font-black leading-[.77] tracking-[-.085em]">
              The game
              <br />
              <span className="text-[#c9f56b]">behind the number.</span>
            </h1>
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm leading-6 text-[#adb0a6]">
              <p className="max-w-xl">A live board for schedules, current market context, and the questions that keep a reaction from becoming a decision.</p>
              <button onClick={() => void refreshSlate()} disabled={loading} className="font-black text-[#f5f1e7] underline decoration-[#c9f56b] decoration-2 underline-offset-4 hover:text-[#c9f56b] disabled:opacity-50">
                {loading ? "Syncing the slate…" : "Refresh live board ↗"}
              </button>
            </div>
          </div>

          <aside className="border border-[#c9f56b]/40 bg-[#c9f56b] p-5 text-[#090d0b] shadow-[0_18px_70px_rgba(0,0,0,.24)]">
            <p className="text-[10px] font-black tracking-[.18em]">THE POINT TAKEN STANDARD</p>
            <p className="mt-4 max-w-xs text-2xl font-black leading-[.96] tracking-[-.055em]">No locks. No miracle claims. No pretending a price is a fact.</p>
            <div className="mt-7 grid grid-cols-3 border border-[#090d0b]/20">
              <HeroMetric label="ON BOARD" value={loading ? "—" : String(slate?.games.length || 0)} />
              <HeroMetric label="MARKET" value={slate?.oddsStatus === "connected" ? "LIVE" : "WAIT"} />
              <HeroMetric label="SAVED" value={String(saved.length)} />
            </div>
            <p className="mt-5 text-xs font-medium leading-5 text-[#24310e]">Point Taken is research, not a promise. Prices move; availability changes; your judgment stays yours.</p>
          </aside>
        </section>

        <section className="grid gap-5 xl:grid-cols-[280px_minmax(0,1fr)_390px]">
          <aside className="order-2 space-y-5 xl:order-1">
            <section className="border border-white/10 bg-[#0f1511]/90 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-black tracking-[.18em] text-[#c9f56b]">YOUR BOARD</p>
                  <p className="mt-2 text-sm leading-5 text-[#999d93]">The games you want to revisit. Stored only in this browser.</p>
                </div>
                <span className="grid h-8 min-w-8 place-items-center rounded-full border border-white/15 text-xs font-black">{saved.length}</span>
              </div>
              {savedGames.length > 0 ? (
                <div className="mt-5 space-y-2">
                  {savedGames.map((game) => (
                    <button
                      key={game.id}
                      onClick={() => {
                        setSelectedId(game.id);
                        setOnlySaved(false);
                        setAnswer("");
                      }}
                      className="group flex w-full items-center justify-between border border-white/10 px-3 py-3 text-left transition hover:border-[#c9f56b]"
                    >
                      <span>
                        <span className="block text-sm font-bold">{matchup(game)}</span>
                        <span className="mt-1 block text-[10px] text-[#8d9187]">{localTime(game.startTime)} · {game.league}</span>
                      </span>
                      <span className="text-[#c9f56b] transition group-hover:translate-x-0.5">↗</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mt-7 border-l-2 border-[#c9f56b] pl-3 text-sm leading-6 text-[#c6c8be]">Save a game from the live board. A short list beats a crowded one.</p>
              )}
            </section>

            <section className="border border-white/10 bg-[#0f1511]/90 p-5">
              <p className="text-[10px] font-black tracking-[.18em] text-[#c9f56b]">SOURCE HEALTH</p>
              <div className="mt-5 space-y-4">
                <SourceRow label="Schedule & scores" state="LIVE" detail="ESPN scoreboard" />
                <SourceRow label="Market snapshot" state={slate?.oddsStatus === "connected" ? "LIVE" : "OPTIONAL"} detail={slate?.oddsStatus === "connected" ? "Connected provider" : "Key not configured"} />
                <SourceRow label="AI research" state="ON DEMAND" detail="Gemini, when configured" />
              </div>
              <p className="mt-5 border-t border-white/10 pt-4 text-[11px] leading-5 text-[#777d72]">{slate?.sourceNote || "Loading live source status…"}</p>
            </section>
          </aside>

          <section className="order-1 border border-white/10 bg-[#0f1511]/90 xl:order-2">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 px-5 py-5 sm:px-6">
              <div>
                <p className="text-[10px] font-black tracking-[.2em] text-[#c9f56b]">THE LIVE BOARD</p>
                <p className="mt-2 text-sm text-[#969a90]">
                  {loading
                    ? "Reading the current slate…"
                    : slate
                      ? `${games.length} game${games.length === 1 ? "" : "s"} shown · refreshed ${new Date(slate.generatedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`
                      : "Live data unavailable"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <div className="flex border border-white/10 p-0.5">
                  {(["ALL", "NBA", "MLB"] as const).map((league) => (
                    <button key={league} onClick={() => setLeagueFilter(league)} className={`px-3 py-1.5 text-[10px] font-black tracking-[.12em] transition ${leagueFilter === league ? "bg-[#c9f56b] text-[#090d0b]" : "text-[#92968c] hover:text-[#f5f1e7]"}`}>
                      {league}
                    </button>
                  ))}
                </div>
                <button onClick={() => setOnlySaved((value) => !value)} className={`border px-3 py-1.5 text-[10px] font-black tracking-[.12em] transition sm:hidden ${onlySaved ? "border-[#c9f56b] bg-[#c9f56b] text-[#090d0b]" : "border-white/15 text-[#c7c9c0]"}`}>
                  SAVED · {saved.length}
                </button>
              </div>
            </div>

            {error && <p className="m-5 border border-orange-300/20 bg-orange-300/10 p-4 text-sm text-orange-100">{error}</p>}
            {!loading && !error && slate?.games.length === 0 && (
              <div className="px-6 py-16">
                <p className="text-3xl font-black tracking-[-.05em]">A quiet board.</p>
                <p className="mt-3 max-w-md text-sm leading-6 text-[#969a90]">There are no NBA or MLB games in the live schedule right now. The board will be here when the slate is.</p>
              </div>
            )}
            {!loading && !error && slate && slate.games.length > 0 && games.length === 0 && (
              <div className="px-6 py-16">
                <p className="text-xl font-bold">Nothing matches this filter.</p>
                <button onClick={() => { setOnlySaved(false); setLeagueFilter("ALL"); }} className="mt-3 text-sm font-black text-[#c9f56b] underline underline-offset-4">Show the full board</button>
              </div>
            )}

            <div className="divide-y divide-white/10">
              {games.map((game, index) => {
                const active = selected?.id === game.id;
                const isSaved = saved.includes(game.id);
                return (
                  <article key={game.id} className={`grid grid-cols-[1fr_auto] transition ${active ? "bg-[#c9f56b] text-[#090d0b]" : "hover:bg-white/[.035]"}`}>
                    <button onClick={() => { setSelectedId(game.id); setAnswer(""); }} className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-5 py-5 text-left sm:gap-5 sm:px-6">
                      <span className="w-8 text-[10px] font-black tracking-[.12em] opacity-70">{String(index + 1).padStart(2, "0")}</span>
                      <span className="min-w-0">
                        <span className="block truncate text-lg font-black tracking-[-.04em] sm:text-xl">{matchup(game)}</span>
                        <span className="mt-1 flex flex-wrap gap-x-2 text-[10px] font-bold tracking-[.1em] opacity-65"><span>{game.league}</span><span>·</span><span>{localTime(game.startTime)}</span><span>·</span><span className="truncate">{game.status}</span></span>
                      </span>
                      <span className="hidden text-right sm:block">
                        <span className="block text-xs font-black">{game.odds ? `${formatAmerican(game.odds.awayMoneyline)} / ${formatAmerican(game.odds.homeMoneyline)}` : "NO MARKET"}</span>
                        <span className="mt-1 block text-[9px] font-bold tracking-[.12em] opacity-60">{game.odds?.bookmaker || "MARKET PENDING"}</span>
                      </span>
                    </button>
                    <button aria-label={`${isSaved ? "Remove" : "Save"} ${matchup(game)}`} onClick={() => toggleSaved(game.id)} className="mr-4 grid h-9 w-9 self-center place-items-center rounded-full border border-current/20 text-lg transition hover:scale-105 sm:mr-6">
                      {isSaved ? "★" : "☆"}
                    </button>
                  </article>
                );
              })}
            </div>
          </section>

          <aside className="order-3 border border-white/10 bg-[#0f1511]/90 p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-black tracking-[.2em] text-[#c9f56b]">FOCUS READ</p>
                <p className="mt-2 text-sm text-[#969a90]">What is confirmed, and what still needs a receipt.</p>
              </div>
              {selected && <button onClick={() => toggleSaved(selected.id)} className="text-lg text-[#c9f56b]" aria-label={saved.includes(selected.id) ? "Remove selected game" : "Save selected game"}>{saved.includes(selected.id) ? "★" : "☆"}</button>}
            </div>

            {selected ? (
              <>
                <div className="mt-8 border-b border-white/10 pb-5">
                  <p className="text-3xl font-black leading-[.9] tracking-[-.065em]">{selected.away.abbreviation}<span className="mx-2 text-[#6d7268]">at</span>{selected.home.abbreviation}</p>
                  <p className="mt-3 text-xs leading-5 text-[#999d93]">{selected.venue || "Venue pending"}<br />{localTime(selected.startTime)} · {selected.status}</p>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-2">
                  {[
                    [selected.away.abbreviation, selected.odds?.awayMoneyline],
                    [selected.home.abbreviation, selected.odds?.homeMoneyline],
                  ].map(([team, line]) => (
                    <div key={String(team)} className="border border-white/10 bg-[#090d0b] p-4">
                      <p className="text-[10px] font-black tracking-[.14em] text-[#8f9389]">{team} ML</p>
                      <p className="mt-3 text-3xl font-black tracking-[-.06em]">{formatAmerican(line as number | undefined)}</p>
                      <p className="mt-1 text-[10px] font-bold text-[#8f9389]">{typeof line === "number" ? `${impliedProbability(line)}% IMPLIED` : "LINE UNAVAILABLE"}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-5">
                  <div className="flex items-baseline justify-between"><p className="text-[10px] font-black tracking-[.16em] text-[#c9f56b]">EVIDENCE QUALITY</p><p className="text-xs font-black">{selectedScore}/100</p></div>
                  <div className="mt-2 h-1.5 bg-white/10"><div className="h-full bg-[#c9f56b] transition-all duration-500" style={{ width: `${selectedScore}%` }} /></div>
                  <p className="mt-3 text-xs leading-5 text-[#aeb1a7]">This is coverage, not confidence: {selected.odds ? "market snapshot" : "no live market"}, {selected.away.record && selected.home.record ? "team records" : "records pending"}, and {selected.venue ? "venue details" : "venue pending"}.</p>
                </div>

                <div className="mt-5 border-l-2 border-[#c9f56b] bg-white/[.035] px-4 py-4">
                  <p className="text-[10px] font-black tracking-[.16em] text-[#c9f56b]">THE CLEAN READ</p>
                  <p className="mt-2 text-sm leading-6 text-[#d2d4ca]">{selected.odds ? `This board captured ${selected.odds.bookmaker || "a connected"} market snapshot. Treat it as a starting point, then check confirmed availability and the current price before acting.` : "The schedule is live, but there is no connected market snapshot. Do not fill the missing number with a guess."}</p>
                </div>
              </>
            ) : (
              <p className="mt-8 text-sm leading-6 text-[#999d93]">Choose a game from the live board to open its evidence card.</p>
            )}
          </aside>
        </section>

        <section className="mt-5 grid gap-5 xl:grid-cols-[.82fr_1.18fr]">
          <aside className="border border-white/10 bg-[#f5f1e7] p-5 text-[#090d0b] sm:p-6">
            <p className="text-[10px] font-black tracking-[.19em] text-[#517016]">MARKET DISCIPLINE</p>
            <p className="mt-4 max-w-lg text-3xl font-black leading-[.94] tracking-[-.06em]">The best edge is often knowing what you cannot know yet.</p>
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <div><span className="text-[10px] font-black tracking-[.12em] text-[#657054]">01</span><p className="mt-1 text-xs font-bold leading-5">Start with a verified price.</p></div>
              <div><span className="text-[10px] font-black tracking-[.12em] text-[#657054]">02</span><p className="mt-1 text-xs font-bold leading-5">Look for evidence, not narratives.</p></div>
              <div><span className="text-[10px] font-black tracking-[.12em] text-[#657054]">03</span><p className="mt-1 text-xs font-bold leading-5">Pass when the picture is incomplete.</p></div>
            </div>
          </aside>

          <section className="border border-white/10 bg-[#0f1511]/90 p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-black tracking-[.2em] text-[#c9f56b]">ASK THE ANALYST</p>
                <p className="mt-2 text-sm leading-5 text-[#999d93]">Pressure-test the selected game. It will name uncertainty instead of inventing certainty.</p>
              </div>
              <span className="grid h-9 w-9 place-items-center rounded-full border border-white/10 text-[#c9f56b]">✦</span>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              {starters.map((starter) => (
                <button key={starter} onClick={() => setQuestion(starter)} disabled={!selected} className="border border-white/10 px-3 py-2 text-[11px] text-[#c6c9bf] transition hover:border-[#c9f56b] hover:text-[#c9f56b] disabled:opacity-40">
                  {starter}
                </button>
              ))}
            </div>
            <form onSubmit={askAnalyst} className="mt-5 flex gap-2">
              <input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder={selected ? `Ask about ${matchup(selected)}…` : "Choose a game first"} disabled={!selected || asking} className="min-w-0 flex-1 bg-[#090d0b] px-4 py-3.5 text-sm outline-none ring-1 ring-white/10 placeholder:text-[#6e7369] focus:ring-[#c9f56b] disabled:opacity-50" />
              <button disabled={!selected || asking || !question.trim()} className="bg-[#c9f56b] px-5 text-[11px] font-black tracking-[.1em] text-[#090d0b] transition hover:bg-[#daf98d] disabled:opacity-40">{asking ? "READING" : "ASK"}</button>
            </form>
            {answer && <div className="mt-5 border-t border-white/10 pt-5 text-sm leading-7 text-[#d5d7cd]">{answer}</div>}
            <p className="mt-4 text-[11px] leading-5 text-[#777d72]">Requires a server-side Gemini key. Information only—never a guarantee, lock, or stake-size call.</p>
          </section>
        </section>

        <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5 text-[10px] font-bold tracking-[.12em] text-[#74796f]">
          <span>POINT TAKEN · BUILT BY JOEL PHILIP</span>
          <span>INFORMATION ONLY · IF BETTING STOPS BEING FUN, STEP AWAY.</span>
        </footer>
      </div>
    </main>
  );
}

function HeroMetric({ label, value }: { label: string; value: string }) {
  return <div className="border-r border-[#090d0b]/20 px-2 py-3 text-center last:border-r-0"><p className="text-[8px] font-black tracking-[.14em] text-[#41560f]">{label}</p><p className="mt-1 text-sm font-black">{value}</p></div>;
}

function SourceRow({ label, state, detail }: { label: string; state: string; detail: string }) {
  return <div className="flex items-start gap-3"><span className={`mt-1.5 h-1.5 w-1.5 rounded-full ${state === "LIVE" ? "bg-[#c9f56b] shadow-[0_0_9px_#c9f56b]" : "bg-[#757a70]"}`} /><p className="min-w-0 text-xs leading-5"><span className="block font-bold text-[#d4d6cc]">{label} <span className="ml-1 text-[9px] tracking-[.12em] text-[#c9f56b]">{state}</span></span><span className="block text-[#777d72]">{detail}</span></p></div>;
}

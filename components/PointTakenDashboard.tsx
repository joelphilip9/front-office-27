"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { formatAmerican, impliedProbability, type SlateGame, type SlateResponse } from "@/lib/sports";

function timeOfGame(value: string) {
  return new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(new Date(value));
}

function gameContext(game: SlateGame | null) {
  if (!game) return "No game is selected.";
  return `${game.league}: ${game.away.name} (${game.away.record || "record unavailable"}) at ${game.home.name} (${game.home.record || "record unavailable"}). ${game.status}. Venue: ${game.venue || "unavailable"}. Market: away ML ${formatAmerican(game.odds?.awayMoneyline)}, home ML ${formatAmerican(game.odds?.homeMoneyline)}, spread ${game.odds?.spread || "unavailable"}, total ${game.odds?.total || "unavailable"}.`;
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
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [boardOnly, setBoardOnly] = useState(false);

  async function refreshSlate() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/slate");
      const data = await response.json() as SlateResponse & { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not refresh the slate.");
      setSlate(data); setSelectedId((current) => current || data.games[0]?.id || "");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not refresh the slate."); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => { void refreshSlate(); }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try { setWatchlist(JSON.parse(window.localStorage.getItem("point-taken-board") || "[]")); } catch { /* Local board is optional. */ }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  const selected = useMemo(() => slate?.games.find((game) => game.id === selectedId) || slate?.games[0] || null, [slate, selectedId]);
  const visibleGames = useMemo(() => (slate?.games || []).filter((game) => (leagueFilter === "ALL" || game.league === leagueFilter) && (!boardOnly || watchlist.includes(game.id))), [slate, leagueFilter, boardOnly, watchlist]);
  const savedGames = useMemo(() => (slate?.games || []).filter((game) => watchlist.includes(game.id)), [slate, watchlist]);

  function toggleBoard(gameId: string) {
    setWatchlist((current) => {
      const next = current.includes(gameId) ? current.filter((id) => id !== gameId) : [...current, gameId];
      try { window.localStorage.setItem("point-taken-board", JSON.stringify(next)); } catch { /* Local board is optional. */ }
      return next;
    });
  }

  async function askAnalyst(event: FormEvent) {
    event.preventDefault();
    if (!question.trim() || asking) return;
    setAsking(true); setAnswer("");
    try {
      const response = await fetch("/api/analyst", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question, context: gameContext(selected) }) });
      const data = await response.json() as { answer?: string; error?: string };
      if (!response.ok || !data.answer) throw new Error(data.error || "No analyst response.");
      setAnswer(data.answer);
    } catch (cause) { setAnswer(cause instanceof Error ? cause.message : "The analyst is unavailable."); }
    finally { setAsking(false); }
  }

  return <main className="min-h-screen bg-[#0b0f0d] text-[#f4f2ea]">
    <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_72%_0%,rgba(184,230,99,.1),transparent_28%),radial-gradient(circle_at_0%_70%,rgba(255,115,60,.07),transparent_26%)]" />
    <div className="relative mx-auto max-w-[1440px] px-5 pb-10 pt-5 lg:px-8">
      <header className="flex items-center justify-between border-b border-white/10 pb-5"><a href="#top" className="flex items-center gap-3"><span className="grid h-9 w-9 rounded-full bg-[#c9f56b] font-black text-[#0b0f0d] shadow-[0_0_30px_rgba(201,245,107,.25)] place-items-center">PT</span><span><span className="block text-sm font-black tracking-tight">POINT TAKEN</span><span className="block text-[10px] font-bold tracking-[.16em] text-[#9c9e95]">SPORTS INTELLIGENCE</span></span></a><div className="flex items-center gap-3"><button onClick={() => setBoardOnly((value) => !value)} className={`border px-3 py-2 text-[10px] font-black tracking-[.12em] transition ${boardOnly ? "border-[#c9f56b] bg-[#c9f56b] text-[#0b0f0d]" : "border-white/15 text-[#bfc0b8] hover:border-[#c9f56b]"}`}>MY BOARD · {watchlist.length}</button><span className="hidden text-xs text-[#9c9e95] sm:inline">Read the market. Keep your head.</span><span className="h-2 w-2 rounded-full bg-[#c9f56b] shadow-[0_0_14px_#c9f56b]" /></div></header>
      <section id="top" className="grid gap-5 py-7 lg:grid-cols-[1fr_330px]">
        <div><p className="text-xs font-bold tracking-[.18em] text-[#c9f56b]">THE DAILY BOARD</p><h1 className="mt-2 max-w-3xl text-5xl font-black leading-[.9] tracking-[-.065em] sm:text-7xl">See the game<br /><span className="text-[#c9f56b]">before the number.</span></h1><p className="mt-5 max-w-xl text-sm leading-6 text-[#acada5]">Point Taken turns today’s slate into a cleaner decision: schedule, market context, and an analyst that admits what it does not know.</p></div>
        <aside className="border border-white/10 bg-white/[.035] p-5"><p className="text-[10px] font-bold tracking-[.16em] text-[#92948c]">YOUR DECISION STANDARD</p><p className="mt-3 text-lg font-bold leading-6">No locks. No fake certainty. No chasing.</p><div className="mt-5 grid grid-cols-3 gap-px bg-white/10 text-center"><Stat label="SLATE" value={loading ? "—" : String(slate?.games.length || 0)} /><Stat label="MARKETS" value={slate?.oddsStatus === "connected" ? "LIVE" : "—"} /><Stat label="BOARD" value={String(watchlist.length)} /></div><p className="mt-4 text-xs leading-5 text-[#92948c]">Markets move. Players sit. Every view is research—not a promise or a bet recommendation.</p></aside>
      </section>
      <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="border border-white/10 bg-[#111713]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4"><div><p className="text-xs font-black tracking-[.15em] text-[#c9f56b]">TODAY&apos;S SLATE</p><p className="mt-1 text-xs text-[#92948c]">{loading ? "Syncing live schedules…" : slate ? `${visibleGames.length} shown · refreshed ${new Date(slate.generatedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "Live data unavailable"}</p></div><div className="flex items-center gap-2"><div className="flex border border-white/10 p-0.5">{(["ALL", "NBA", "MLB"] as const).map((league) => <button key={league} onClick={() => setLeagueFilter(league)} className={`px-2 py-1 text-[10px] font-black transition ${leagueFilter === league ? "bg-[#c9f56b] text-[#0b0f0d]" : "text-[#92948c]"}`}>{league}</button>)}</div><button onClick={() => void refreshSlate()} disabled={loading} className="border border-white/15 px-3 py-2 text-xs font-bold transition hover:border-[#c9f56b] hover:text-[#c9f56b] disabled:opacity-40">{loading ? "SYNCING" : "REFRESH"}</button></div></div>
          {error && <p className="m-5 border border-orange-300/20 bg-orange-300/10 p-4 text-sm text-orange-100">{error}</p>}
          {!loading && !error && slate?.games.length === 0 && <div className="p-10"><p className="text-xl font-bold">Nothing on the board right now.</p><p className="mt-2 text-sm text-[#92948c]">The live schedule is clear for NBA and MLB today. Come back when there&apos;s a slate to read.</p></div>}
          <div className="divide-y divide-white/10">{visibleGames.map((game) => <div key={game.id} className={`grid grid-cols-[auto_1fr_auto_auto] items-center gap-3 px-5 py-4 transition ${selected?.id === game.id ? "bg-[#c9f56b] text-[#0b0f0d]" : "hover:bg-white/[.035]"}`}><button onClick={() => { setSelectedId(game.id); setAnswer(""); }} className="contents text-left"><span className="text-[10px] font-black tracking-[.13em]">{game.league}<br /><span className="font-medium opacity-65">{timeOfGame(game.startTime)}</span></span><span><span className="block text-sm font-bold">{game.away.abbreviation} <span className="opacity-45">at</span> {game.home.abbreviation}</span><span className="mt-1 block text-xs opacity-65">{game.status}</span></span><span className="text-right text-xs font-bold">{game.odds ? `${formatAmerican(game.odds.awayMoneyline)} / ${formatAmerican(game.odds.homeMoneyline)}` : "MARKET PENDING"}</span></button><button aria-label={`${watchlist.includes(game.id) ? "Remove" : "Save"} ${game.away.name} at ${game.home.name}`} onClick={() => toggleBoard(game.id)} className={`grid h-8 w-8 place-items-center rounded-full border text-sm transition ${watchlist.includes(game.id) ? "border-current bg-current text-[#0b0f0d]" : "border-current/25 hover:border-current"}`}>{watchlist.includes(game.id) ? "★" : "☆"}</button></div>)}</div>
        </div>
        <aside className="border border-white/10 bg-[#111713] p-5"><p className="text-[10px] font-black tracking-[.16em] text-[#c9f56b]">GAME READ</p>{selected ? <><div className="mt-5 flex items-start justify-between gap-3"><div><p className="text-2xl font-black tracking-tight">{selected.away.abbreviation} <span className="text-[#777a72]">at</span> {selected.home.abbreviation}</p><p className="mt-1 text-xs text-[#92948c]">{selected.venue || "Venue pending"} · {timeOfGame(selected.startTime)}</p></div><button onClick={() => toggleBoard(selected.id)} className="border border-white/15 px-3 py-2 text-[10px] font-black tracking-[.12em] hover:border-[#c9f56b]">{watchlist.includes(selected.id) ? "SAVED ★" : "SAVE TO BOARD"}</button></div><div className="mt-5 grid grid-cols-2 gap-px bg-white/10">{[[selected.away.abbreviation, selected.odds?.awayMoneyline], [selected.home.abbreviation, selected.odds?.homeMoneyline]].map(([team, line]) => <div key={String(team)} className="bg-[#0b0f0d] p-3"><p className="text-[10px] font-bold text-[#92948c]">{team} ML</p><p className="mt-1 text-xl font-black">{formatAmerican(line as number | undefined)}</p><p className="text-[10px] text-[#92948c]">{typeof line === "number" ? `${impliedProbability(line)}% implied` : "No live line"}</p></div>)}</div><div className="mt-4 grid grid-cols-3 gap-px bg-white/10">{[["MARKET", selected.odds ? "READY" : "WAIT"], ["SCHEDULE", "LIVE"], ["CONTEXT", selected.away.record && selected.home.record ? "PARTIAL" : "WAIT"]].map(([label, value]) => <div key={label} className="bg-white/[.035] px-2 py-2 text-center"><p className="text-[9px] font-bold tracking-[.12em] text-[#777a72]">{label}</p><p className="mt-1 text-[10px] font-black text-[#c9f56b]">{value}</p></div>)}</div><div className="mt-4 border-l-2 border-[#c9f56b] bg-white/[.03] p-3"><p className="text-[10px] font-black tracking-[.13em] text-[#c9f56b]">WHAT THE BOARD SAYS</p><p className="mt-2 text-sm leading-6 text-[#c8c9c1]">{selected.odds ? `Best available snapshot from ${selected.odds.bookmaker || "the connected market"}. Compare it with confirmed availability and your own projection before deciding.` : "Live market odds are not connected yet. A real read starts with a current line—not a guessed number."}</p></div></> : <p className="mt-5 text-sm text-[#92948c]">Choose a game to inspect its market context.</p>}</aside>
      </section>
      <section className="mt-5 grid gap-5 lg:grid-cols-[.78fr_1.22fr]"><div className="border border-white/10 bg-[#111713] p-5"><p className="text-[10px] font-black tracking-[.16em] text-[#c9f56b]">YOUR BOARD</p>{savedGames.length ? <div className="mt-3 space-y-2">{savedGames.map((game) => <button key={game.id} onClick={() => { setSelectedId(game.id); setBoardOnly(false); }} className="flex w-full items-center justify-between border border-white/10 px-3 py-2 text-left transition hover:border-[#c9f56b]"><span><span className="block text-sm font-bold">{game.away.abbreviation} at {game.home.abbreviation}</span><span className="text-[10px] text-[#92948c]">{timeOfGame(game.startTime)} · {game.league}</span></span><span className="text-[#c9f56b]">↗</span></button>)}</div> : <><p className="mt-3 text-lg font-bold">Start with a short list.</p><p className="mt-2 text-sm leading-6 text-[#92948c]">Save games worth revisiting. Your board stays in this browser—private by default.</p></>}<div className="mt-5 border-t border-white/10 pt-4"><p className="text-[10px] font-black tracking-[.16em] text-[#c9f56b]">DATA CONNECTION</p><p className="mt-2 text-sm leading-6 text-[#92948c]">{slate?.oddsStatus === "connected" ? "Markets are connected. Recheck prices before any decision." : "ESPN schedule is live. Add a free-tier odds provider key for live market context."}</p></div><p className="mt-5 text-[11px] text-[#777a72]">{slate?.sourceNote}</p></div>
        <div className="border border-white/10 bg-[#111713] p-5"><div className="flex items-center justify-between gap-4"><div><p className="text-[10px] font-black tracking-[.16em] text-[#c9f56b]">ASK THE ANALYST</p><p className="mt-1 text-sm text-[#92948c]">Questions grounded in the game you selected.</p></div><span className="text-2xl">✦</span></div><div className="mt-4 flex flex-wrap gap-2">{["What is the market pricing in?", "What evidence is missing?", "What could change this read?"].map((prompt) => <button key={prompt} onClick={() => setQuestion(prompt)} disabled={!selected} className="border border-white/10 px-2 py-1.5 text-[11px] text-[#bfc0b8] transition hover:border-[#c9f56b] hover:text-[#c9f56b] disabled:opacity-40">{prompt}</button>)}</div><form onSubmit={askAnalyst} className="mt-4 flex gap-2"><input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder={selected ? `What matters in ${selected.away.abbreviation} at ${selected.home.abbreviation}?` : "Choose a game first"} disabled={!selected || asking} className="min-w-0 flex-1 bg-[#0b0f0d] px-3 py-3 text-sm outline-none ring-1 ring-white/10 placeholder:text-[#6f726a] focus:ring-[#c9f56b] disabled:opacity-50" /><button disabled={!selected || asking || !question.trim()} className="bg-[#c9f56b] px-4 text-xs font-black text-[#0b0f0d] disabled:opacity-40">{asking ? "READING" : "ASK"}</button></form>{answer && <div className="mt-4 border-t border-white/10 pt-4 text-sm leading-6 text-[#d9dad2]">{answer}</div>}<p className="mt-3 text-[11px] leading-5 text-[#777a72]">Requires a server-side Gemini key. The analyst never makes guarantees or stake-size calls.</p></div></section>
      <footer className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5 text-[11px] text-[#777a72]"><span>POINT TAKEN · BUILT BY JOEL PHILIP</span><span>Information only · If betting stops being fun, step away.</span></footer>
    </div>
  </main>;
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="bg-[#0b0f0d] px-2 py-2"><p className="text-[9px] font-bold tracking-[.12em] text-[#777a72]">{label}</p><p className="mt-1 text-sm font-black text-[#c9f56b]">{value}</p></div>;
}

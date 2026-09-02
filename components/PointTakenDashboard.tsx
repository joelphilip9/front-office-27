"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { formatAmerican, formatSpread, impliedProbability, LEAGUE_META, type GameDetail, type League, type SlateGame, type SlateResponse, type Sport } from "@/lib/sports";

const BOARD_KEY = "point-taken-research-board";
const NOTES_KEY = "point-taken-game-notes";
type Filter = "ALL" | League | Sport | "LIVE";
type DetailTab = "snapshot" | "live" | "notes";
const SPORTS: Sport[] = ["BASKETBALL", "FOOTBALL", "BASEBALL", "HOCKEY", "SOCCER"];
const LEAGUES: League[] = ["NBA", "WNBA", "NFL", "NCAAF", "MLB", "NHL", "MLS", "EPL"];

function dateKey(offset: number) {
  const value = new Date();
  value.setDate(value.getDate() + offset);
  return `${value.getFullYear()}${String(value.getMonth() + 1).padStart(2, "0")}${String(value.getDate()).padStart(2, "0")}`;
}

function dayLabel(offset: number) {
  if (offset === 0) return "TODAY";
  if (offset === -1) return "YESTERDAY";
  if (offset === 1) return "TOMORROW";
  return new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric" }).format(new Date(Date.now() + offset * 86_400_000)).toUpperCase();
}

function localTime(value: string) {
  return new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(new Date(value));
}

function matchup(game: SlateGame) { return `${game.away.abbreviation} @ ${game.home.abbreviation}`; }

function contextFor(game: SlateGame | null, detail: GameDetail | null) {
  if (!game) return "No game selected.";
  return [`${game.league}: ${game.away.name} (${game.away.record || "record unavailable"}) at ${game.home.name} (${game.home.record || "record unavailable"}).`, `State: ${game.status}. Venue: ${game.venue || "unavailable"}. Broadcast: ${game.broadcast || "unavailable"}.`, `Market snapshot: away ML ${formatAmerican(game.odds?.awayMoneyline)}, home ML ${formatAmerican(game.odds?.homeMoneyline)}, spread ${game.odds?.spread || "unavailable"}, total ${game.odds?.total || "unavailable"}.`, detail?.leaders.length ? `Live leaders: ${detail.leaders.map((leader) => `${leader.athlete} ${leader.value}`).join("; ")}.` : "No live leader data available."].join(" ");
}

function statusTone(game: SlateGame) {
  if (game.state === "in") return "bg-[#f36d43] text-white shadow-[0_0_16px_rgba(243,109,67,.4)]";
  if (game.state === "post") return "bg-white/10 text-[#b8bbb1]";
  return "bg-[#c9f56b] text-[#10150f]";
}

export default function PointTakenDashboard() {
  const [slate, setSlate] = useState<SlateResponse | null>(null);
  const [offset, setOffset] = useState(0);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [detail, setDetail] = useState<GameDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [tab, setTab] = useState<DetailTab>("snapshot");
  const [saved, setSaved] = useState<string[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [asking, setAsking] = useState(false);

  const refreshSlate = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch(`/api/slate?date=${dateKey(offset)}`);
      const data = await response.json() as SlateResponse & { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not refresh the live board.");
      setSlate(data); setSelectedId((current) => data.games.some((game) => game.id === current) ? current : data.games[0]?.id || ""); setLastRefresh(new Date());
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not refresh the live board."); }
    finally { setLoading(false); }
  }, [offset]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refreshSlate();
      try { const value = JSON.parse(window.localStorage.getItem(BOARD_KEY) || "[]"); if (Array.isArray(value)) setSaved(value.filter((item): item is string => typeof item === "string")); } catch { /* Optional storage. */ }
      try { const value = JSON.parse(window.localStorage.getItem(NOTES_KEY) || "{}"); if (value && typeof value === "object") setNotes(value as Record<string, string>); } catch { /* Optional storage. */ }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refreshSlate]);

  const selected = useMemo(() => slate?.games.find((game) => game.id === selectedId) || slate?.games[0] || null, [selectedId, slate]);
  const games = useMemo(() => (slate?.games || []).filter((game) => (filter === "ALL" || filter === game.league || filter === game.sport || (filter === "LIVE" && game.state === "in")) && `${game.home.name} ${game.away.name} ${game.home.abbreviation} ${game.away.abbreviation}`.toLowerCase().includes(query.toLowerCase().trim())), [filter, query, slate]);
  const liveGames = useMemo(() => (slate?.games || []).filter((game) => game.state === "in"), [slate]);
  const researchQueue = useMemo(() => (slate?.games || []).filter((game) => game.state === "pre" && game.model).sort((left, right) => (right.model?.score || 0) - (left.model?.score || 0)).slice(0, 5), [slate]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      if (!selected) { setDetail(null); setDetailLoading(false); return; }
      setDetailLoading(true); setDetailError("");
      try {
        const response = await fetch(`/api/game?league=${selected.league}&eventId=${selected.eventId}`, { signal: controller.signal });
        const data = await response.json() as GameDetail & { error?: string };
        if (!response.ok) throw new Error(data.error || "Detail unavailable");
        setDetail(data);
      } catch (cause) { if (!controller.signal.aborted) { setDetail(null); setDetailError(cause instanceof Error ? cause.message : "Detail unavailable"); } }
      finally { if (!controller.signal.aborted) setDetailLoading(false); }
    }, 0);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [selected]);

  function toggleSaved(id: string) {
    setSaved((current) => { const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id]; try { window.localStorage.setItem(BOARD_KEY, JSON.stringify(next)); } catch { /* Optional storage. */ } return next; });
  }

  function updateNote(value: string) {
    if (!selected) return;
    setNotes((current) => { const next = { ...current, [selected.id]: value }; try { window.localStorage.setItem(NOTES_KEY, JSON.stringify(next)); } catch { /* Optional storage. */ } return next; });
  }

  async function askAnalyst(event: FormEvent) {
    event.preventDefault(); if (!selected || !question.trim() || asking) return;
    setAsking(true); setAnswer("");
    try {
      const response = await fetch("/api/analyst", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question, context: contextFor(selected, detail) }) });
      const data = await response.json() as { answer?: string; error?: string };
      if (!response.ok || !data.answer) throw new Error(data.error || "No analyst response.");
      setAnswer(data.answer);
    } catch (cause) { setAnswer(cause instanceof Error ? cause.message : "The analyst is unavailable."); }
    finally { setAsking(false); }
  }

  return <main className="min-h-screen bg-[#0a0d0b] text-[#f3f4ef] selection:bg-[#d6ff75] selection:text-[#0a0d0b]">
    <div className="pointer-events-none fixed inset-0 opacity-50 [background-image:linear-gradient(rgba(255,255,255,.025)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.025)_1px,transparent_1px)] [background-size:46px_46px]" />
    <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_82%_-8%,rgba(197,242,101,.16),transparent_26%),radial-gradient(circle_at_0%_70%,rgba(239,109,67,.1),transparent_27%)]" />
    <div className="relative mx-auto max-w-[1600px] px-4 py-4 sm:px-6 lg:px-8">
      <header className="flex items-center justify-between border-b border-white/10 pb-4">
        <a href="#board" className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-full bg-[#d6ff75] text-sm font-black tracking-[-.08em] text-[#0a0d0b] shadow-[0_0_34px_rgba(214,255,117,.22)]">PT</span><span><span className="block text-sm font-black tracking-[-.05em]">POINT TAKEN</span><span className="block text-[9px] font-bold tracking-[.2em] text-[#8e9588]">LIVE RESEARCH DESK</span></span></a>
        <div className="flex items-center gap-3"><span className="hidden text-xs text-[#93998f] sm:block">Data first. Hype never.</span><button onClick={() => void refreshSlate()} className="border border-white/15 px-3 py-2 text-[10px] font-black tracking-[.13em] text-[#e7eadf] transition hover:border-[#d6ff75] hover:text-[#d6ff75] disabled:opacity-50" disabled={loading}>{loading ? "SYNCING" : "REFRESH"}</button></div>
      </header>

      <section className="grid gap-5 py-7 xl:grid-cols-[1fr_360px] xl:py-9">
        <div><p className="text-[10px] font-black tracking-[.22em] text-[#d6ff75]">MULTI-SPORT RESEARCH ENGINE</p><h1 className="mt-3 max-w-5xl text-[clamp(3.5rem,8vw,8.4rem)] font-black leading-[.77] tracking-[-.09em]">Read the board.<br /><span className="text-[#d6ff75]">Keep the receipt.</span></h1><p className="mt-6 max-w-xl text-sm leading-6 text-[#aeb5ab]">One live desk for basketball, football, baseball, hockey, and soccer. Every model read carries its evidence grade and calls out the data it does not have.</p></div>
        <aside className="border border-[#d6ff75]/35 bg-[#d6ff75] p-5 text-[#0a0d0b]"><p className="text-[10px] font-black tracking-[.18em]">DESK STATUS</p><div className="mt-5 grid grid-cols-3 border border-[#0a0d0b]/20"><Metric label="GAMES" value={loading ? "—" : String(slate?.games.length || 0)} /><Metric label="LIVE" value={String(liveGames.length)} /><Metric label="LEAGUES" value={String(slate?.coverage.filter((item) => item.games > 0).length || 0)} /></div><p className="mt-5 text-lg font-black leading-5 tracking-[-.04em]">Research first. No locks, guarantees, or manufactured &ldquo;easy&rdquo; plays.</p><p className="mt-4 text-xs leading-5 text-[#334212]">{lastRefresh ? `Last sync ${lastRefresh.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "Connecting to live sources…"}</p></aside>
      </section>

      <section id="board" className="grid gap-5 xl:grid-cols-[minmax(0,1.08fr)_minmax(390px,.92fr)]">
        <section className="border border-white/10 bg-[#101511]/95">
          <div className="border-b border-white/10 px-5 py-5 sm:px-6"><div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-[10px] font-black tracking-[.2em] text-[#d6ff75]">THE BOARD</p><p className="mt-2 text-sm text-[#949b92]">{slate ? `${games.length} matchup${games.length === 1 ? "" : "s"} · ${dayLabel(offset)}` : "Loading current board…"}</p></div><div className="flex items-center gap-2"><button onClick={() => setOffset((value) => Math.max(-7, value - 1))} className="grid h-8 w-8 place-items-center border border-white/10 text-[#c9cec3] hover:border-[#d6ff75]">←</button><span className="min-w-24 text-center text-[10px] font-black tracking-[.13em] text-[#d6ff75]">{dayLabel(offset)}</span><button onClick={() => setOffset((value) => Math.min(7, value + 1))} className="grid h-8 w-8 place-items-center border border-white/10 text-[#c9cec3] hover:border-[#d6ff75]">→</button></div></div>
            <div className="mt-5 space-y-2"><div className="flex flex-wrap border border-white/10 p-0.5">{(["ALL", "LIVE", ...SPORTS] as const).map((item) => <button key={item} onClick={() => setFilter(item)} className={`px-3 py-1.5 text-[10px] font-black tracking-[.12em] transition ${filter === item ? "bg-[#d6ff75] text-[#0a0d0b]" : "text-[#8f968c] hover:text-white"}`}>{item === "ALL" || item === "LIVE" ? item : item.slice(0, 4)}</button>)}</div><div className="flex flex-col gap-3 sm:flex-row"><div className="flex flex-wrap gap-1">{LEAGUES.map((item) => <button key={item} onClick={() => setFilter(item)} className={`border px-2.5 py-1.5 text-[9px] font-black tracking-[.1em] transition ${filter === item ? "border-[#d6ff75] text-[#d6ff75]" : "border-white/10 text-[#7f877d] hover:border-white/30 hover:text-white"}`}>{LEAGUE_META[item].shortLabel}</button>)}</div><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search a team" className="min-w-0 flex-1 bg-[#0a0d0b] px-3 py-2 text-sm outline-none ring-1 ring-white/10 placeholder:text-[#687067] focus:ring-[#d6ff75]" /></div></div></div>
          {error && <p className="m-5 border border-orange-300/25 bg-orange-300/10 p-4 text-sm text-orange-100">{error}</p>}
          {!loading && !error && games.length === 0 && <div className="px-6 py-16"><p className="text-3xl font-black tracking-[-.06em]">Nothing on this board.</p><p className="mt-3 max-w-md text-sm leading-6 text-[#9ba298]">Try another day or remove the active filter. Coverage includes NBA, WNBA, MLB, NFL, college football, NHL, MLS, and Premier League schedules when they are in season.</p></div>}
          <div className="divide-y divide-white/10">{games.map((game) => { const active = selected?.id === game.id; const isSaved = saved.includes(game.id); return <article key={game.id} className={`grid grid-cols-[1fr_auto] transition ${active ? "bg-white/[.055]" : "hover:bg-white/[.025]"}`}><button onClick={() => { setSelectedId(game.id); setTab("snapshot"); setAnswer(""); }} className="min-w-0 px-5 py-5 text-left sm:px-6"><div className="flex items-start gap-3"><span className={`mt-0.5 rounded-full px-2 py-1 text-[9px] font-black tracking-[.12em] ${statusTone(game)}`}>{game.state === "in" ? "LIVE" : game.state === "post" ? "FINAL" : game.league}</span><span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-3"><span className="truncate text-lg font-black tracking-[-.045em]">{matchup(game)}</span><span className="hidden text-xs font-bold text-[#c3c8bd] sm:block">{game.state === "in" || game.state === "post" ? `${game.away.score ?? "—"} – ${game.home.score ?? "—"}` : localTime(game.startTime)}</span></span><span className="mt-2 flex flex-wrap gap-x-2 text-[10px] font-bold tracking-[.1em] text-[#899087]"><span>{game.away.record || "RECORD PENDING"}</span><span>·</span><span>{game.home.record || "RECORD PENDING"}</span><span>·</span><span>{game.status}</span></span><span className="mt-3 flex flex-wrap gap-2 text-[10px] text-[#aeb5aa]"><span className="border border-white/10 px-2 py-1">ML {game.odds ? `${formatAmerican(game.odds.awayMoneyline)} / ${formatAmerican(game.odds.homeMoneyline)}` : "WAITING"}</span><span className="border border-white/10 px-2 py-1">{game.odds?.spread || "SPREAD —"}</span><span className="border border-white/10 px-2 py-1">{game.odds?.total || "TOTAL —"}</span></span></span></div></button><button aria-label={`${isSaved ? "Remove" : "Save"} ${matchup(game)}`} onClick={() => toggleSaved(game.id)} className={`mr-4 grid h-9 w-9 self-center place-items-center rounded-full border text-lg transition sm:mr-6 ${isSaved ? "border-[#d6ff75] bg-[#d6ff75] text-[#0a0d0b]" : "border-white/15 text-[#d6ff75] hover:border-[#d6ff75]"}`}>{isSaved ? "★" : "☆"}</button></article>; })}</div>
        </section>

        <aside className="border border-white/10 bg-[#101511]/95">
          {selected ? <><div className="border-b border-white/10 p-5 sm:p-6"><div className="flex items-start justify-between gap-4"><div><p className="text-[10px] font-black tracking-[.2em] text-[#d6ff75]">MATCHUP WORKSPACE</p><h2 className="mt-3 text-3xl font-black tracking-[-.07em]">{matchup(selected)}</h2><p className="mt-2 text-xs leading-5 text-[#969d93]">{selected.venue || "Venue pending"}{selected.broadcast ? ` · ${selected.broadcast}` : ""}</p></div><button onClick={() => toggleSaved(selected.id)} className="grid h-9 w-9 place-items-center rounded-full border border-[#d6ff75] text-[#d6ff75]">{saved.includes(selected.id) ? "★" : "☆"}</button></div><div className="mt-5 grid grid-cols-2 gap-2"><TeamScore team={selected.away} label="AWAY" state={selected.state} /><TeamScore team={selected.home} label="HOME" state={selected.state} /></div></div>
            <div className="flex border-b border-white/10 px-5 sm:px-6">{(["snapshot", "live", "notes"] as DetailTab[]).map((item) => <button key={item} onClick={() => setTab(item)} className={`border-b-2 px-3 py-4 text-[10px] font-black tracking-[.14em] transition ${tab === item ? "border-[#d6ff75] text-[#d6ff75]" : "border-transparent text-[#788076] hover:text-white"}`}>{item === "snapshot" ? "MARKET" : item === "live" ? "LIVE DATA" : "NOTES"}</button>)}</div>
            <div className="p-5 sm:p-6">{tab === "snapshot" && <><ModelRead game={selected} /><div className="mt-7"><MarketView game={selected} oddsStatus={slate?.oddsStatus} /></div></>} {tab === "live" && <LiveView detail={detail} loading={detailLoading} error={detailError} />} {tab === "notes" && <NotesView value={notes[selected.id] || ""} onChange={updateNote} game={selected} />}</div>
            <div className="border-t border-white/10 p-5 sm:p-6"><div className="flex items-start justify-between gap-4"><div><p className="text-[10px] font-black tracking-[.18em] text-[#d6ff75]">ASK THE RESEARCH DESK</p><p className="mt-1 text-xs leading-5 text-[#8f978d]">It will work from the selected live context and name uncertainty.</p></div><span className="text-xl text-[#d6ff75]">✦</span></div><div className="mt-4 flex flex-wrap gap-2">{["What is confirmed here?", "What is still missing?", "What could change this game?"].map((prompt) => <button key={prompt} onClick={() => setQuestion(prompt)} className="border border-white/10 px-2.5 py-2 text-[10px] text-[#b4baaf] transition hover:border-[#d6ff75] hover:text-[#d6ff75]">{prompt}</button>)}</div><form onSubmit={askAnalyst} className="mt-4 flex gap-2"><input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask a specific game question" disabled={asking} className="min-w-0 flex-1 bg-[#0a0d0b] px-3 py-3 text-sm outline-none ring-1 ring-white/10 placeholder:text-[#657064] focus:ring-[#d6ff75]" /><button disabled={!question.trim() || asking} className="bg-[#d6ff75] px-4 text-[10px] font-black tracking-[.12em] text-[#0a0d0b] disabled:opacity-40">{asking ? "READING" : "ASK"}</button></form>{answer && <div className="mt-4 border-l-2 border-[#d6ff75] bg-white/[.035] p-4 text-sm leading-6 text-[#d9ddd2]">{answer}</div>}<p className="mt-3 text-[10px] leading-5 text-[#71796f]">Gemini is optional and server-side. Point Taken does not give guarantees, locks, or stake sizes.</p></div></> : <div className="p-8 text-sm text-[#949b91]">Choose a matchup from the board to begin.</div>}
        </aside>
      </section>

      <section className="mt-6 border border-white/10 bg-[#101511]/95 p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-[10px] font-black tracking-[.2em] text-[#d6ff75]">RESEARCH QUEUE</p><h2 className="mt-2 text-2xl font-black tracking-[-.06em]">Best-covered upcoming matchups</h2></div><p className="max-w-md text-xs leading-5 text-[#8e968b]">Sorted by evidence coverage, not by a promise of an outcome. Use it to see where the current model has the most verified inputs.</p></div>
        <div className="mt-5 grid gap-2 md:grid-cols-2 xl:grid-cols-5">{researchQueue.length ? researchQueue.map((game) => <button key={game.id} onClick={() => { setSelectedId(game.id); setTab("snapshot"); }} className="border border-white/10 bg-[#0a0d0b] p-3 text-left transition hover:border-[#d6ff75]"><div className="flex items-center justify-between gap-2"><span className="text-[9px] font-black tracking-[.12em] text-[#d6ff75]">{game.league}</span><span className="text-[9px] font-black text-[#7c8479]">{game.model?.dataGrade || "THIN"}</span></div><p className="mt-3 truncate text-sm font-black">{matchup(game)}</p><p className="mt-2 text-[11px] text-[#aab1a6]">{game.model?.team} · {game.model?.winProbability}% model</p><p className="mt-1 text-[10px] text-[#737c70]">Input score {game.model?.score}/100</p></button>) : <p className="text-sm text-[#8c9489]">No upcoming matchups currently have enough schedule context.</p>}</div>
      </section>

      <footer className="mt-6 flex flex-wrap justify-between gap-3 border-t border-white/10 pt-5 text-[10px] font-bold tracking-[.13em] text-[#71796f]"><span>POINT TAKEN · BUILT BY JOEL PHILIP</span><span>{slate?.sourceNote || "LIVE SOURCES LOADING"}</span></footer>
    </div>
  </main>;
}

function Metric({ label, value }: { label: string; value: string }) { return <div className="border-r border-[#0a0d0b]/20 px-2 py-3 text-center last:border-r-0"><p className="text-[8px] font-black tracking-[.15em] text-[#51651e]">{label}</p><p className="mt-1 text-lg font-black">{value}</p></div>; }
function TeamScore({ team, label, state }: { team: SlateGame["home"]; label: string; state: SlateGame["state"] }) { return <div className="border border-white/10 bg-[#0a0d0b] p-3"><p className="text-[9px] font-black tracking-[.13em] text-[#7f877d]">{label}</p><div className="mt-2 flex items-center justify-between gap-2"><span className="text-lg font-black tracking-[-.05em]">{team.abbreviation}</span><span className="text-2xl font-black">{state === "pre" ? "—" : team.score ?? "—"}</span></div><p className="mt-1 text-[10px] text-[#8e968b]">{team.record || "Record pending"}</p></div>; }
function MarketView({ game, oddsStatus }: { game: SlateGame; oddsStatus?: SlateResponse["oddsStatus"] }) { const odds = game.odds; return <div><div className="flex items-baseline justify-between gap-3"><div><p className="text-[10px] font-black tracking-[.17em] text-[#d6ff75]">MARKET SNAPSHOT</p><p className="mt-2 text-xs leading-5 text-[#939b90]">Best available moneyline by side when multiple books are connected. This is a timestamped snapshot, not a recommendation.</p></div><span className="text-[10px] font-black text-[#7d857a]">{odds?.books.length ? `${odds.books.length} BOOK${odds.books.length === 1 ? "" : "S"}` : "—"}</span></div>{odds ? <><div className="mt-5 grid grid-cols-2 gap-2"><Price label={`${game.away.abbreviation} ML`} value={formatAmerican(odds.awayMoneyline)} note={typeof odds.awayMoneyline === "number" ? `${impliedProbability(odds.awayMoneyline)}% implied` : "Unavailable"} /><Price label={`${game.home.abbreviation} ML`} value={formatAmerican(odds.homeMoneyline)} note={typeof odds.homeMoneyline === "number" ? `${impliedProbability(odds.homeMoneyline)}% implied` : "Unavailable"} /><Price label="HOME SPREAD" value={odds.spread || "—"} note={odds.bookmaker || "Snapshot"} /><Price label="TOTAL" value={odds.total || "—"} note={odds.updatedAt ? `Updated ${new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(new Date(odds.updatedAt))}` : "Timestamp unavailable"} /></div><div className="mt-5 overflow-hidden border border-white/10"><div className="grid grid-cols-4 bg-white/[.035] px-3 py-2 text-[9px] font-black tracking-[.12em] text-[#7f877d]"><span>BOOK</span><span>AWAY ML</span><span>HOME ML</span><span>SPREAD</span></div>{odds.books.slice(0, 5).map((book) => <div key={book.bookmaker} className="grid grid-cols-4 border-t border-white/10 px-3 py-3 text-xs"><span className="truncate font-bold">{book.bookmaker}</span><span>{formatAmerican(book.awayMoneyline)}</span><span>{formatAmerican(book.homeMoneyline)}</span><span>{formatSpread(book.homeSpread)}</span></div>)}</div></> : <div className="mt-5 border border-dashed border-white/15 bg-white/[.02] p-5"><p className="text-sm font-bold">Market data is not connected.</p><p className="mt-2 text-xs leading-5 text-[#929a90]">{oddsStatus === "unavailable" ? "The optional odds source did not respond. Refresh later." : "The schedule and game data still work. Add a free The Odds API key in Vercel to unlock moneylines, spreads, totals, and book comparison."}</p></div>}</div>; }
function ModelRead({ game }: { game: SlateGame }) { const model = game.model; if (!model) return null; const inputs = model.inputs; return <section className="border border-[#d6ff75]/25 bg-[#d6ff75]/[.055] p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] font-black tracking-[.17em] text-[#d6ff75]">QUANT MODEL READ · {game.sport}</p><p className="mt-2 text-lg font-black tracking-[-.04em]">{model.team} · {model.winProbability}% model win probability</p></div><div className="flex gap-2"><span className="border border-white/15 px-2 py-1 text-[10px] font-black tracking-[.12em] text-[#e5e8df]">{model.dataGrade} DATA</span><span className={`border px-2 py-1 text-[10px] font-black tracking-[.12em] ${model.volatility === "LOW" ? "border-[#d6ff75] text-[#d6ff75]" : model.volatility === "MEDIUM" ? "border-amber-300 text-amber-200" : "border-orange-300 text-orange-200"}`}>{model.volatility} VOLATILITY</span></div></div><div className="mt-4 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4"><ModelMetric label="MODEL" value={`${model.winProbability}%`} /><ModelMetric label="MARKET" value={model.marketProbability === undefined ? "—" : `${model.marketProbability}%`} /><ModelMetric label="MODEL–MARKET" value={model.priceEdge === undefined ? "NO PRICE" : `${model.priceEdge > 0 ? "+" : ""}${model.priceEdge} pp`} /><ModelMetric label="INPUT SCORE" value={`${model.score}/100`} /></div><p className="mt-4 text-[11px] leading-5 text-[#b7bdb1]">{model.caveat}</p><div className="mt-3 flex flex-wrap gap-2 text-[10px] text-[#c6cdc0]"><span className="border border-white/10 px-2 py-1">HOME RECORD {inputs.homeWinRate === undefined ? "—" : `${Math.round(inputs.homeWinRate * 100)}%`}</span><span className="border border-white/10 px-2 py-1">AWAY RECORD {inputs.awayWinRate === undefined ? "—" : `${Math.round(inputs.awayWinRate * 100)}%`}</span><span className="border border-white/10 px-2 py-1">REST {inputs.homeRestDays ?? "—"}D / {inputs.awayRestDays ?? "—"}D</span><span className="border border-white/10 px-2 py-1">SCHEDULE DENSITY {inputs.homeBackToBack ? "HOME" : inputs.awayBackToBack ? "AWAY" : "NORMAL"}</span><span className="border border-white/10 px-2 py-1">ROAD LOAD {inputs.homeRoadLoad} / {inputs.awayRoadLoad}</span><span className="border border-orange-300/35 px-2 py-1 text-orange-100">INJURIES {inputs.injuryStatus === "not-connected" ? "NOT CONNECTED" : "REPORTED"}</span><span className="border border-orange-300/35 px-2 py-1 text-orange-100">LINEUPS {inputs.lineupStatus === "not-connected" ? "NOT CONNECTED" : "CONFIRMED"}</span></div></section>; }
function ModelMetric({ label, value }: { label: string; value: string }) { return <div className="border border-white/10 bg-[#0a0d0b] px-2 py-2"><p className="text-[8px] font-black tracking-[.12em] text-[#788173]">{label}</p><p className="mt-1 font-black">{value}</p></div>; }
function Price({ label, value, note }: { label: string; value: string; note: string }) { return <div className="border border-white/10 bg-[#0a0d0b] p-3"><p className="text-[9px] font-black tracking-[.13em] text-[#838b81]">{label}</p><p className="mt-2 text-2xl font-black tracking-[-.06em]">{value}</p><p className="mt-1 text-[10px] text-[#7f877d]">{note}</p></div>; }
function LiveView({ detail, loading, error }: { detail: GameDetail | null; loading: boolean; error: string }) { if (loading) return <p className="py-8 text-sm text-[#90988d]">Loading live game detail…</p>; if (error) return <p className="border border-orange-300/25 bg-orange-300/10 p-4 text-sm text-orange-100">{error}</p>; if (!detail) return <p className="py-8 text-sm text-[#90988d]">Live detail will appear when ESPN provides it.</p>; return <div className="space-y-6"><div><p className="text-[10px] font-black tracking-[.17em] text-[#d6ff75]">GAME DETAIL</p><p className="mt-2 text-xs text-[#91998e]">{detail.note}</p></div>{detail.leaders.length > 0 && <div><p className="text-[10px] font-black tracking-[.14em] text-[#7e867c]">LEADERS</p><div className="mt-3 grid gap-2 sm:grid-cols-2">{detail.leaders.slice(0, 6).map((leader) => <div key={`${leader.team}-${leader.title}`} className="border border-white/10 bg-[#0a0d0b] p-3"><p className="text-[9px] font-black tracking-[.13em] text-[#7f877d]">{leader.team.toUpperCase()} · {leader.title}</p><p className="mt-2 text-sm font-bold">{leader.athlete}</p><p className="mt-1 text-xs text-[#d6ff75]">{leader.value}</p></div>)}</div></div>}{detail.teamStats.length > 0 && <div><p className="text-[10px] font-black tracking-[.14em] text-[#7e867c]">TEAM STATS</p><div className="mt-3 overflow-hidden border border-white/10">{detail.teamStats.map((stat) => <div key={stat.name} className="grid grid-cols-[1fr_auto_1fr] border-b border-white/10 px-3 py-2 text-xs last:border-b-0"><span>{stat.away || "—"}</span><span className="px-4 text-center text-[#81897f]">{stat.name}</span><span className="text-right">{stat.home || "—"}</span></div>)}</div></div>}{detail.scoring.length > 0 && <div><p className="text-[10px] font-black tracking-[.14em] text-[#7e867c]">RECENT SCORING</p><div className="mt-3 space-y-2">{detail.scoring.slice(-6).map((play, index) => <div key={`${play.text}-${index}`} className="border-l-2 border-[#d6ff75] bg-white/[.025] px-3 py-2 text-xs"><span className="font-black text-[#d6ff75]">{play.team.toUpperCase()}</span><span className="mx-2 text-[#70786e]">{play.clock || ""}</span>{play.text}</div>)}</div></div>}</div>; }
function NotesView({ value, onChange, game }: { value: string; onChange: (value: string) => void; game: SlateGame }) { return <div><p className="text-[10px] font-black tracking-[.17em] text-[#d6ff75]">PRIVATE RESEARCH NOTE</p><p className="mt-2 text-xs leading-5 text-[#91998e]">Keep a clean record of what you observed, what you&apos;re waiting on, and why. Stored only in this browser.</p><textarea value={value} onChange={(event) => onChange(event.target.value)} placeholder={`What matters in ${matchup(game)}?`} className="mt-5 min-h-44 w-full resize-y bg-[#0a0d0b] p-4 text-sm leading-6 outline-none ring-1 ring-white/10 placeholder:text-[#60685e] focus:ring-[#d6ff75]" /><p className="mt-2 text-[10px] text-[#788075]">Saved automatically on this device.</p></div>; }

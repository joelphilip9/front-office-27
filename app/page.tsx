"use client";

import { useMemo, useState } from "react";
import FranchiseSimulator from "@/components/FranchiseSimulator";
import { projectPlayer } from "@/lib/simulation";
import type { Player } from "@/lib/types";

const modelExamples: Player[] = [
  { id: "young-wing", name: "Young two-way wing", age: 20, position: "SF", archetype: "two-way wing", ratings: { finishing: 77, shooting: 74, playmaking: 68, perimeterDefense: 79, interiorDefense: 60, rebounding: 70, athleticism: 82, durability: 75 }, potential: 90, volatility: 16, yearsPro: 1, salary: 8_000_000, contractYears: 3 },
  { id: "veteran-creator", name: "Veteran shooting creator", age: 38, position: "PG", archetype: "creator", ratings: { finishing: 72, shooting: 94, playmaking: 87, perimeterDefense: 55, interiorDefense: 35, rebounding: 48, athleticism: 57, durability: 68 }, potential: 88, volatility: 8, yearsPro: 17, salary: 55_000_000, contractYears: 1 },
];

export default function Home() {
  const [selected, setSelected] = useState(0);
  const projection = useMemo(() => projectPlayer(modelExamples[selected]), [selected]);

  return (
    <main className="min-h-screen bg-[#090a0d] px-5 py-6 text-white sm:px-10 lg:px-14">
      <header className="mx-auto flex max-w-7xl items-center justify-between border-b border-white/10 pb-5">
        <div><p className="text-[11px] font-bold tracking-[0.22em] text-[#e7ff58]">BASKETBALL FRANCHISE SIMULATION</p><h1 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">FRONT OFFICE <span className="text-[#e7ff58]">27</span></h1></div>
        <span className="rounded-full border border-[#e7ff58]/30 px-3 py-1.5 text-xs text-[#e7ff58]">Playable alpha · Season sim</span>
      </header>

      <section className="mx-auto grid max-w-7xl gap-8 py-14 lg:grid-cols-[1.1fr_.9fr] lg:py-20">
        <div><p className="text-sm font-semibold text-[#e7ff58]">No fake prediction promises.</p><h2 className="mt-3 max-w-3xl text-5xl font-black leading-[.92] tracking-[-.06em] sm:text-7xl">Build an alternate league that remembers everything.</h2><p className="mt-7 max-w-2xl text-lg leading-8 text-zinc-400">Real-roster snapshots seed a save. From there, player development, decline, trades, injuries, drafts, and choices create a believable—not predetermined—basketball future.</p>
          <div className="mt-10 grid gap-3 sm:grid-cols-3">{[["30", "AI front offices"], ["25", "Seasons per legacy"], ["∞", "Possible timelines"]].map(([value, label]) => <div key={label} className="border-l border-[#e7ff58] bg-white/[.03] px-4 py-3"><p className="text-3xl font-black">{value}</p><p className="mt-1 text-xs text-zinc-500">{label}</p></div>)}</div>
        </div>
        <aside className="border border-white/10 bg-[#111318] p-5 sm:p-7"><p className="text-xs font-bold tracking-[.16em] text-zinc-500">PLAYER MODEL / LIVE ENGINE CHECK</p><h3 className="mt-3 text-2xl font-bold">Age changes the outcome. It does not decide it.</h3><div className="mt-6 flex gap-2">{modelExamples.map((player, index) => <button key={player.id} onClick={() => setSelected(index)} className={`rounded-full px-3 py-2 text-xs font-semibold ${selected === index ? "bg-[#e7ff58] text-black" : "bg-white/7 text-zinc-400"}`}>{player.age}-year-old {player.position}</button>)}</div><div className="mt-7 border-t border-white/10 pt-6"><p className="text-sm font-bold">{modelExamples[selected].name}</p><p className="mt-4 text-5xl font-black">{projection.overall}<span className="ml-2 text-lg text-zinc-500">OVR</span></p><p className={`mt-3 text-sm font-bold ${projection.nextSeasonDelta >= 0 ? "text-[#e7ff58]" : "text-orange-300"}`}>{projection.nextSeasonDelta >= 0 ? "+" : ""}{projection.nextSeasonDelta} projected next-season change</p><p className="mt-4 text-sm leading-6 text-zinc-400">{projection.explanation}</p><p className="mt-4 text-xs text-zinc-600">Model confidence: {projection.confidence}</p></div></aside>
      </section>
      <FranchiseSimulator />
      <section className="mx-auto max-w-7xl border-t border-white/10 py-8 text-sm text-zinc-500"><span className="font-semibold text-zinc-300">Next:</span> saves → transactions → draft classes → multi-season player development. Built by Joel Philip.</section>
    </main>
  );
}

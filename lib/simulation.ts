import type { Player, PlayerProjection, PlayerRatings } from "@/lib/types";

const ratingWeights: Record<keyof PlayerRatings, number> = {
  finishing: 0.13,
  shooting: 0.18,
  playmaking: 0.16,
  perimeterDefense: 0.13,
  interiorDefense: 0.1,
  rebounding: 0.1,
  athleticism: 0.12,
  durability: 0.08,
};

export function overall(player: Player) {
  return Math.round(Object.entries(ratingWeights).reduce((total, [rating, weight]) => total + player.ratings[rating as keyof PlayerRatings] * weight, 0));
}

export function projectedChange(player: Player) {
  const ageCurve = player.age <= 21 ? 2.2 : player.age <= 24 ? 1.25 : player.age <= 28 ? 0.35 : player.age <= 31 ? -0.45 : player.age <= 34 ? -1.2 : -2.15;
  const potentialRoom = Math.max(0, player.potential - overall(player));
  const upside = player.age <= 24 ? potentialRoom * 0.08 : 0;
  const athleticPenalty = player.age >= 33 && player.ratings.athleticism > 75 ? -0.35 : 0;
  return Math.round((ageCurve + upside + athleticPenalty) * 10) / 10;
}

export function projectPlayer(player: Player): PlayerProjection {
  const change = projectedChange(player);
  const confidence = player.age <= 22 || player.volatility >= 12 ? "low" : player.age >= 34 ? "medium" : "high";
  const direction = change > 0.6 ? "growth" : change < -0.6 ? "decline" : "stability";
  return {
    overall: overall(player),
    nextSeasonDelta: change,
    confidence,
    explanation: `${player.age}-year-old ${player.archetype}: ${direction} reflects age, skill profile, remaining potential, and uncertainty—not a guaranteed outcome.`,
  };
}

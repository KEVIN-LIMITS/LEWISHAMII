export type MatchStats = {
  farts: number;
  distance: number;
  topSpeed: number;
  finishTime: number;
  goalsFor: number;
  airborne: number;
};

export const matchStats: MatchStats = {
  farts: 0,
  distance: 0,
  topSpeed: 0,
  finishTime: 0,
  goalsFor: 0,
  airborne: 0,
};

export function resetMatchStats() {
  matchStats.farts = 0;
  matchStats.distance = 0;
  matchStats.topSpeed = 0;
  matchStats.finishTime = 0;
  matchStats.goalsFor = 0;
  matchStats.airborne = 0;
}

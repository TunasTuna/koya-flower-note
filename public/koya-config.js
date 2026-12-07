export const koyaConfig = {
  particles: { songBurstMs: 3000, driftMs: 3600, zDriftMs: 4400 },
  moods: {
    upbeat: { bpm: 84, breathMs: 4000, depth: .56, beatDepth: .72, hearts: 3, zSize: 1 },
    slow: { breathMs: 6250, depth: 1.2, beatDepth: 0, hearts: 0, zSize: 1.18 },
  },
  companions: {
    minWidth: 64,
    cheek: { phase: .31, breathRate: 1.12, blinkMs: 7100, blinkHoldMs: 145 },
    reclining: { phase: .64, breathRate: 1.21 },
  },
  playerKoya: false,
};

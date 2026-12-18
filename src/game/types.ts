export type GamePhase = 'START' | 'PLAYING' | 'GAME_OVER';

export type Lane = -1 | 0 | 1;

export type ObstacleKind = 'barrier' | 'cones' | 'car' | 'bus' | 'overhead';

export interface HudSnapshot {
  phase: GamePhase;
  score: number;
  bestScore: number;
  coins: number;
  totalCoins: number;
  runBonusMultiplier: 1 | 2 | 3;
  doubleCoinSecondsLeft: number;
  paused: boolean;
  lastFreeCoinsAdAt: number;
  distance: number;
  speedKmh: number;
  isNewBest: boolean;
  muted: boolean;
  hasSwitchedLane: boolean;
  hasJumped: boolean;
  hasSlid: boolean;
  webglError: boolean;
  unlockedSkins: string[];
  equippedSkin: string;
  unlockedTrails: string[];
  equippedTrail: string;
}

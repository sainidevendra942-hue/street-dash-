import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Play, RotateCcw, Coins, ShoppingBag, PlayCircle, Check } from 'lucide-react';
import { RewardedAdModal } from './components/RewardedAdModal';
import { ShopModal } from './components/ShopModal';
import {
  gameplayStart,
  gameplayStop,
  initCrazyGames,
  requestRewardedAd,
} from './game/crazygames';
import { RunnerGameEngine } from './game/engine';
import { HudSnapshot } from './game/types';

type ActiveAd =
  | { kind: 'multiplier'; multiplier: 2 | 3; label: string }
  | { kind: 'in_game_double'; label: string }
  | { kind: 'free_coins'; amount: number; label: string };

const INITIAL_HUD: HudSnapshot = {
  phase: 'START',
  score: 0,
  bestScore: 0,
  coins: 0,
  totalCoins: 0,
  runBonusMultiplier: 1,
  doubleCoinSecondsLeft: 0,
  paused: false,
  lastFreeCoinsAdAt: 0,
  distance: 0,
  speedKmh: 18,
  isNewBest: false,
  muted: false,
  hasSwitchedLane: false,
  hasJumped: false,
  hasSlid: false,
  webglError: false,
  unlockedSkins: ['classic'],
  equippedSkin: 'classic',
  unlockedTrails: ['none'],
  equippedTrail: 'none',
};

interface GestureState {
  active: boolean;
  startX: number;
  startY: number;
  startTime: number;
  handled: boolean;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RunnerGameEngine | null>(null);
  const shopOpenRef = useRef(false);
  const adOpenRef = useRef(false);
  const adBusyRef = useRef(false);
  const adNoticeTimerRef = useRef<number | null>(null);
  const gestureRef = useRef<GestureState>({
    active: false,
    startX: 0,
    startY: 0,
    startTime: 0,
    handled: false,
  });

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [shopOpen, setShopOpen] = useState(false);
  const [activeAd, setActiveAd] = useState<ActiveAd | null>(null);
  const [adBusy, setAdBusy] = useState(false);
  const [adNotice, setAdNotice] = useState<string | null>(null);

  useEffect(() => {
    shopOpenRef.current = shopOpen;
  }, [shopOpen]);

  useEffect(() => {
    adOpenRef.current = activeAd !== null || adBusy;
  }, [activeAd, adBusy]);

  useEffect(() => {
    // Non-blocking CrazyGames HTML5 SDK v3 initialization on boot
    void initCrazyGames();

    const container = mountRef.current;
    if (!container) return;

    const engine = new RunnerGameEngine(container, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    engine.startLoop();

    const handleResize = () => engine.resize();
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (adOpenRef.current) return;
      if (shopOpenRef.current) {
        if (e.code === 'Escape') {
          setShopOpen(false);
        }
        return;
      }

      const code = e.code;
      const phase = engine.getPhase();
      if (code === 'ArrowLeft' || code === 'KeyA') {
        e.preventDefault();
        if (phase === 'PLAYING') engine.moveLeft();
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        e.preventDefault();
        if (phase === 'PLAYING') engine.moveRight();
      } else if (code === 'ArrowUp' || code === 'Space' || code === 'KeyW') {
        e.preventDefault();
        if (phase === 'START' || phase === 'GAME_OVER') {
          engine.startGame();
        } else {
          engine.triggerJump();
        }
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        e.preventDefault();
        if (phase === 'PLAYING') engine.triggerSlide();
      } else if (code === 'KeyM') {
        engine.toggleMute();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      window.removeEventListener('keydown', handleKeyDown);
      if (adNoticeTimerRef.current !== null) {
        window.clearTimeout(adNoticeTimerRef.current);
      }
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const isInteractiveTarget = (target: EventTarget | null): boolean => {
    return target instanceof Element && Boolean(target.closest('button, [role="dialog"]'));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (shopOpen || adBusy || activeAd || isInteractiveTarget(e.target)) return;
    const engine = engineRef.current;
    if (!engine || engine.getPhase() !== 'PLAYING') return;

    gestureRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      handled: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g.active || g.handled || shopOpen) return;
    const engine = engineRef.current;
    if (!engine || engine.getPhase() !== 'PLAYING') return;

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    const SWIPE_THRESHOLD = 24;

    if (Math.abs(dx) >= SWIPE_THRESHOLD || Math.abs(dy) >= SWIPE_THRESHOLD) {
      g.handled = true;
      if (Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) engine.moveLeft();
        else engine.moveRight();
      } else {
        if (dy < 0) engine.triggerJump();
        else engine.triggerSlide();
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g.active) return;
    g.active = false;

    const engine = engineRef.current;
    if (!engine || engine.getPhase() !== 'PLAYING' || g.handled || shopOpen) return;

    const elapsed = performance.now() - g.startTime;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (elapsed < 340 && Math.abs(dx) < 24 && Math.abs(dy) < 24) {
      engine.triggerJump();
    }
  };

  const handlePointerCancel = () => {
    gestureRef.current.active = false;
    gestureRef.current.handled = false;
  };

  const handleStart = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setShopOpen(false);
    engineRef.current?.startGame();
  };

  const handleOpenShop = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setShopOpen(true);
  };

  const handleToggleMute = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    engineRef.current?.toggleMute();
  };

  const showAdNotice = (message: string) => {
    if (adNoticeTimerRef.current !== null) {
      window.clearTimeout(adNoticeTimerRef.current);
    }
    setAdNotice(message);
    adNoticeTimerRef.current = window.setTimeout(() => {
      setAdNotice(null);
      adNoticeTimerRef.current = null;
    }, 3200);
  };

  const applyAdReward = (ad: ActiveAd) => {
    const engine = engineRef.current;
    if (!engine) return;
    if (ad.kind === 'multiplier') {
      engine.claimRunCoinMultiplier(ad.multiplier);
    } else if (ad.kind === 'in_game_double') {
      engine.activateDoubleCoins(15);
      gameplayStart();
    } else {
      engine.grantBonusCoins(ad.amount);
    }
  };

  const triggerRewardedAd = (ad: ActiveAd) => {
    if (adBusyRef.current || activeAd) return;
    const engine = engineRef.current;
    if (!engine) return;

    const wasPlaying = ad.kind === 'in_game_double' && engine.getPhase() === 'PLAYING';
    adBusyRef.current = true;
    setAdBusy(true);

    if (wasPlaying) {
      engine.setPaused(true);
      gameplayStop();
    }

    requestRewardedAd({
      onAdStarted: () => {
        engine.setAdMuted(true);
        if (wasPlaying) {
          engine.setPaused(true);
          gameplayStop();
        }
      },
      onAdFinished: () => {
        engine.setAdMuted(false);
        adBusyRef.current = false;
        setAdBusy(false);
        applyAdReward(ad);
      },
      onAdError: () => {
        engine.setAdMuted(false);
        adBusyRef.current = false;
        setAdBusy(false);
        if (wasPlaying) {
          engine.setPaused(false);
          gameplayStart();
        }
        showAdNotice('Ad unavailable right now — try again shortly');
      },
      onFallbackTestMode: () => {
        // Fallback test overlay when running outside CrazyGames
        engine.setAdMuted(true);
        if (wasPlaying) {
          engine.setPaused(true);
        }
        setActiveAd(ad);
      },
    });
  };

  const handleWatchMultiplierAd = (multiplier: 2 | 3) => {
    if (hud.runBonusMultiplier !== 1 || hud.coins <= 0 || adBusy || activeAd) return;
    triggerRewardedAd({
      kind: 'multiplier',
      multiplier,
      label: `Claiming ${multiplier}x Run Coins (+${(hud.coins * (multiplier - 1)).toLocaleString()} coins)`,
    });
  };

  const handleWatchInGameDoubleAd = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (adBusy || activeAd || hud.phase !== 'PLAYING' || hud.doubleCoinSecondsLeft > 0) return;
    triggerRewardedAd({
      kind: 'in_game_double',
      label: 'Unlocking 2x Coins for 15 seconds!',
    });
  };

  const handleWatchFreeCoinsAd = () => {
    if (adBusy || activeAd) return;
    triggerRewardedAd({
      kind: 'free_coins',
      amount: 100,
      label: 'Claiming +100 Free Coins',
    });
  };

  const handleAdComplete = () => {
    const ad = activeAd;
    setActiveAd(null);
    adBusyRef.current = false;
    setAdBusy(false);
    engineRef.current?.setAdMuted(false);
    if (!ad) return;
    applyAdReward(ad);
  };

  const handleAdCancel = () => {
    const ad = activeAd;
    setActiveAd(null);
    adBusyRef.current = false;
    setAdBusy(false);
    const engine = engineRef.current;
    engine?.setAdMuted(false);
    if (ad?.kind === 'in_game_double' && engine?.getPhase() === 'PLAYING') {
      engine.setPaused(false);
      gameplayStart();
    }
  };

  const showControlsHint =
    hud.phase === 'PLAYING' && (!hud.hasSwitchedLane || !hud.hasJumped || !hud.hasSlid);

  return (
    <div
      className="relative w-full h-[100dvh] overflow-hidden bg-sky-400 select-none"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
    >
      {/* Dedicated isolated WebGL canvas container (zero sibling re-render teardown) */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" aria-label="Street Dash 3D game viewport" />

      {/* Graceful fallback if WebGL is unavailable */}
      {hud.webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-500 p-6 text-center text-white">
          <div className="max-w-sm">
            <h1 className="font-display text-3xl font-extrabold">WebGL Required</h1>
            <p className="mt-2 text-sm text-white/90">
              Please enable hardware acceleration or use a browser that supports WebGL to play Street Dash 3D.
            </p>
          </div>
        </div>
      )}

      {/* Top HUD Bar — clean unboxed typography with tabular numerals (zero backdrop-blur over WebGL) */}
      {!shopOpen && (
        <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between px-4 pt-[max(12px,env(safe-area-inset-top))] sm:px-6">
          <div className="flex items-baseline gap-4 sm:gap-6">
            {hud.phase !== 'START' && (
              <div className="flex flex-col">
                <span className="text-[11px] font-semibold tracking-wide text-white/90 hud-text-shadow">
                  Score
                </span>
                <span
                  className="font-display text-3xl font-extrabold leading-none tracking-tight text-white tabular-nums hud-text-shadow sm:text-4xl"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {hud.score.toLocaleString()}
                </span>
              </div>
            )}

            <div className="flex items-center gap-1.5 text-amber-300 hud-text-shadow">
              <Coins className="h-5 w-5 shrink-0 stroke-[2.5]" aria-hidden="true" />
              <span
                className="font-display text-xl font-bold leading-none tabular-nums text-white sm:text-2xl"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {(hud.phase === 'PLAYING' ? hud.coins : hud.totalCoins).toLocaleString()}
              </span>
            </div>

            {hud.bestScore > 0 && hud.phase === 'PLAYING' && (
              <div className="hidden flex-col sm:flex">
                <span className="text-[11px] font-semibold tracking-wide text-white/90 hud-text-shadow">
                  Best
                </span>
                <span
                  className="font-display text-xl font-bold leading-none text-white/95 tabular-nums hud-text-shadow"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {hud.bestScore.toLocaleString()}
                </span>
              </div>
            )}
          </div>

          <div className="pointer-events-auto flex flex-col items-end gap-2 shrink-0 sm:flex-row-reverse sm:items-center">
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={hud.muted ? 'Unmute sound effects' : 'Mute sound effects'}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900/45 text-white transition-transform duration-150 hover:bg-slate-900/60 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              {hud.muted ? (
                <VolumeX className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Volume2 className="h-5 w-5" aria-hidden="true" />
              )}
            </button>

            {hud.phase === 'PLAYING' && (
              hud.doubleCoinSecondsLeft > 0 ? (
                <div
                  className="flex h-10 items-center gap-1.5 rounded-xl bg-amber-400 px-3 text-xs font-extrabold text-slate-950 shadow-[0_0_18px_rgba(251,191,36,0.72)] whitespace-nowrap tabular-nums sm:h-11 sm:text-sm"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  <Coins className="h-4 w-4 shrink-0 stroke-[2.6]" aria-hidden="true" />
                  <span>2x Coins · {hud.doubleCoinSecondsLeft}s</span>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={adBusy}
                  onClick={handleWatchInGameDoubleAd}
                  className="flex h-10 items-center gap-1.5 rounded-xl bg-amber-400 px-3 text-xs font-extrabold text-slate-950 shadow-[0_0_20px_rgba(251,191,36,0.82),0_3px_0_#D97706] transition-transform duration-150 hover:bg-amber-300 active:translate-y-[1px] active:scale-[0.98] disabled:opacity-60 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:h-11 sm:px-3.5 sm:text-sm"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  <PlayCircle className="h-4 w-4 shrink-0 stroke-[2.4]" aria-hidden="true" />
                  <span>Watch Ad: 2x Coins (15s)</span>
                </button>
              )
            )}
          </div>
        </header>
      )}

      {/* Subtle first-run touch instruction line */}
      <div
        className={`pointer-events-none fixed inset-x-0 bottom-[max(16px,env(safe-area-inset-bottom))] z-10 flex justify-center px-4 transition-opacity duration-500 ${
          showControlsHint ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <p className="text-center text-xs font-semibold tracking-wide text-white hud-text-shadow sm:text-sm">
          Swipe left/right to switch lanes · Up to jump · Down to slide
        </p>
      </div>

      {/* Start Screen Overlay — frames the live 3D street & runner seen from behind */}
      {hud.phase === 'START' && !shopOpen && (
        <div className="fixed inset-0 z-30 flex flex-col items-center justify-between px-6 pt-[max(44px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))] sm:pb-[max(36px,env(safe-area-inset-bottom))]">
          <div className="mt-4 flex flex-col items-center text-center sm:mt-8">
            <h1
              className="font-display text-5xl font-extrabold tracking-tight text-white title-stroke sm:text-7xl"
              style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
            >
              Street Dash
            </h1>
            {hud.bestScore > 0 && (
              <p className="mt-2.5 text-sm font-semibold text-white tabular-nums hud-text-shadow">
                Best {hud.bestScore.toLocaleString()}
              </p>
            )}
          </div>

          <div className="flex w-full max-w-xs flex-col items-center gap-3">
            <button
              type="button"
              onClick={handleStart}
              className="flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-red-500 px-8 text-lg font-bold text-white shadow-[0_6px_0_#B91C1C,0_16px_32px_rgba(15,23,42,0.34)] transition-all duration-150 hover:bg-red-400 active:translate-y-[3px] active:shadow-[0_3px_0_#B91C1C,0_8px_16px_rgba(15,23,42,0.28)] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              <Play className="h-5 w-5 fill-current" aria-hidden="true" />
              <span>Play</span>
            </button>

            <button
              type="button"
              onClick={handleOpenShop}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white px-6 text-base font-bold text-slate-900 shadow-[0_4px_0_#CBD5E1,0_12px_24px_rgba(15,23,42,0.22)] transition-all duration-150 hover:bg-amber-50 active:translate-y-[2px] active:shadow-[0_2px_0_#CBD5E1] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              <ShoppingBag className="h-4 w-4 text-amber-600" aria-hidden="true" />
              <span>Shop</span>
            </button>

            <p className="text-center text-xs font-semibold text-white/95 hud-text-shadow sm:text-sm">
              Swipe lanes · Up to jump · Down to slide
            </p>
          </div>
        </div>
      )}

      {/* Game Over Overlay */}
      {hud.phase === 'GAME_OVER' && !shopOpen && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/42 px-5">
          <div className="game-surface w-full max-w-sm rounded-3xl p-6 text-slate-900 sm:p-7">
            <div className="text-center">
              <h2
                className="font-display text-3xl font-extrabold tracking-tight text-slate-900"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Game Over
              </h2>
              {hud.isNewBest && (
                <p className="mt-1 text-xs font-bold text-amber-600">New best score</p>
              )}
            </div>

            <div className="mt-5 grid grid-cols-3 divide-x divide-slate-200/80 border-y border-slate-200/80 py-4 text-center">
              <div className="px-2">
                <div className="text-xs font-medium text-slate-500">Score</div>
                <div
                  className="mt-1 font-display text-2xl font-extrabold text-slate-900 tabular-nums"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div className="px-2">
                <div className="text-xs font-medium text-slate-500">Run Coins</div>
                <div
                  className="mt-1 font-display text-2xl font-extrabold text-amber-600 tabular-nums"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  +{hud.coins.toLocaleString()}
                </div>
              </div>
              <div className="px-2">
                <div className="text-xs font-medium text-slate-500">Best</div>
                <div
                  className="mt-1 font-display text-2xl font-extrabold text-slate-900 tabular-nums"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {hud.bestScore.toLocaleString()}
                </div>
              </div>
            </div>

            {/* Rewarded Ad Coin Multiplier controls (once per game run) */}
            <div className="mt-4">
              {hud.runBonusMultiplier > 1 ? (
                <div className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-sm font-bold text-emerald-700">
                  <Check className="h-4 w-4 shrink-0 stroke-[2.6]" aria-hidden="true" />
                  <span>{hud.runBonusMultiplier}x Coins Claimed</span>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={hud.coins <= 0 || adBusy}
                    onClick={() => handleWatchMultiplierAd(2)}
                    className={`flex h-12 flex-col items-center justify-center rounded-xl px-2 text-xs font-bold leading-tight transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                      hud.coins > 0 && !adBusy
                        ? 'bg-amber-400 text-slate-950 shadow-[0_3px_0_#D97706] hover:bg-amber-300 active:translate-y-[1px] active:shadow-[0_2px_0_#D97706]'
                        : 'cursor-not-allowed bg-slate-100 text-slate-400'
                    }`}
                  >
                    <span className="flex items-center gap-1 whitespace-nowrap">
                      <PlayCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Watch Ad</span>
                    </span>
                    <span className="text-[11px] font-extrabold whitespace-nowrap">
                      for 2x Coins
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={hud.coins <= 0 || adBusy}
                    onClick={() => handleWatchMultiplierAd(3)}
                    className={`flex h-12 flex-col items-center justify-center rounded-xl px-2 text-xs font-bold leading-tight transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                      hud.coins > 0 && !adBusy
                        ? 'bg-orange-500 text-white shadow-[0_3px_0_#C2410C] hover:bg-orange-400 active:translate-y-[1px] active:shadow-[0_2px_0_#C2410C]'
                        : 'cursor-not-allowed bg-slate-100 text-slate-400'
                    }`}
                  >
                    <span className="flex items-center gap-1 whitespace-nowrap">
                      <PlayCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Watch Ad</span>
                    </span>
                    <span className="text-[11px] font-extrabold whitespace-nowrap">
                      for 3x Coins
                    </span>
                  </button>
                </div>
              )}
            </div>

            <p className="mt-3 text-center text-xs font-medium text-slate-500 tabular-nums">
              Bank {hud.totalCoins.toLocaleString()} coins · {hud.distance} m · {hud.speedKmh} km/h
            </p>

            <div className="mt-4 flex gap-3">
              <button
                type="button"
                onClick={handleOpenShop}
                className="flex h-13 items-center justify-center gap-2 rounded-2xl bg-slate-100 px-5 text-base font-bold text-slate-900 transition-colors hover:bg-slate-200 active:scale-[0.98] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                <ShoppingBag className="h-4 w-4 text-amber-600" aria-hidden="true" />
                <span>Shop</span>
              </button>

              <button
                type="button"
                onClick={handleStart}
                className="flex h-13 flex-1 items-center justify-center gap-2 rounded-2xl bg-red-500 px-6 text-base font-bold text-white shadow-[0_5px_0_#B91C1C,0_12px_24px_rgba(239,68,68,0.28)] transition-all duration-150 hover:bg-red-400 active:translate-y-[2px] active:shadow-[0_3px_0_#B91C1C] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                <RotateCcw className="h-5 w-5" aria-hidden="true" />
                <span>Restart</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Shop Modal (skins & running trail effects) */}
      {shopOpen && (
        <ShopModal
          totalCoins={hud.totalCoins}
          lastFreeCoinsAdAt={hud.lastFreeCoinsAdAt}
          unlockedSkins={hud.unlockedSkins}
          equippedSkin={hud.equippedSkin}
          unlockedTrails={hud.unlockedTrails}
          equippedTrail={hud.equippedTrail}
          onBuyOrEquipSkin={(id) => engineRef.current?.buyOrEquipSkin(id)}
          onBuyOrEquipTrail={(id) => engineRef.current?.buyOrEquipTrail(id)}
          onWatchFreeCoinsAd={handleWatchFreeCoinsAd}
          adBusy={adBusy}
          onClose={() => setShopOpen(false)}
        />
      )}

      {/* Brief non-blocking notice when a CrazyGames rewarded ad errors/is unavailable */}
      {adNotice && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 bottom-[max(24px,env(safe-area-inset-bottom))] z-50 flex justify-center px-4"
        >
          <div className="rounded-xl bg-slate-900 px-4 py-2.5 text-center text-xs font-semibold text-white shadow-lg ring-1 ring-white/15 sm:text-sm">
            {adNotice}
          </div>
        </div>
      )}

      {/* Fallback 3-second Test Mode ad overlay (shown only outside CrazyGames) */}
      {activeAd && (
        <RewardedAdModal
          rewardLabel={activeAd.label}
          durationSeconds={3}
          onComplete={handleAdComplete}
          onCancel={handleAdCancel}
        />
      )}
    </div>
  );
}

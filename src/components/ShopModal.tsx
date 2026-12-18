import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Clock, Coins, Lock, PlayCircle } from 'lucide-react';
import { FREE_COINS_COOLDOWN_MS, SKIN_CATALOG, TRAIL_CATALOG } from '../game/shop';

interface ShopModalProps {
  totalCoins: number;
  lastFreeCoinsAdAt: number;
  unlockedSkins: string[];
  equippedSkin: string;
  unlockedTrails: string[];
  equippedTrail: string;
  onBuyOrEquipSkin: (skinId: string) => void;
  onBuyOrEquipTrail: (trailId: string) => void;
  onWatchFreeCoinsAd: () => void;
  adBusy?: boolean;
  onClose: () => void;
}

function formatCooldown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function SkinThumbnail({
  name,
  imageSrc,
  primary,
  secondary,
  accent,
}: {
  name: string;
  imageSrc: string;
  primary: string;
  secondary: string;
  accent: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div
        className="relative flex h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-slate-200 shadow-sm"
        aria-hidden="true"
      >
        <div className="h-full w-3/5" style={{ backgroundColor: primary }} />
        <div className="h-full w-2/5" style={{ backgroundColor: secondary }} />
        <div className="absolute inset-x-0 bottom-0 h-2.5" style={{ backgroundColor: accent }} />
      </div>
    );
  }
  return (
    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-sky-50 p-1 shadow-sm">
      <img
        src={imageSrc}
        alt={`${name} character preview`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full object-contain"
      />
    </div>
  );
}

export function ShopModal({
  totalCoins,
  lastFreeCoinsAdAt,
  unlockedSkins,
  equippedSkin,
  unlockedTrails,
  equippedTrail,
  onBuyOrEquipSkin,
  onBuyOrEquipTrail,
  onWatchFreeCoinsAd,
  adBusy = false,
  onClose,
}: ShopModalProps) {
  const [tab, setTab] = useState<'skins' | 'trails'>('skins');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const remainingMs = Math.max(0, FREE_COINS_COOLDOWN_MS - (nowMs - lastFreeCoinsAdAt));
  const onCooldown = lastFreeCoinsAdAt > 0 && remainingMs > 0;

  useEffect(() => {
    if (!onCooldown) return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => window.clearInterval(id);
  }, [onCooldown]);

  useEffect(() => {
    setNowMs(Date.now());
  }, [lastFreeCoinsAdAt]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/48 sm:items-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Shop"
    >
      <div className="game-surface flex max-h-[86dvh] w-full max-w-lg flex-col rounded-t-3xl text-slate-900 sm:max-h-[82dvh] sm:rounded-3xl">
        {/* Top bar with Back button, Shop title, and total gold coin balance */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-slate-100 px-3.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-200 active:scale-[0.98] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Back</span>
          </button>

          <h2
            className="font-display text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Shop
          </h2>

          <div className="flex h-11 shrink-0 items-center gap-1.5 text-amber-600">
            <Coins className="h-5 w-5 shrink-0 stroke-[2.4]" aria-hidden="true" />
            <span
              className="font-display text-lg font-extrabold text-slate-900 tabular-nums"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {totalCoins.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Interactive segmented tab selector */}
        <div className="px-4 pt-4 sm:px-6">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setTab('skins')}
              className={`h-10 rounded-lg text-sm font-bold transition-colors whitespace-nowrap ${
                tab === 'skins'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Outfits
            </button>
            <button
              type="button"
              onClick={() => setTab('trails')}
              className={`h-10 rounded-lg text-sm font-bold transition-colors whitespace-nowrap ${
                tab === 'trails'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Trails
            </button>
          </div>

          <button
            type="button"
            disabled={onCooldown || adBusy}
            onClick={onWatchFreeCoinsAd}
            className={`mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
              onCooldown || adBusy
                ? 'cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-500'
                : 'bg-amber-400 text-slate-950 shadow-[0_3px_0_#D97706] hover:bg-amber-300 active:translate-y-[1px] active:shadow-[0_2px_0_#D97706]'
            }`}
          >
            {onCooldown ? (
              <>
                <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="tabular-nums">
                  Next free coins in {formatCooldown(remainingMs)}
                </span>
              </>
            ) : (
              <>
                <PlayCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Watch Ad for +100 Free Coins</span>
              </>
            )}
          </button>
        </div>

        {/* Scrollable catalog */}
        <div className="shop-scroll flex-1 overflow-y-auto px-4 pt-4 pb-[max(20px,env(safe-area-inset-bottom))] sm:px-6 sm:pb-6">
          {tab === 'skins' ? (
            <div className="flex flex-col divide-y divide-slate-200/80">
              {SKIN_CATALOG.map((skin) => {
                const unlocked = unlockedSkins.includes(skin.id);
                const equipped = equippedSkin === skin.id;
                const canAfford = totalCoins >= skin.price;

                return (
                  <div
                    key={skin.id}
                    className="flex items-center justify-between gap-4 py-3.5 first:pt-1 last:pb-1"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <SkinThumbnail
                        name={skin.name}
                        imageSrc={skin.imageSrc}
                        primary={skin.swatchPrimary}
                        secondary={skin.swatchSecondary}
                        accent={skin.swatchAccent}
                      />

                      <div className="min-w-0">
                        <div className="truncate text-base font-bold text-slate-900">
                          {skin.name}
                        </div>
                        <div className="truncate text-xs font-medium text-slate-500">
                          {skin.tagline}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600 tabular-nums">
                          {equipped ? (
                            <span className="text-emerald-700">Equipped</span>
                          ) : unlocked ? (
                            <span className="text-slate-600">Unlocked</span>
                          ) : (
                            <>
                              <Coins className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                              <span>{skin.price.toLocaleString()} coins</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!unlocked && !canAfford}
                      onClick={() => onBuyOrEquipSkin(skin.id)}
                      className={`flex h-11 min-w-[92px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-bold transition-all active:scale-[0.97] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                        equipped
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : unlocked
                            ? 'bg-slate-900 text-white hover:bg-slate-800'
                            : canAfford
                              ? 'bg-amber-400 text-slate-950 hover:bg-amber-300 shadow-[0_3px_0_#D97706]'
                              : 'cursor-not-allowed bg-slate-100 text-slate-400'
                      }`}
                    >
                      {equipped ? (
                        <>
                          <Check className="h-4 w-4 shrink-0 stroke-[2.6]" aria-hidden="true" />
                          <span>Active</span>
                        </>
                      ) : unlocked ? (
                        <span>Equip</span>
                      ) : canAfford ? (
                        <span>Buy</span>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{skin.price}</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col divide-y divide-slate-200/80">
              {TRAIL_CATALOG.map((trail) => {
                const unlocked = unlockedTrails.includes(trail.id);
                const equipped = equippedTrail === trail.id;
                const canAfford = totalCoins >= trail.price;

                return (
                  <div
                    key={trail.id}
                    className="flex items-center justify-between gap-4 py-4 first:pt-1 last:pb-1"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      {/* Trail color ribbon preview */}
                      <div
                        className="h-13 w-13 shrink-0 rounded-2xl border border-slate-200 p-2 shadow-sm flex items-center justify-center bg-slate-900"
                        aria-hidden="true"
                      >
                        <div
                          className="h-3.5 w-full rounded-full"
                          style={{ background: trail.swatchCss }}
                        />
                      </div>

                      <div className="min-w-0">
                        <div className="truncate text-base font-bold text-slate-900">
                          {trail.name}
                        </div>
                        <div className="truncate text-xs font-medium text-slate-500">
                          {trail.tagline}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600 tabular-nums">
                          {equipped ? (
                            <span className="text-emerald-700">Equipped</span>
                          ) : unlocked ? (
                            <span className="text-slate-600">Unlocked</span>
                          ) : (
                            <>
                              <Coins className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                              <span>{trail.price.toLocaleString()} coins</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!unlocked && !canAfford}
                      onClick={() => onBuyOrEquipTrail(trail.id)}
                      className={`flex h-11 min-w-[92px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-bold transition-all active:scale-[0.97] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                        equipped
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : unlocked
                            ? 'bg-slate-900 text-white hover:bg-slate-800'
                            : canAfford
                              ? 'bg-amber-400 text-slate-950 hover:bg-amber-300 shadow-[0_3px_0_#D97706]'
                              : 'cursor-not-allowed bg-slate-100 text-slate-400'
                      }`}
                    >
                      {equipped ? (
                        <>
                          <Check className="h-4 w-4 shrink-0 stroke-[2.6]" aria-hidden="true" />
                          <span>Active</span>
                        </>
                      ) : unlocked ? (
                        <span>Equip</span>
                      ) : canAfford ? (
                        <span>Buy</span>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{trail.price}</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { Clapperboard, Coins } from 'lucide-react';

interface RewardedAdModalProps {
  rewardLabel: string;
  durationSeconds?: number;
  onComplete: () => void;
  onCancel?: () => void;
}

/**
 * Fallback 3-second test mode rewarded ad overlay.
 * Shown only when opened outside CrazyGames (or when the SDK is disabled/unavailable).
 */
export function RewardedAdModal({
  rewardLabel,
  durationSeconds = 3,
  onComplete,
  onCancel,
}: RewardedAdModalProps) {
  const [remaining, setRemaining] = useState(durationSeconds);
  const [progress, setProgress] = useState(0);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    const startTime = performance.now();
    const totalMs = durationSeconds * 1000;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const pct = Math.min(1, elapsed / totalMs);
      setProgress(pct);
      setRemaining(Math.max(0, Math.ceil((totalMs - elapsed) / 1000)));

      if (elapsed >= totalMs) {
        if (!completedRef.current) {
          completedRef.current = true;
          onCompleteRef.current();
        }
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [durationSeconds]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Test rewarded video ad"
    >
      <div className="w-full max-w-sm overflow-hidden rounded-3xl bg-slate-900 text-white shadow-[0_24px_60px_rgba(0,0,0,0.65)] ring-1 ring-white/10">
        {/* Top bar */}
        <div className="flex items-center justify-between px-4 py-3 text-xs font-semibold text-slate-300">
          <span>Rewarded Video · Test Mode</span>
          <span className="tabular-nums text-amber-300">
            {remaining > 0 ? `Reward in ${remaining}s` : 'Claiming...'}
          </span>
        </div>

        {/* Fallback video frame */}
        <div className="relative flex aspect-video flex-col items-center justify-center bg-gradient-to-br from-sky-600 via-blue-700 to-slate-900 px-6 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/14 ring-1 ring-white/25">
            <Clapperboard className="h-8 w-8 text-amber-300" aria-hidden="true" />
          </div>
          <p
            className="mt-4 font-display text-2xl font-extrabold tracking-tight text-white"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Test Ad Preview
          </p>
          <p className="mt-1 text-xs font-medium text-sky-100/90">
            Outside CrazyGames · Finish in {remaining > 0 ? `${remaining}s` : 'a moment'} for your reward
          </p>

          {/* Progress strip */}
          <div className="absolute inset-x-0 bottom-0 h-1.5 bg-white/20">
            <div
              className="h-full bg-amber-400 transition-none"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
        </div>

        {/* Reward footer */}
        <div className="flex items-center justify-between gap-3 px-5 py-4">
          <div className="flex min-w-0 items-center gap-2 text-sm font-bold text-amber-300">
            <Coins className="h-4 w-4 shrink-0 stroke-[2.5]" aria-hidden="true" />
            <span className="truncate">{rewardLabel}</span>
          </div>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="shrink-0 rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/20"
            >
              Skip
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, RotateCcw, Undo2, Volume2, VolumeX } from 'lucide-react';
import { GeometricBackdrop } from './components/GeometricBackdrop';
import {
  playCompletionFeedback,
  playResetFeedback,
  playTapFeedback,
} from './lib/feedback';

type DhikrOption = 'SubhanAllah' | 'Alhamdulillah' | 'Allahu Akbar';

interface StoredState {
  dhikr: DhikrOption;
  count: number;
  soundEnabled: boolean;
}

const STORAGE_KEY = 'tasbeeh-counter-state-v2';

const DHIKR_OPTIONS: DhikrOption[] = [
  'SubhanAllah',
  'Alhamdulillah',
  'Allahu Akbar',
];

const RING_SIZE = 280;
const RING_STROKE = 8;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2 - 12;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function isDhikrOption(value: unknown): value is DhikrOption {
  return (
    value === 'SubhanAllah' ||
    value === 'Alhamdulillah' ||
    value === 'Allahu Akbar'
  );
}

function loadStoredState(): StoredState {
  const defaults: StoredState = {
    dhikr: 'SubhanAllah',
    count: 0,
    soundEnabled: true,
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<StoredState>;
    const dhikr = isDhikrOption(parsed.dhikr) ? parsed.dhikr : 'SubhanAllah';
    const count =
      typeof parsed.count === 'number' && Number.isFinite(parsed.count) && parsed.count >= 0
        ? Math.floor(parsed.count)
        : 0;
    const soundEnabled =
      typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true;
    return { dhikr, count, soundEnabled };
  } catch {
    return defaults;
  }
}

export default function App() {
  const [dhikr, setDhikr] = useState<DhikrOption>(() => loadStoredState().dhikr);
  const [count, setCount] = useState<number>(() => loadStoredState().count);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(
    () => loadStoredState().soundEnabled
  );
  const [confirmingReset, setConfirmingReset] = useState<boolean>(false);
  const [lastResetCount, setLastResetCount] = useState<number | null>(null);
  const [rippleKey, setRippleKey] = useState<number>(0);
  const [popKey, setPopKey] = useState<number>(0);
  const [milestoneBurstKey, setMilestoneBurstKey] = useState<number>(0);

  const countRef = useRef<number>(count);
  const undoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    countRef.current = count;
  }, [count]);

  useEffect(() => {
    try {
      const payload: StoredState = { dhikr, count, soundEnabled };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota or privacy-mode errors
    }
  }, [dhikr, count, soundEnabled]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
    };
  }, []);

  const clearUndoTimer = useCallback(() => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setLastResetCount(null);
  }, []);

  const handleSelectDhikr = useCallback(
    (option: DhikrOption) => {
      setDhikr(option);
      setCount(0);
      countRef.current = 0;
      setConfirmingReset(false);
      clearUndoTimer();
      setPopKey((k) => k + 1);
      playResetFeedback(soundEnabled);
    },
    [clearUndoTimer, soundEnabled]
  );

  const handleIncrement = useCallback(() => {
    setConfirmingReset(false);
    clearUndoTimer();

    const next = countRef.current + 1;
    countRef.current = next;
    setCount(next);

    const isMilestone = next === 33 || next === 99;
    if (isMilestone) {
      playCompletionFeedback(soundEnabled);
      setMilestoneBurstKey((k) => k + 1);
    } else {
      playTapFeedback(soundEnabled);
    }

    setRippleKey((k) => k + 1);
    setPopKey((k) => k + 1);
  }, [clearUndoTimer, soundEnabled]);

  const handleRequestReset = useCallback(() => {
    if (countRef.current === 0) return;
    setConfirmingReset(true);
  }, []);

  const handleCancelReset = useCallback(() => {
    setConfirmingReset(false);
  }, []);

  const handleConfirmReset = useCallback(() => {
    const previous = countRef.current;
    countRef.current = 0;
    setCount(0);
    setConfirmingReset(false);
    setLastResetCount(previous);
    playResetFeedback(soundEnabled);

    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
    }
    undoTimerRef.current = window.setTimeout(() => {
      setLastResetCount(null);
      undoTimerRef.current = null;
    }, 5000);
  }, [soundEnabled]);

  const handleUndoReset = useCallback(() => {
    if (lastResetCount === null) return;
    countRef.current = lastResetCount;
    setCount(lastResetCount);
    clearUndoTimer();
  }, [clearUndoTimer, lastResetCount]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const targetEl = event.target as HTMLElement | null;
      const tagName = targetEl?.tagName;
      if (tagName === 'BUTTON' || tagName === 'INPUT' || tagName === 'TEXTAREA') {
        return;
      }
      if (event.code === 'Space' || event.code === 'Enter') {
        event.preventDefault();
        handleIncrement();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleIncrement]);

  // Smooth natural milestones: 0 -> 33 first, then 34 -> 99
  const activeGoal = count <= 33 ? 33 : count <= 99 ? 99 : null;
  const progressFraction =
    activeGoal !== null ? Math.min(1, count / activeGoal) : 1;
  const dashOffset = RING_CIRCUMFERENCE * (1 - progressFraction);
  const isMilestoneNow = count === 33 || count === 99;

  const digitCount = String(count).length;
  const numberSizeClass =
    digitCount <= 2
      ? 'text-[5.25rem] sm:text-[6.5rem]'
      : digitCount === 3
        ? 'text-[4.25rem] sm:text-[5.25rem]'
        : digitCount === 4
          ? 'text-[3.4rem] sm:text-[4.15rem]'
          : 'text-[2.65rem] sm:text-[3.25rem]';

  // Perimeter bead markers (33 beads reflecting exact progress up to 33, then proportional to 99)
  const beadCount = 33;
  const filledBeads =
    activeGoal === 33
      ? count
      : activeGoal === 99
        ? Math.round((count / 99) * 33)
        : 33;
  const beads = Array.from({ length: beadCount }, (_, idx) => {
    const angle = (idx / beadCount) * 2 * Math.PI - Math.PI / 2;
    const outerR = RING_SIZE / 2 - 4;
    const x = RING_SIZE / 2 + outerR * Math.cos(angle);
    const y = RING_SIZE / 2 + outerR * Math.sin(angle);
    return { idx, x, y, filled: idx < filledBeads };
  });

  return (
    <div className="tasbeeh-backdrop relative flex min-h-dvh flex-col overflow-x-clip">
      <GeometricBackdrop />

      {/* Compact single-row top header with explicit Sound ON/OFF button */}
      <header className="relative z-10 mx-auto flex h-15 w-full max-w-4xl items-center justify-between px-4 sm:h-16 sm:px-8">
        <span
          className="whitespace-nowrap shrink-0 text-[1.4rem] font-semibold tracking-[-0.02em] text-[#0B2B1E]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Tasbeeh
        </span>

        <button
          type="button"
          onClick={() => setSoundEnabled((prev) => !prev)}
          aria-pressed={soundEnabled}
          aria-label={soundEnabled ? 'Turn sound off' : 'Turn sound on'}
          className={`inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap shrink-0 rounded-full border px-3.5 text-sm font-semibold transition-all duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D7A4E] focus-visible:ring-offset-2 ${
            soundEnabled
              ? 'border-[#0D7A4E]/30 bg-[#E7F4EC] text-[#0B5E3C] hover:bg-[#DCEFE4]'
              : 'border-[#CFE0D6] bg-white text-[#526E62] hover:bg-[#F1F7F4]'
          }`}
        >
          {soundEnabled ? (
            <Volume2 className="h-4.5 w-4.5 shrink-0" />
          ) : (
            <VolumeX className="h-4.5 w-4.5 shrink-0" />
          )}
          <span>{soundEnabled ? 'Sound ON' : 'Sound OFF'}</span>
        </button>
      </header>

      {/* Main centered interactive sanctuary */}
      <main className="relative z-10 mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-between gap-4 px-4 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:justify-center sm:gap-7 sm:px-6 sm:py-6">
        {/* 3 selectable Dhikr options at the top */}
        <div
          role="group"
          aria-label="Select dhikr"
          className="grid w-full max-w-[440px] grid-cols-3 gap-1 rounded-2xl border border-[#D4E6DB] bg-white/95 p-1 shadow-[0_2px_12px_rgba(11,43,30,0.04)]"
        >
          {DHIKR_OPTIONS.map((option) => {
            const isSelected = dhikr === option;
            return (
              <button
                key={option}
                type="button"
                onClick={() => handleSelectDhikr(option)}
                aria-pressed={isSelected}
                className={`flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-xl px-1.5 text-[12.5px] font-semibold transition-all duration-150 sm:px-3 sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D7A4E] focus-visible:ring-offset-1 ${
                  isSelected
                    ? 'bg-[#0D7A4E] text-white shadow-[0_2px_8px_rgba(13,122,78,0.28)]'
                    : 'text-[#395B4D] hover:bg-[#EEF6F1] hover:text-[#0B2B1E]'
                }`}
              >
                {option}
              </button>
            );
          })}
        </div>

        {/* Selected Dhikr name in big text above the counter */}
        <div className="flex flex-col items-center text-center">
          <h1
            className="text-balance text-[2.1rem] font-semibold leading-[1.12] tracking-[-0.025em] text-[#0B2B1E] sm:text-[2.75rem]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {dhikr}
          </h1>
        </div>

        {/* Center Focal Anchor: Luminous White Dial & Big Number */}
        <section
          aria-label="Current count"
          className="relative flex flex-col items-center justify-center"
        >
          <div className="relative flex h-[238px] w-[238px] items-center justify-center sm:h-[296px] sm:w-[296px]">
            {/* Expanding tactile ripple on tap */}
            {rippleKey > 0 && (
              <span
                key={rippleKey}
                aria-hidden="true"
                className="animate-ripple pointer-events-none absolute inset-3 rounded-full border-2 border-[#0D7A4E]/40"
              />
            )}

            {/* Extra celebratory ring pulse at 33 or 99 */}
            {milestoneBurstKey > 0 && (
              <span
                key={`milestone-${milestoneBurstKey}`}
                aria-hidden="true"
                className="animate-ripple pointer-events-none absolute inset-0 rounded-full border-[3px] border-[#0D7A4E]/60"
              />
            )}

            {/* Pure white circular counter surface */}
            <div className="absolute inset-4 rounded-full bg-white shadow-[0_18px_48px_rgba(11,43,30,0.09),0_2px_8px_rgba(13,122,78,0.05)] sm:inset-5" />

            {/* Precision SVG bead ring & emerald progress arc */}
            <svg
              viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
              className="relative z-10 h-full w-full"
              aria-hidden="true"
            >
              {beads.map((bead) => (
                <circle
                  key={bead.idx}
                  cx={bead.x}
                  cy={bead.y}
                  r={bead.filled ? 2.5 : 1.75}
                  className={
                    bead.filled
                      ? 'fill-[#0D7A4E] transition-colors duration-150'
                      : 'fill-[#C8DFD1] transition-colors duration-150'
                  }
                />
              ))}

              {/* Track circle */}
              <circle
                cx={RING_SIZE / 2}
                cy={RING_SIZE / 2}
                r={RING_RADIUS}
                fill="none"
                stroke="#E4F0E8"
                strokeWidth={RING_STROKE}
              />

              {/* Active progress arc */}
              <circle
                cx={RING_SIZE / 2}
                cy={RING_SIZE / 2}
                r={RING_RADIUS}
                fill="none"
                stroke={isMilestoneNow ? '#0A5E3B' : '#0D7A4E'}
                strokeWidth={isMilestoneNow ? RING_STROKE + 1.5 : RING_STROKE}
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={dashOffset}
                transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
                style={{
                  transition: 'stroke-dashoffset 180ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              />
            </svg>

            {/* Giant centered numeral */}
            <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center px-5 text-center">
              <div
                key={popKey}
                aria-live="polite"
                aria-atomic="true"
                className={`animate-count-pop select-none font-bold leading-none tracking-[-0.04em] tabular-nums text-[#0B2B1E] ${numberSizeClass}`}
              >
                {count}
              </div>

              <div className="mt-2 flex min-h-[20px] items-center justify-center text-sm font-medium">
                {isMilestoneNow ? (
                  <span className="font-semibold text-[#0D7A4E]">
                    {count} completed
                  </span>
                ) : activeGoal !== null ? (
                  <span className="tabular-nums text-[#4A6B5D]">
                    {count} of {activeGoal}
                  </span>
                ) : (
                  <span className="text-[#4A6B5D]">Total count</span>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Bottom Thumb-Zone Controls */}
        <div className="flex w-full max-w-[360px] flex-col items-center gap-4">
          {/* Big Green Tap Button */}
          <button
            type="button"
            onClick={handleIncrement}
            style={{ touchAction: 'manipulation' }}
            className="group relative flex h-24 w-full cursor-pointer select-none items-center justify-center gap-3 rounded-[2rem] bg-gradient-to-b from-[#118C5A] to-[#0B6B44] text-white shadow-[0_14px_30px_rgba(13,122,78,0.28),inset_0_1px_0_rgba(255,255,255,0.22)] transition-transform duration-100 ease-out hover:from-[#129660] hover:to-[#0A623E] active:scale-[0.96] active:shadow-[0_6px_16px_rgba(13,122,78,0.26)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0D7A4E]/35 sm:h-28"
          >
            <Plus className="h-8 w-8 stroke-[2.75] transition-transform duration-150 group-active:scale-90 sm:h-9 sm:w-9" />
            <span className="text-[1.85rem] font-bold tracking-[-0.02em] sm:text-[2.1rem]">
              Count
            </span>
          </button>

          {/* Reset Button Row (with inline safe confirmation) */}
          <div className="flex min-h-[52px] w-full flex-col items-center justify-center">
            {confirmingReset ? (
              <div className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#CBE0D3] bg-white px-4 py-2 shadow-xs">
                <span className="whitespace-nowrap text-sm font-semibold text-[#0B2B1E]">
                  Reset to 0?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCancelReset}
                    className="min-h-[44px] whitespace-nowrap rounded-xl px-4 text-sm font-semibold text-[#4A6B5D] transition-colors hover:bg-[#EEF6F1] hover:text-[#0B2B1E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D7A4E]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmReset}
                    className="min-h-[44px] whitespace-nowrap rounded-xl bg-[#0B2B1E] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#144330] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B2B1E] focus-visible:ring-offset-1"
                  >
                    Reset
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleRequestReset}
                  disabled={count === 0}
                  className="inline-flex min-h-[48px] min-w-[160px] items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[#C6DDD0] bg-white px-6 text-base font-semibold text-[#175038] shadow-[0_2px_8px_rgba(11,43,30,0.04)] transition-all duration-150 hover:border-[#0D7A4E]/45 hover:bg-[#EEF6F1] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:border-[#C6DDD0] disabled:hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D7A4E] focus-visible:ring-offset-2"
                >
                  <RotateCcw className="h-4.5 w-4.5 stroke-[2.2]" />
                  <span>Reset</span>
                </button>

                {lastResetCount !== null && (
                  <button
                    type="button"
                    onClick={handleUndoReset}
                    className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap text-sm font-medium text-[#0D7A4E] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D7A4E]"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    <span>Undo reset ({lastResetCount})</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

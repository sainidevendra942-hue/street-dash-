/**
 * CrazyGames HTML5 SDK v3 wrapper with clean fallback test mode
 * when the game is opened outside CrazyGames (or when the SDK is blocked).
 */

type CrazyGamesEnvironment = 'crazygames' | 'local' | 'disabled';

interface CrazyGamesAdCallbacks {
  adStarted?: () => void;
  adFinished?: () => void;
  adError?: (error: unknown, errorData?: unknown) => void;
}

interface CrazyGamesSDK {
  environment?: CrazyGamesEnvironment;
  init: () => Promise<void>;
  ad?: {
    requestAd: (type: 'midgame' | 'rewarded', callbacks?: CrazyGamesAdCallbacks) => void;
  };
  game?: {
    gameplayStart: () => void;
    gameplayStop: () => void;
  };
}

declare global {
  interface Window {
    CrazyGames?: {
      SDK?: CrazyGamesSDK;
    };
  }
}

export interface RewardedAdHandlers {
  onAdStarted: () => void;
  onAdFinished: () => void;
  onAdError: (error?: unknown) => void;
  onFallbackTestMode: () => void;
}

let initPromise: Promise<CrazyGamesEnvironment> | null = null;
let initialized = false;
let currentEnv: CrazyGamesEnvironment = 'disabled';
let gameplayActive = false;

function getSdk(): CrazyGamesSDK | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.CrazyGames?.SDK;
}

export function initCrazyGames(): Promise<CrazyGamesEnvironment> {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const sdk = getSdk();
    if (!sdk || typeof sdk.init !== 'function') {
      currentEnv = 'disabled';
      initialized = true;
      return currentEnv;
    }

    try {
      await sdk.init();
      const env = sdk.environment;
      if (env === 'crazygames' || env === 'local') {
        currentEnv = env;
      } else {
        currentEnv = 'disabled';
      }
    } catch {
      currentEnv = 'disabled';
    }

    initialized = true;
    return currentEnv;
  })();

  return initPromise;
}

export function getCrazyGamesEnvironment(): CrazyGamesEnvironment {
  return currentEnv;
}

export function isCrazyGamesReady(): boolean {
  return initialized && (currentEnv === 'crazygames' || currentEnv === 'local');
}

export function gameplayStart(): void {
  if (!isCrazyGamesReady()) return;
  if (gameplayActive) return;
  const sdk = getSdk();
  if (!sdk?.game?.gameplayStart) return;
  try {
    sdk.game.gameplayStart();
    gameplayActive = true;
  } catch {
    // Ignore SDK errors safely
  }
}

export function gameplayStop(): void {
  if (!isCrazyGamesReady()) return;
  if (!gameplayActive) return;
  const sdk = getSdk();
  if (!sdk?.game?.gameplayStop) return;
  try {
    sdk.game.gameplayStop();
    gameplayActive = false;
  } catch {
    // Ignore SDK errors safely
  }
}

/**
 * Triggers a CrazyGames v3 rewarded ad when running on CrazyGames or with ?useLocalSdk=true.
 * Only triggers `onAdFinished` when the SDK reports completion.
 * Falls back cleanly to `onFallbackTestMode` when opened outside CrazyGames.
 */
export function requestRewardedAd(handlers: RewardedAdHandlers): void {
  const sdk = getSdk();
  if (!isCrazyGamesReady() || !sdk?.ad?.requestAd) {
    handlers.onFallbackTestMode();
    return;
  }

  let settled = false;
  let started = false;

  try {
    sdk.ad.requestAd('rewarded', {
      adStarted: () => {
        if (started || settled) return;
        started = true;
        handlers.onAdStarted();
      },
      adFinished: () => {
        if (settled) return;
        settled = true;
        handlers.onAdFinished();
      },
      adError: (error) => {
        if (settled) return;
        settled = true;
        handlers.onAdError(error);
      },
    });
  } catch (err) {
    if (!settled) {
      settled = true;
      handlers.onAdError(err);
    }
  }
}

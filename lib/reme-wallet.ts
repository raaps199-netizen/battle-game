export type RemeWallet = {
  balances: Record<string, number>;
  extraTimeTokens: Record<string, number>;
};

export const REME_CORRECT_REWARD = 10;
export const REME_EXTRA_TIME_PRICE = 20;
export const REME_EXTRA_TIME_MS = 5_000;

const STORAGE_KEY = "battle-game:reme-wallet:v1";

const emptyWallet = (): RemeWallet => ({ balances: {}, extraTimeTokens: {} });

export function playerWalletKey(name: string): string {
  return name.trim().normalize("NFKC").toLocaleLowerCase().replace(/\\s+/g, " ") || "pemain";
}

function cleanCounts(value: unknown): Record<string, number> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};

  return Object.fromEntries(
    Object.entries(value).flatMap(([key, raw]) => {
      const count = Number(raw);
      if (!key || !Number.isSafeInteger(count) || count < 0) return [];
      return [[key, count]];
    }),
  );
}

export function readRemeWallet(): RemeWallet {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyWallet();

    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return emptyWallet();

    const value = parsed as Record<string, unknown>;
    return {
      balances: cleanCounts(value.balances),
      extraTimeTokens: cleanCounts(value.extraTimeTokens),
    };
  } catch {
    return emptyWallet();
  }
}

export function saveRemeWallet(wallet: RemeWallet): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(wallet));
  } catch {
    // Keep the match playable when browser storage is unavailable or full.
  }
}

export function addRemePoints(wallet: RemeWallet, playerName: string, amount: number): RemeWallet {
  if (!Number.isSafeInteger(amount) || amount <= 0) return wallet;

  const key = playerWalletKey(playerName);
  const current = wallet.balances[key] ?? 0;

  return {
    ...wallet,
    balances: { ...wallet.balances, [key]: current + amount },
  };
}

export function buyExtraTimeToken(wallet: RemeWallet, playerName: string): RemeWallet | null {
  const key = playerWalletKey(playerName);
  const balance = wallet.balances[key] ?? 0;

  if (balance < REME_EXTRA_TIME_PRICE) return null;

  return {
    balances: { ...wallet.balances, [key]: balance - REME_EXTRA_TIME_PRICE },
    extraTimeTokens: {
      ...wallet.extraTimeTokens,
      [key]: (wallet.extraTimeTokens[key] ?? 0) + 1,
    },
  };
}

export function useExtraTimeToken(wallet: RemeWallet, playerName: string): RemeWallet | null {
  const key = playerWalletKey(playerName);
  const tokens = wallet.extraTimeTokens[key] ?? 0;

  if (tokens <= 0) return null;

  return {
    ...wallet,
    extraTimeTokens: { ...wallet.extraTimeTokens, [key]: tokens - 1 },
  };
}

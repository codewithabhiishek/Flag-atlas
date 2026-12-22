import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useCallback,
} from "react";
import { reviewCard, newCard } from "@/lib/spacedRepetition";

// today() as a function so it's evaluated at call-time, not module load-time.
// A module-level `const today = new Date()...` would be stale if the app runs
// past midnight without a refresh.
// Use the player's local calendar day. `toISOString()` uses UTC, which can
// incorrectly change a streak around local midnight in non-UTC time zones.
const today = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
};

const KEY = "flagatlas.progress.v1";

function initial() {
  return {
    xp: 0,
    streak: 0,
    lastPlayed: null,
    flags: {},
    stats: { answered: 0, correct: 0, timePlayedMs: 0 },
    leaderboards: {},
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const base = initial();
    return {
      ...base,
      ...parsed,
      flags: parsed.flags && typeof parsed.flags === "object" && !Array.isArray(parsed.flags) ? parsed.flags : base.flags,
      stats: parsed.stats && typeof parsed.stats === "object" && !Array.isArray(parsed.stats) ? { ...base.stats, ...parsed.stats } : base.stats,
      leaderboards:
        parsed.leaderboards && typeof parsed.leaderboards === "object" && !Array.isArray(parsed.leaderboards)
          ? parsed.leaderboards
          : base.leaderboards,
    };
  } catch (e) {}
  return null;
}

const Ctx = createContext(null);

export function ProgressProvider({ children }) {
  const [state, setState] = useState(() => load() || initial());

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {}
  }, [state]);

  const calculateStreak = (s) => {
    const t = today();
    if (s.lastPlayed === t) return { streak: s.streak || 1, lastPlayed: t };
    let streak = s.streak;
    if (s.lastPlayed) {
      const diff = Math.round(
        (new Date(t) - new Date(s.lastPlayed)) / 86400000,
      );
      streak = diff === 1 ? (s.streak || 0) + 1 : 1;
    } else {
      streak = 1;
    }
    return { streak, lastPlayed: t };
  };

  const touchStreak = useCallback(() => {
    setState((s) => {
      const streakInfo = calculateStreak(s);
      if (s.lastPlayed === streakInfo.lastPlayed && s.streak === streakInfo.streak) return s;
      return { ...s, ...streakInfo };
    });
  }, []);

  const record = useCallback(
    (code, { correct, quality, xpGain = 0, timeMs = 0 }) => {
      setState((s) => {
        const streakInfo = calculateStreak(s);
        const prev = s.flags[code] || {
          seen: 0,
          correct: 0,
          wrong: 0,
          sr: newCard(),
        };
        // `correct` is the authoritative result used by the app-wide stats.
        // Keep the spaced-repetition result aligned with it: a partial or
        // incorrect attempt must never increase the consecutive-correct
        // streak that unlocks mastery.
        const requestedQuality = Number.isFinite(quality) ? quality : correct ? 5 : 2;
        const reviewQuality = correct
          ? Math.min(5, Math.max(3, requestedQuality))
          : Math.min(2, Math.max(0, requestedQuality));
        const sr = reviewCard(prev.sr, reviewQuality);
        const flags = {
          ...s.flags,
          [code]: {
            seen: prev.seen + 1,
            correct: prev.correct + (correct ? 1 : 0),
            wrong: prev.wrong + (correct ? 0 : 1),
            sr,
          },
        };
        const safeTimeMs = Number.isFinite(timeMs) ? Math.max(0, timeMs) : 0;
        const stats = {
          answered: (s.stats?.answered || 0) + 1,
          correct: (s.stats?.correct || 0) + (correct ? 1 : 0),
          timePlayedMs: (s.stats?.timePlayedMs || 0) + safeTimeMs,
        };
        return {
          ...s,
          ...streakInfo,
          xp: Math.max(0, (s.xp || 0) + (xpGain || 0)),
          flags,
          stats,
        };
      });
    },
    [],
  );

  const recordLeaderboard = useCallback((region, score) => {
    setState((s) => {
      const list = (s.leaderboards[region] || []).slice();
      list.push({ score, date: today() });
      list.sort((a, b) => b.score - a.score);
      return {
        ...s,
        leaderboards: { ...s.leaderboards, [region]: list.slice(0, 10) },
      };
    });
  }, []);

  const reset = useCallback(() => setState(initial()), []);

  const value = useMemo(
    () => ({ state, touchStreak, record, recordLeaderboard, reset }),
    [state, touchStreak, record, recordLeaderboard, reset],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
    </Ctx.Provider>
  );
}

export function useProgress() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useProgress must be used within ProgressProvider");
  return c;
}

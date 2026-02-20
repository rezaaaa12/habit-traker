import { useEffect, useMemo, useState } from "react";
import "./App.css";

const STORAGE = {
  habits: "habit-tracker-habits-v2",
  logs: "habit-tracker-logs-v2",
  stats: "habit-tracker-user-stats-v2",
  financial: "habit-tracker-financial-link-v2",
  notifications: "habit-tracker-notifications-v1",
  rewards: "habit-tracker-rewards-v1",
  theme: "habit-tracker-theme-v1",
};

const WIN_THRESHOLD = 0.75;
const POINT_PER_DONE = 10;

const REWARDS_CATALOG = [
  { id: "r1", name: "Coffee Break", cost: 100, icon: "☕", category: "Food" },
  { id: "r2", name: "Movie Night", cost: 300, icon: "🎬", category: "Entertainment" },
  { id: "r3", name: "Cheat Meal", cost: 200, icon: "🍕", category: "Food" },
  { id: "r4", name: "Gaming Session 2h", cost: 250, icon: "🎮", category: "Entertainment" },
  { id: "r5", name: "Massage 1h", cost: 500, icon: "💆", category: "Wellness" },
  { id: "r6", name: "Buy Book", cost: 400, icon: "📚", category: "Knowledge" },
  { id: "r7", name: "Shopping Spree", cost: 1000, icon: "🛍️", category: "Shopping" },
  { id: "r8", name: "Weekend Getaway", cost: 2000, icon: "✈️", category: "Travel" },
  { id: "r9", name: "New Gadget", cost: 1500, icon: "📱", category: "Tech" },
  { id: "r10", name: "Spa Day", cost: 800, icon: "🧖", category: "Wellness" },
];

function formatDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getCategoryColor(category) {
  const colors = {
    Health: "#10b981",
    Wealth: "#f59e0b",
    Skill: "#3b82f6",
    Social: "#8b5cf6",
  };
  return colors[category] || "#6b7280";
}

function generateId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function loadHabits() {
  const parsed = loadJson(STORAGE.habits, []);
  if (!Array.isArray(parsed)) return [];
  return parsed.map((habit) => ({
    id: String(habit.id),
    name: String(habit.name),
    category: String(habit.category || "Health"),
    type: String(habit.type || "binary"),
    target_value: Number(habit.target_value || 1),
    frequency_rule: habit.frequency_rule || { kind: "daily", times_per_week: 7, every_n_days: 1 },
    created_at: Number(habit.created_at || Date.now()),
  }));
}

function loadLogs() {
  const parsed = loadJson(STORAGE.logs, []);
  if (!Array.isArray(parsed)) return [];
  return parsed.map((log) => ({
    id: String(log.id),
    habit_id: String(log.habit_id),
    actual_value: Number(log.actual_value || 0),
    status: String(log.status || "missed"),
    notes: String(log.notes || ""),
    created_at: Number(log.created_at || Date.now()),
    date_key: String(log.date_key || formatDateKey(new Date(log.created_at || Date.now()))),
    completed_hour: Number(log.completed_hour || -1),
  }));
}

function loadStats() {
  return loadJson(STORAGE.stats, {
    user_id: "local-user",
    total_points: 0,
    level: 1,
    current_streak: 0,
    best_streak: 0,
  });
}

function loadFinancialLink() {
  const parsed = loadJson(STORAGE.financial, []);
  if (!Array.isArray(parsed)) return [];
  return parsed;
}

function loadNotificationSettings() {
  return loadJson(STORAGE.notifications, {
    enabled: false,
    times: ["07:00", "20:00"],
    lastReminderKey: "",
    lastStreakAlertKey: "",
  });
}

function loadRewards() {
  const parsed = loadJson(STORAGE.rewards, []);
  if (!Array.isArray(parsed)) return [];
  return parsed.map((reward) => ({
    id: String(reward.id),
    reward_id: String(reward.reward_id),
    purchased_at: Number(reward.purchased_at || Date.now()),
    used: Boolean(reward.used),
  }));
}

function getStartOfWeek(date) {
  const copy = new Date(date);
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function getDayDiff(a, b) {
  const left = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime();
  const right = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime();
  return Math.floor((left - right) / 86400000);
}

function getLogForDate(logs, habitId, dateKey) {
  return logs.find((log) => log.habit_id === habitId && log.date_key === dateKey);
}

function isHabitDueOnDate(habit, date, logs) {
  const rule = habit.frequency_rule || { kind: "daily" };

  if (rule.kind === "daily") return true;

  if (rule.kind === "interval") {
    const createdDate = new Date(habit.created_at);
    const diff = getDayDiff(date, createdDate);
    const interval = Math.max(1, Number(rule.every_n_days || 1));
    return diff >= 0 && diff % interval === 0;
  }

  if (rule.kind === "weekly") {
    const timesPerWeek = Math.max(1, Math.min(7, Number(rule.times_per_week || 1)));
    const startOfWeek = getStartOfWeek(date);
    const endBoundary = new Date(date);
    endBoundary.setHours(23, 59, 59, 999);

    const doneCount = logs.filter((log) => {
      if (log.habit_id !== habit.id || log.status !== "done") return false;
      const logDate = new Date(log.created_at);
      return logDate >= startOfWeek && logDate <= endBoundary;
    }).length;

    return doneCount < timesPerWeek;
  }

  return true;
}

function calculateHabitStreak(habit, logs, today) {
  let streak = 0;
  const cursor = new Date(today);

  for (let guard = 0; guard < 365; guard += 1) {
    const key = formatDateKey(cursor);
    const due = isHabitDueOnDate(habit, cursor, logs);

    if (!due) {
      cursor.setDate(cursor.getDate() - 1);
      continue;
    }

    const log = getLogForDate(logs, habit.id, key);
    if (!log || log.status !== "done") {
      break;
    }

    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
}

function calculateHabitBestRecord(habit, logs) {
  const doneDates = logs
    .filter((log) => log.habit_id === habit.id && log.status === "done")
    .map((log) => log.date_key)
    .sort();

  if (doneDates.length === 0) return 0;

  let best = 1;
  let run = 1;

  for (let i = 1; i < doneDates.length; i += 1) {
    const prev = new Date(doneDates[i - 1]);
    const curr = new Date(doneDates[i]);
    const diff = Math.round((curr - prev) / 86400000);

    if (diff === 1) {
      run += 1;
      best = Math.max(best, run);
    } else if (diff > 1) {
      run = 1;
    }
  }

  return best;
}

function getConsecutiveMissedDueDays(habit, logs, today) {
  let missed = 0;
  const cursor = new Date(today);

  for (let guard = 0; guard < 30; guard += 1) {
    const key = formatDateKey(cursor);
    const due = isHabitDueOnDate(habit, cursor, logs);
    if (due) {
      const log = getLogForDate(logs, habit.id, key);
      if (!log || log.status !== "done") {
        missed += 1;
      } else {
        break;
      }
    }
    cursor.setDate(cursor.getDate() - 1);
  }

  return missed;
}

function upsertLog(logs, habitId, dateKey, payload) {
  const existing = logs.find((log) => log.habit_id === habitId && log.date_key === dateKey);
  if (existing) {
    return logs.map((log) => {
      if (log.id !== existing.id) return log;
      return { ...log, ...payload };
    });
  }

  return [
    ...logs,
    {
      id: generateId(),
      habit_id: habitId,
      actual_value: 0,
      status: "missed",
      notes: "",
      created_at: Date.now(),
      date_key: dateKey,
      completed_hour: -1,
      ...payload,
    },
  ];
}

function getLastNDates(total, today) {
  return Array.from({ length: total }).map((_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (total - 1 - index));
    return date;
  });
}

function completionRateByDate(habits, logs, date) {
  const dateKey = formatDateKey(date);
  const dueHabits = habits.filter((habit) => isHabitDueOnDate(habit, date, logs));
  if (dueHabits.length === 0) return 0;

  const doneCount = dueHabits.filter((habit) => {
    const log = getLogForDate(logs, habit.id, dateKey);
    return log && log.status === "done";
  }).length;

  return doneCount / dueHabits.length;
}

function calculateStats(habits, logs, today) {
  const doneCount = logs.filter((log) => log.status === "done").length;
  const totalPoints = doneCount * POINT_PER_DONE;
  const level = Math.max(1, Math.floor(totalPoints / 500) + 1);

  let currentStreak = 0;
  const cursor = new Date(today);
  while (true) {
    const rate = completionRateByDate(habits, logs, cursor);
    if (rate < WIN_THRESHOLD) break;
    currentStreak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  let bestStreak = 0;
  let run = 0;
  const start = new Date(today);
  start.setDate(start.getDate() - 180);

  for (let i = 0; i <= 180; i += 1) {
    const date = new Date(start);
    date.setDate(start.getDate() + i);
    const rate = completionRateByDate(habits, logs, date);
    if (rate >= WIN_THRESHOLD) {
      run += 1;
      bestStreak = Math.max(bestStreak, run);
    } else {
      run = 0;
    }
  }

  return {
    user_id: "local-user",
    total_points: totalPoints,
    level,
    current_streak: currentStreak,
    best_streak: bestStreak,
  };
}

export default function App() {
  const backendUrl = (import.meta.env.VITE_BACKEND_URL || "").trim();
  const today = new Date();
  const todayKey = formatDateKey(today);
  const formattedToday = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(today);

  const [name, setName] = useState("");
  const [category, setCategory] = useState("Health");
  const [type, setType] = useState("binary");
  const [targetValue, setTargetValue] = useState(1);
  const [frequencyKind, setFrequencyKind] = useState("daily");
  const [timesPerWeek, setTimesPerWeek] = useState(3);
  const [everyNDays, setEveryNDays] = useState(2);

  const [habits, setHabits] = useState(() => loadHabits());
  const [logs, setLogs] = useState(() => loadLogs());
  const [userStats, setUserStats] = useState(() => loadStats());
  const [financialLink, setFinancialLink] = useState(() => loadFinancialLink());
  const [notificationSettings, setNotificationSettings] = useState(() => loadNotificationSettings());
  const [purchasedRewards, setPurchasedRewards] = useState(() => loadRewards());
  const [reminderTimeDraft, setReminderTimeDraft] = useState("08:00");
  const [telegramTestStatus, setTelegramTestStatus] = useState("");

  const [numericDraft, setNumericDraft] = useState({});
  const [noteDraft, setNoteDraft] = useState({});
  const [runningTimer, setRunningTimer] = useState({});
  const [stackingPrompt, setStackingPrompt] = useState("");
  const [financialDraft, setFinancialDraft] = useState({});
  const [theme, setTheme] = useState(() => loadJson(STORAGE.theme, "light"));
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    saveJson(STORAGE.theme, theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === "light" ? "dark" : "light"));
  };

  useEffect(() => {
    const intervalId = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    saveJson(STORAGE.notifications, notificationSettings);
  }, [notificationSettings]);

  useEffect(() => {
    const nextStats = calculateStats(habits, logs, today);
    setUserStats(nextStats);
    saveJson(STORAGE.stats, nextStats);
  }, [habits, logs, today]);

  const stats = useMemo(() => {
    const dueToday = habits.filter((habit) => isHabitDueOnDate(habit, today, logs));
    const total = dueToday.length;
    const done = dueToday.filter((habit) => {
      const log = getLogForDate(logs, habit.id, todayKey);
      return log && log.status === "done";
    }).length;

    const rateValue = total > 0 ? done / total : 0;
    const rate = `${Math.round(rateValue * 100)}%`;
    return { total, done, rate, rateValue };
  }, [habits, logs, today, todayKey]);

  const notificationPermission =
    typeof Notification !== "undefined" ? Notification.permission : "unsupported";

  const habitsWithMetrics = useMemo(() => {
    return habits.map((habit) => {
      const streak = calculateHabitStreak(habit, logs, today);
      const record = calculateHabitBestRecord(habit, logs);
      const missedDueDays = getConsecutiveMissedDueDays(habit, logs, today);
      const todayLog = getLogForDate(logs, habit.id, todayKey);
      const isDueToday = isHabitDueOnDate(habit, today, logs);

      return {
        ...habit,
        streak,
        record,
        missedDueDays,
        dangerMissTwice: missedDueDays >= 2,
        todayLog,
        isDueToday,
      };
    });
  }, [habits, logs, today, todayKey]);

  const dangerHabitCount = useMemo(
    () => habitsWithMetrics.filter((habit) => habit.dangerMissTwice).length,
    [habitsWithMetrics]
  );

  const weeklyView = useMemo(() => {
    return getLastNDates(7, today).map((date) => {
      const rate = completionRateByDate(habits, logs, date);
      return {
        key: formatDateKey(date),
        dayLabel: new Intl.DateTimeFormat("id-ID", { weekday: "short" }).format(date),
        percentage: Math.round(rate * 100),
        isWin: rate >= WIN_THRESHOLD,
      };
    });
  }, [habits, logs, today]);

  const monthlyTarget = useMemo(() => {
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);

    let due = 0;
    let done = 0;

    for (let d = new Date(monthStart); d <= monthEnd; d.setDate(d.getDate() + 1)) {
      for (const habit of habits) {
        if (isHabitDueOnDate(habit, d, logs)) {
          due += 1;
          const log = getLogForDate(logs, habit.id, formatDateKey(d));
          if (log && log.status === "done") done += 1;
        }
      }
    }

    const progress = due > 0 ? Math.round((done / due) * 100) : 0;
    return { due, done, progress };
  }, [habits, logs, today]);

  const trendData = useMemo(() => {
    const byDay = [0, 0, 0, 0, 0, 0, 0];
    const byHour = Array.from({ length: 24 }, () => 0);

    for (const log of logs) {
      if (log.status !== "done") continue;
      const date = new Date(log.created_at);
      byDay[date.getDay()] += 1;
      if (log.completed_hour >= 0 && log.completed_hour <= 23) {
        byHour[log.completed_hour] += 1;
      }
    }

    const dayNames = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
    const bestDay = dayNames[byDay.indexOf(Math.max(...byDay))] || "-";
    const leastDay = dayNames[byDay.indexOf(Math.min(...byDay))] || "-";
    const bestHour = byHour.indexOf(Math.max(...byHour));

    return { bestDay, leastDay, bestHour };
  }, [logs]);

  const heatmapData = useMemo(() => {
    const end = new Date(today);
    const start = new Date(end);
    start.setDate(start.getDate() - 364);

    const days = [];
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const dateKey = formatDateKey(d);
      const rate = completionRateByDate(habits, logs, new Date(d));
      const dueHabits = habits.filter((habit) => isHabitDueOnDate(habit, new Date(d), logs));
      const doneCount = dueHabits.filter((habit) => {
        const log = getLogForDate(logs, habit.id, dateKey);
        return log && log.status === "done";
      }).length;

      days.push({
        date: new Date(d),
        dateKey,
        rate,
        level: rate === 0 ? 0 : rate < 0.25 ? 1 : rate < 0.5 ? 2 : rate < 0.75 ? 3 : 4,
        dueCount: dueHabits.length,
        doneCount,
      });
    }

    return days;
  }, [habits, logs, today]);

  const financialAnalytics = useMemo(() => {
    let totalRewards = 0;
    let totalPenalties = 0;
    let netImpact = 0;

    for (const log of logs) {
      const finLink = financialLink.find((item) => item.habit_id === log.habit_id);
      if (!finLink) continue;

      if (log.status === "done") {
        totalRewards += finLink.reward_amount || 0;
      } else if (log.status === "missed") {
        totalPenalties += finLink.penalty_amount || 0;
      }
    }

    netImpact = totalRewards - totalPenalties;

    const habitsWithFinancial = habits.filter((habit) =>
      financialLink.some((item) => item.habit_id === habit.id)
    ).length;

    return {
      totalRewards,
      totalPenalties,
      netImpact,
      habitsWithFinancial,
    };
  }, [habits, logs, financialLink]);

  const persistAll = (nextHabits, nextLogs, nextFinancialLink = financialLink) => {
    setHabits(nextHabits);
    setLogs(nextLogs);
    setFinancialLink(nextFinancialLink);
    saveJson(STORAGE.habits, nextHabits);
    saveJson(STORAGE.logs, nextLogs);
    saveJson(STORAGE.financial, nextFinancialLink);
  };

  const sendBrowserNotification = (title, body, tag) => {
    if (typeof Notification === "undefined") return;
    if (Notification.permission !== "granted") return;
    new Notification(title, {
      body,
      tag,
    });
  };

  useEffect(() => {
    if (!notificationSettings.enabled) return;
    if (notificationPermission !== "granted") return;

    const nowDate = new Date(now);
    const currentHour = String(nowDate.getHours()).padStart(2, "0");
    const currentMinute = String(nowDate.getMinutes()).padStart(2, "0");
    const currentTime = `${currentHour}:${currentMinute}`;

    if (!notificationSettings.times.includes(currentTime)) return;

    const reminderKey = `${todayKey}-${currentTime}`;
    if (notificationSettings.lastReminderKey === reminderKey) return;

    const pending = Math.max(0, stats.total - stats.done);
    sendBrowserNotification(
      "Habit Reminder",
      pending > 0
        ? `Masih ada ${pending} habit due hari ini. Jaga streak kamu!`
        : "Semua habit due hari ini sudah selesai. Kerja bagus!",
      `habit-reminder-${reminderKey}`
    );

    setNotificationSettings((prev) => ({ ...prev, lastReminderKey: reminderKey }));
  }, [now, notificationPermission, notificationSettings, stats.done, stats.total, todayKey]);

  useEffect(() => {
    if (!notificationSettings.enabled) return;
    if (notificationPermission !== "granted") return;

    const dangerHabits = habitsWithMetrics.filter((habit) => habit.dangerMissTwice);
    if (dangerHabits.length === 0) return;
    if (notificationSettings.lastStreakAlertKey === todayKey) return;

    sendBrowserNotification(
      "Streak Alert",
      `${dangerHabits.length} habit rawan putus streak. Buka app dan selesaikan sekarang.`,
      `streak-alert-${todayKey}`
    );

    setNotificationSettings((prev) => ({ ...prev, lastStreakAlertKey: todayKey }));
  }, [habitsWithMetrics, notificationPermission, notificationSettings, todayKey]);

  useEffect(() => {
    if (!backendUrl) return;

    const controller = new AbortController();
    const payload = {
      dueToday: stats.total,
      doneToday: stats.done,
      dangerHabits: dangerHabitCount,
      currentStreak: userStats.current_streak,
      bestStreak: userStats.best_streak,
    };

    fetch(`${backendUrl}/api/metrics`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    }).catch(() => {});

    return () => controller.abort();
  }, [backendUrl, dangerHabitCount, stats.done, stats.total, userStats.best_streak, userStats.current_streak]);

  const requestNotificationPermission = async () => {
    if (typeof Notification === "undefined") return;
    try {
      await Notification.requestPermission();
    } catch {
      return;
    }
  };

  const toggleNotifications = () => {
    setNotificationSettings((prev) => ({ ...prev, enabled: !prev.enabled }));
  };

  const addReminderTime = () => {
    const value = reminderTimeDraft;
    if (!value) return;
    setNotificationSettings((prev) => {
      if (prev.times.includes(value)) return prev;
      return {
        ...prev,
        times: [...prev.times, value].sort(),
      };
    });
  };

  const removeReminderTime = (time) => {
    setNotificationSettings((prev) => ({
      ...prev,
      times: prev.times.filter((entry) => entry !== time),
    }));
  };

  const handleTelegramTest = async () => {
    if (!backendUrl) {
      setTelegramTestStatus("Set `VITE_BACKEND_URL` dulu agar bisa test Telegram.");
      return;
    }

    try {
      const response = await fetch(`${backendUrl}/api/telegram/test`, {
        method: "POST",
      });

      if (!response.ok) {
        setTelegramTestStatus("Gagal kirim test Telegram. Cek token/chat id di server.");
        return;
      }

      setTelegramTestStatus("Test Telegram terkirim ✅");
    } catch {
      setTelegramTestStatus("Server Telegram belum jalan / tidak bisa diakses.");
    }
  };

  const handlePurchaseReward = (reward) => {
    if (userStats.total_points < reward.cost) {
      alert(`Poin tidak cukup! Kamu perlu ${reward.cost - userStats.total_points} poin lagi.`);
      return;
    }

    const confirmation = confirm(
      `Beli reward "${reward.name}" seharga ${reward.cost} poin?\n\nSisa poin: ${userStats.total_points - reward.cost}`
    );
    if (!confirmation) return;

    const newPurchase = {
      id: generateId(),
      reward_id: reward.id,
      purchased_at: Date.now(),
      used: false,
    };

    const nextPurchased = [...purchasedRewards, newPurchase];
    setPurchasedRewards(nextPurchased);
    saveJson(STORAGE.rewards, nextPurchased);

    const nextStats = {
      ...userStats,
      total_points: userStats.total_points - reward.cost,
    };
    setUserStats(nextStats);
    saveJson(STORAGE.stats, nextStats);
  };

  const handleUseReward = (purchaseId) => {
    const nextPurchased = purchasedRewards.map((r) =>
      r.id === purchaseId ? { ...r, used: true } : r
    );
    setPurchasedRewards(nextPurchased);
    saveJson(STORAGE.rewards, nextPurchased);
  };

  const handleSetFinancialLink = (habitId, rewardAmount, penaltyAmount) => {
    const existing = financialLink.find((item) => item.habit_id === habitId);
    let nextFinancial;

    if (existing) {
      nextFinancial = financialLink.map((item) =>
        item.habit_id === habitId
          ? { ...item, reward_amount: Number(rewardAmount), penalty_amount: Number(penaltyAmount) }
          : item
      );
    } else {
      nextFinancial = [
        ...financialLink,
        {
          id: generateId(),
          habit_id: habitId,
          reward_amount: Number(rewardAmount),
          penalty_amount: Number(penaltyAmount),
        },
      ];
    }

    setFinancialLink(nextFinancial);
    saveJson(STORAGE.financial, nextFinancial);
  };

  const handleRemoveFinancialLink = (habitId) => {
    const nextFinancial = financialLink.filter((item) => item.habit_id !== habitId);
    setFinancialLink(nextFinancial);
    saveJson(STORAGE.financial, nextFinancial);
  };

  const handleExportJSON = () => {
    const exportData = {
      version: "2.0",
      exportedAt: Date.now(),
      habits,
      logs,
      userStats,
      financialLink,
      purchasedRewards,
      notificationSettings,
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `discipline-os-backup-${formatDateKey(today)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJSON = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const imported = JSON.parse(e.target.result);
        
        if (imported.habits) {
          setHabits(loadJson("temp", imported.habits));
          saveJson(STORAGE.habits, imported.habits);
        }
        if (imported.logs) {
          setLogs(loadJson("temp", imported.logs));
          saveJson(STORAGE.logs, imported.logs);
        }
        if (imported.userStats) {
          setUserStats(imported.userStats);
          saveJson(STORAGE.stats, imported.userStats);
        }
        if (imported.financialLink) {
          setFinancialLink(imported.financialLink);
          saveJson(STORAGE.financial, imported.financialLink);
        }
        if (imported.purchasedRewards) {
          setPurchasedRewards(imported.purchasedRewards);
          saveJson(STORAGE.rewards, imported.purchasedRewards);
        }
        if (imported.notificationSettings) {
          setNotificationSettings(imported.notificationSettings);
          saveJson(STORAGE.notifications, imported.notificationSettings);
        }

        alert("Data berhasil diimport! Reload halaman untuk melihat perubahan.");
      } catch {
        alert("Gagal import data. Pastikan file JSON valid.");
      }
    };
    reader.readAsText(file);
  };

  const handleExportCSV = () => {
    const headers = ["Date", "Habit Name", "Category", "Status", "Actual Value", "Notes"];
    const rows = logs.map((log) => {
      const habit = habits.find((h) => h.id === log.habit_id);
      return [
        log.date_key,
        habit?.name || "Unknown",
        habit?.category || "Unknown",
        log.status,
        log.actual_value,
        log.notes.replace(/"/g, '""'),
      ];
    });

    const csvContent = [
      headers.join(","),
      ...rows.map((row) => row.map((cell) => `"${cell}"`).join(",")),
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `discipline-os-logs-${formatDateKey(today)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const awardStackingPrompt = (habitId) => {
    const next = habitsWithMetrics.find(
      (habit) =>
        habit.id !== habitId &&
        habit.isDueToday &&
        (!habit.todayLog || habit.todayLog.status !== "done")
    );

    if (next) {
      setStackingPrompt(`Selesai! Lanjutkan dengan: ${next.name}`);
    } else {
      setStackingPrompt("Semua habit due hari ini sudah selesai. Mantap!");
    }
  };

  const handleAddHabit = (event) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;

    const newHabit = {
      id: generateId(),
      name: trimmed,
      category,
      type,
      target_value: type === "binary" ? 1 : Math.max(1, Number(targetValue || 1)),
      frequency_rule:
        frequencyKind === "daily"
          ? { kind: "daily", times_per_week: 7, every_n_days: 1 }
          : frequencyKind === "weekly"
            ? {
                kind: "weekly",
                times_per_week: Math.max(1, Math.min(7, Number(timesPerWeek || 1))),
                every_n_days: 1,
              }
            : {
                kind: "interval",
                times_per_week: 1,
                every_n_days: Math.max(1, Number(everyNDays || 2)),
              },
      created_at: Date.now(),
    };

    const nextHabits = [newHabit, ...habits];
    const nextFinancialLink = [
      ...financialLink,
      {
        id: generateId(),
        habit_id: newHabit.id,
        reward_amount: POINT_PER_DONE,
        penalty_amount: 0,
      },
    ];

    persistAll(nextHabits, logs, nextFinancialLink);

    setName("");
    setCategory("Health");
    setType("binary");
    setTargetValue(1);
    setFrequencyKind("daily");
  };

  const handleDeleteHabit = (id) => {
    const nextHabits = habits.filter((habit) => habit.id !== id);
    const nextLogs = logs.filter((log) => log.habit_id !== id);
    const nextFinancial = financialLink.filter((item) => item.habit_id !== id);
    persistAll(nextHabits, nextLogs, nextFinancial);
  };

  const handleResetToday = () => {
    const nextLogs = logs.filter((log) => log.date_key !== todayKey);
    persistAll(habits, nextLogs);
  };

  const setDoneLog = (habit, actualValue, status, noteText = undefined) => {
    const previous = getLogForDate(logs, habit.id, todayKey);

    const nextLogs = upsertLog(logs, habit.id, todayKey, {
      actual_value: actualValue,
      status,
      notes: noteText !== undefined ? noteText : previous?.notes || "",
      created_at: Date.now(),
      completed_hour: status === "done" ? new Date().getHours() : -1,
    });

    persistAll(habits, nextLogs);

    if ((!previous || previous.status !== "done") && status === "done") {
      awardStackingPrompt(habit.id);
    }
  };

  const handleBinaryToggle = (habit, checked) => {
    setDoneLog(habit, checked ? 1 : 0, checked ? "done" : "missed");
  };

  const handleNumericSave = (habit) => {
    const value = Number(numericDraft[habit.id] || 0);
    const target = Math.max(1, Number(habit.target_value || 1));
    setDoneLog(habit, value, value >= target ? "done" : "missed");
  };

  const handleTimerStartStop = (habit) => {
    const startedAt = runningTimer[habit.id];
    if (!startedAt) {
      setRunningTimer((prev) => ({ ...prev, [habit.id]: Date.now() }));
      return;
    }

    const minutes = Math.max(1, Math.round((now - startedAt) / 60000));
    const target = Math.max(1, Number(habit.target_value || 1));
    setDoneLog(habit, minutes, minutes >= target ? "done" : "missed");

    setRunningTimer((prev) => {
      const copy = { ...prev };
      delete copy[habit.id];
      return copy;
    });
  };

  const handleSaveNote = (habit) => {
    const draft = noteDraft[habit.id] || "";
    const previous = getLogForDate(logs, habit.id, todayKey);
    const nextLogs = upsertLog(logs, habit.id, todayKey, {
      actual_value: previous?.actual_value || 0,
      status: previous?.status || "missed",
      notes: draft,
      created_at: Date.now(),
      completed_hour: previous?.completed_hour || -1,
    });

    persistAll(habits, nextLogs);
  };

  const renderFrequencyLabel = (habit) => {
    const rule = habit.frequency_rule;
    if (rule.kind === "daily") return "Daily";
    if (rule.kind === "weekly") return `${rule.times_per_week}x / minggu`;
    return `Setiap ${rule.every_n_days} hari`;
  };

  const renderHabitInput = (habit) => {
    if (habit.type === "binary") {
      return (
        <label className="inline-control">
          <input
            type="checkbox"
            checked={habit.todayLog?.status === "done"}
            onChange={(event) => handleBinaryToggle(habit, event.target.checked)}
          />
          <span>{habit.todayLog?.status === "done" ? "Selesai" : "Belum"}</span>
        </label>
      );
    }

    if (habit.type === "numeric") {
      return (
        <div className="inline-control numeric-control">
          <input
            type="number"
            min="0"
            placeholder={`Target ${habit.target_value}`}
            value={numericDraft[habit.id] ?? ""}
            onChange={(event) => setNumericDraft((prev) => ({ ...prev, [habit.id]: event.target.value }))}
          />
          <button type="button" onClick={() => handleNumericSave(habit)}>
            Simpan
          </button>
        </div>
      );
    }

    const startAt = runningTimer[habit.id];
    const elapsed = startAt ? Math.max(0, Math.round((now - startAt) / 60000)) : 0;
    return (
      <div className="inline-control timer-control">
        <button type="button" onClick={() => handleTimerStartStop(habit)}>
          {startAt ? "Stop Fokus" : "Mulai Fokus"}
        </button>
        <span>{startAt ? `${elapsed} menit berjalan` : `Target ${habit.target_value} menit`}</span>
      </div>
    );
  };

  return (
    <main className="container">
      <header className="header">
        <div>
          <h1>Discipline OS</h1>
          <p>Phase 1: Core system untuk habit, frekuensi, input data, streak, dan refleksi.</p>
        </div>
        <div className="header-actions">
          <button type="button" className="theme-toggle" onClick={toggleTheme} title="Toggle theme">
            {theme === "light" ? "🌙" : "☀️"}
          </button>
          <div className="date-group">
            <div className="date">{formattedToday}</div>
            <span className={`status-pill ${stats.rateValue >= WIN_THRESHOLD ? "success" : "pending"}`}>
              {stats.rateValue >= WIN_THRESHOLD ? "Winning Day (≥75%)" : "Target Hari Ini: 75%"}
            </span>
          </div>
        </div>
      </header>

      <section className="stats-grid">
        <article className="card stat">
          <h3>Habit Due Hari Ini</h3>
          <p>{stats.total}</p>
        </article>
        <article className="card stat">
          <h3>Selesai Hari Ini</h3>
          <p>{stats.done}</p>
        </article>
        <article className="card stat">
          <h3>Poin & Level</h3>
          <p>
            {userStats.total_points} / Lv.{userStats.level}
          </p>
        </article>
      </section>

      <section className="card heatmap-section">
        <div className="list-header">
          <h2>Activity Heatmap</h2>
          <p className="section-note">365 hari terakhir - intensitas berdasarkan completion rate</p>
        </div>
        <div className="heatmap-grid">
          {heatmapData.map((day) => {
            const displayDate = day.date.toLocaleDateString("id-ID", {
              day: "numeric",
              month: "short",
              year: "numeric",
            });
            const tooltip = `${displayDate}\n${day.doneCount}/${day.dueCount} selesai (${Math.round(day.rate * 100)}%)`;
            
            return (
              <div
                key={day.dateKey}
                className={`heatmap-cell level-${day.level}`}
                title={tooltip}
                aria-label={tooltip}
              />
            );
          })}
        </div>
        <div className="heatmap-legend">
          <span className="legend-label">Kurang</span>
          <div className="heatmap-cell level-0" />
          <div className="heatmap-cell level-1" />
          <div className="heatmap-cell level-2" />
          <div className="heatmap-cell level-3" />
          <div className="heatmap-cell level-4" />
          <span className="legend-label">Maksimal</span>
        </div>
      </section>

      <section className="card rewards-section">
        <div className="list-header">
          <h2>🏆 Reward Marketplace</h2>
          <p className="section-note">
            Poin kamu: <strong>{userStats.total_points}</strong> - Beli reward sebagai motivasi!
          </p>
        </div>

        <div className="rewards-grid">
          {REWARDS_CATALOG.map((reward) => (
            <article key={reward.id} className="reward-card">
              <div className="reward-icon">{reward.icon}</div>
              <h3>{reward.name}</h3>
              <p className="reward-category">{reward.category}</p>
              <div className="reward-footer">
                <span className="reward-cost">{reward.cost} pts</span>
                <button
                  type="button"
                  onClick={() => handlePurchaseReward(reward)}
                  disabled={userStats.total_points < reward.cost}
                  className={userStats.total_points < reward.cost ? "secondary" : ""}
                >
                  {userStats.total_points < reward.cost ? "Terkunci" : "Beli"}
                </button>
              </div>
            </article>
          ))}
        </div>

        {purchasedRewards.length > 0 && (
          <>
            <h3 className="sub-title">Reward yang Sudah Dibeli</h3>
            <div className="purchased-list">
              {purchasedRewards
                .slice()
                .reverse()
                .map((purchase) => {
                  const reward = REWARDS_CATALOG.find((r) => r.id === purchase.reward_id);
                  if (!reward) return null;

                  return (
                    <div key={purchase.id} className={`purchased-item ${purchase.used ? "used" : ""}`}>
                      <span className="reward-icon">{reward.icon}</span>
                      <div className="purchased-info">
                        <strong>{reward.name}</strong>
                        <span className="purchased-date">
                          {new Date(purchase.purchased_at).toLocaleDateString("id-ID")}
                        </span>
                      </div>
                      {!purchase.used && (
                        <button
                          type="button"
                          className="secondary"
                          onClick={() => handleUseReward(purchase.id)}
                        >
                          Pakai
                        </button>
                      )}
                      {purchase.used && <span className="used-badge">✓ Sudah Dipakai</span>}
                    </div>
                  );
                })}
            </div>
          </>
        )}
      </section>

      <section className="card financial-section">
        <div className="list-header">
          <h2>💰 Financial Integration</h2>
          <p className="section-note">Link habits dengan reward/penalty finansial</p>
        </div>

        <div className="financial-stats">
          <div className="financial-stat-card">
            <span>Total Rewards Earned</span>
            <strong className="positive">+Rp {financialAnalytics.totalRewards.toLocaleString("id-ID")}</strong>
          </div>
          <div className="financial-stat-card">
            <span>Total Penalties</span>
            <strong className="negative">-Rp {financialAnalytics.totalPenalties.toLocaleString("id-ID")}</strong>
          </div>
          <div className="financial-stat-card">
            <span>Net Impact</span>
            <strong className={financialAnalytics.netImpact >= 0 ? "positive" : "negative"}>
              {financialAnalytics.netImpact >= 0 ? "+" : ""}
              Rp {financialAnalytics.netImpact.toLocaleString("id-ID")}
            </strong>
          </div>
          <div className="financial-stat-card">
            <span>Habits w/ Financial Link</span>
            <strong>{financialAnalytics.habitsWithFinancial} / {habits.length}</strong>
          </div>
        </div>

        <h3 className="sub-title">Set Reward & Penalty per Habit</h3>
        <div className="financial-habits-list">
          {habits.map((habit) => {
            const finLink = financialLink.find((item) => item.habit_id === habit.id);
            const draftKey = `${habit.id}-reward`;
            const draftPenaltyKey = `${habit.id}-penalty`;

            return (
              <div key={habit.id} className="financial-habit-item">
                <div className="financial-habit-info">
                  <strong>{habit.name}</strong>
                  <span className="category-badge" style={{ background: getCategoryColor(habit.category) }}>
                    {habit.category}
                  </span>
                </div>
                <div className="financial-inputs">
                  <div className="input-group">
                    <label>Reward (Rp)</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={financialDraft[draftKey] ?? finLink?.reward_amount ?? ""}
                      onChange={(e) =>
                        setFinancialDraft((prev) => ({ ...prev, [draftKey]: e.target.value }))
                      }
                    />
                  </div>
                  <div className="input-group">
                    <label>Penalty (Rp)</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={financialDraft[draftPenaltyKey] ?? finLink?.penalty_amount ?? ""}
                      onChange={(e) =>
                        setFinancialDraft((prev) => ({ ...prev, [draftPenaltyKey]: e.target.value }))
                      }
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const reward = financialDraft[draftKey] ?? finLink?.reward_amount ?? 0;
                      const penalty = financialDraft[draftPenaltyKey] ?? finLink?.penalty_amount ?? 0;
                      handleSetFinancialLink(habit.id, reward, penalty);
                    }}
                  >
                    Set
                  </button>
                  {finLink && (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => handleRemoveFinancialLink(habit.id)}
                    >
                      Hapus
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="card export-section">
        <div className="list-header">
          <h2>📥 Export & Import Data</h2>
          <p className="section-note">Backup, restore, dan export laporan</p>
        </div>

        <div className="export-actions">
          <div className="export-card">
            <div className="export-icon">📦</div>
            <div className="export-info">
              <strong>Backup Full Data (JSON)</strong>
              <p>Export semua data: habits, logs, stats, financial, rewards</p>
            </div>
            <button type="button" onClick={handleExportJSON}>
              Export JSON
            </button>
          </div>

          <div className="export-card">
            <div className="export-icon">📊</div>
            <div className="export-info">
              <strong>Export Habit Logs (CSV/Excel)</strong>
              <p>Export log untuk analisis di Excel atau Google Sheets</p>
            </div>
            <button type="button" onClick={handleExportCSV}>
              Export CSV
            </button>
          </div>

          <div className="export-card">
            <div className="export-icon">📥</div>
            <div className="export-info">
              <strong>Import dari Backup</strong>
              <p>Restore data dari file JSON backup</p>
            </div>
            <label htmlFor="import-file" className="file-button">
              Pilih File JSON
            </label>
            <input
              id="import-file"
              type="file"
              accept=".json"
              onChange={handleImportJSON}
              style={{ display: "none" }}
            />
          </div>

          <div className="export-card">
            <div className="export-icon">🖨️</div>
            <div className="export-info">
              <strong>Print Summary Report</strong>
              <p>Cetak ringkasan progress untuk arsip atau referensi</p>
            </div>
            <button type="button" onClick={() => window.print()}>
              Print Report
            </button>
          </div>
        </div>
      </section>

      <section className="card notification-card">
        <div className="list-header">
          <h2>Smart Notification (HP / Laptop)</h2>
          <button type="button" className="secondary" onClick={toggleNotifications}>
            {notificationSettings.enabled ? "Nonaktifkan" : "Aktifkan"}
          </button>
        </div>
        <p className="section-note">
          Status izin: <strong>{notificationPermission}</strong>. Gunakan browser modern, dan install sebagai PWA
          di HP agar reminder lebih nyaman.
        </p>
        <div className="notification-actions">
          <button type="button" onClick={requestNotificationPermission}>
            Izinkan Notifikasi
          </button>
          <button type="button" className="secondary" onClick={handleTelegramTest}>
            Test Telegram
          </button>
          <div className="inline-control numeric-control">
            <input
              type="time"
              value={reminderTimeDraft}
              onChange={(event) => setReminderTimeDraft(event.target.value)}
            />
            <button type="button" onClick={addReminderTime}>
              Tambah Jam
            </button>
          </div>
        </div>

        <div className="time-chip-wrap">
          {notificationSettings.times.length === 0 ? (
            <span className="muted">Belum ada jam reminder.</span>
          ) : (
            notificationSettings.times.map((time) => (
              <span key={time} className="time-chip">
                {time}
                <button type="button" className="chip-remove" onClick={() => removeReminderTime(time)}>
                  ×
                </button>
              </span>
            ))
          )}
        </div>
        {telegramTestStatus && <p className="section-note">{telegramTestStatus}</p>}
      </section>

      <section className="dashboard-grid">
        <article className="card">
          <div className="list-header">
            <h2>Daily System</h2>
            <button type="button" className="secondary" onClick={handleResetToday}>
              Reset Hari Ini
            </button>
          </div>

          <form className="form" onSubmit={handleAddHabit}>
            <input
              type="text"
              placeholder="Contoh: Deep work 90 menit"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              maxLength={60}
            />
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="Health">Health</option>
              <option value="Wealth">Wealth</option>
              <option value="Skill">Skill</option>
              <option value="Social">Social</option>
            </select>
            <select value={type} onChange={(event) => setType(event.target.value)}>
              <option value="binary">Binary</option>
              <option value="numeric">Numeric</option>
              <option value="timer">Timer</option>
            </select>
            <select value={frequencyKind} onChange={(event) => setFrequencyKind(event.target.value)}>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="interval">Interval</option>
            </select>
            <button type="submit">Tambah</button>
          </form>

          <div className="sub-form">
            {(type === "numeric" || type === "timer") && (
              <label>
                Target nilai
                <input
                  type="number"
                  min="1"
                  value={targetValue}
                  onChange={(event) => setTargetValue(event.target.value)}
                />
              </label>
            )}
            {frequencyKind === "weekly" && (
              <label>
                Target mingguan (x)
                <input
                  type="number"
                  min="1"
                  max="7"
                  value={timesPerWeek}
                  onChange={(event) => setTimesPerWeek(event.target.value)}
                />
              </label>
            )}
            {frequencyKind === "interval" && (
              <label>
                Setiap N hari
                <input
                  type="number"
                  min="1"
                  value={everyNDays}
                  onChange={(event) => setEveryNDays(event.target.value)}
                />
              </label>
            )}
          </div>

          {habitsWithMetrics.length === 0 ? (
            <p className="empty">Belum ada habit. Mulai dari 3 kebiasaan inti.</p>
          ) : (
            <ul className="habit-list">
              {habitsWithMetrics.map((habit) => (
                <li key={habit.id} className={`habit-item ${habit.dangerMissTwice ? "danger-outline" : ""}`}>
                  <div className="habit-head">
                    <span className="habit-name">{habit.name}</span>
                    <div className="habit-meta">
                      <span className="badge">{habit.category}</span>
                      <span className="badge">{habit.type}</span>
                      <span className="badge">{renderFrequencyLabel(habit)}</span>
                    </div>
                  </div>

                  <div className="habit-actions">
                    {habit.isDueToday ? renderHabitInput(habit) : <span className="muted">Tidak due hari ini</span>}
                  </div>

                  <div className="habit-foot">
                    <span className="streak">🔥 Streak {habit.streak} | Rekor {habit.record}</span>
                    {habit.dangerMissTwice && (
                      <span className="danger-text">
                        Never Miss Twice: kamu bolos 2 hari due berturut-turut
                      </span>
                    )}
                  </div>

                  <div className="note-wrap">
                    <textarea
                      placeholder="Reflection journal: kenapa gagal / apa yang dirasakan hari ini"
                      value={noteDraft[habit.id] ?? habit.todayLog?.notes ?? ""}
                      onChange={(event) => setNoteDraft((prev) => ({ ...prev, [habit.id]: event.target.value }))}
                    />
                    <div className="note-actions">
                      <button type="button" className="secondary" onClick={() => handleSaveNote(habit)}>
                        Simpan Catatan
                      </button>
                      <button type="button" className="danger" onClick={() => handleDeleteHabit(habit.id)}>
                        Hapus Habit
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="card">
          <h2>Sistem Motivasi</h2>
          <p className="section-note">Akuntabilitas harian dan habit stacking</p>
          {stackingPrompt ? (
            <div className="stacking-prompt">{stackingPrompt}</div>
          ) : (
            <div className="stacking-prompt muted">Selesaikan satu habit untuk saran habit berikutnya.</div>
          )}

          <div className="insights-grid compact">
            <div>
              <span>Current Win Streak</span>
              <strong>{userStats.current_streak} hari</strong>
            </div>
            <div>
              <span>Best Win Streak</span>
              <strong>{userStats.best_streak} hari</strong>
            </div>
          </div>

          <h3 className="sub-title">Weekly View</h3>
          <ul className="weekly-list">
            {weeklyView.map((entry) => (
              <li key={entry.key} className="weekly-item">
                <span>{entry.dayLabel}</span>
                <div className="weekly-track">
                  <div className="weekly-fill" style={{ width: `${entry.percentage}%` }} />
                </div>
                <span className={entry.isWin ? "weekly-value win" : "weekly-value"}>{entry.percentage}%</span>
              </li>
            ))}
          </ul>
        </article>
      </section>

      <section className="dashboard-grid">
        <article className="card">
          <h2>Progress Bulanan</h2>
          <p className="section-note">
            {monthlyTarget.done} dari {monthlyTarget.due} target due terselesaikan
          </p>
          <div className="monthly-progress">
            <div className="monthly-progress-fill" style={{ width: `${monthlyTarget.progress}%` }} />
          </div>
          <strong className="monthly-progress-label">{monthlyTarget.progress}%</strong>

          <h3 className="sub-title">Trend Analysis</h3>
          <div className="insights-grid compact">
            <div>
              <span>Hari paling produktif</span>
              <strong>{trendData.bestDay}</strong>
            </div>
            <div>
              <span>Hari paling lemah</span>
              <strong>{trendData.leastDay}</strong>
            </div>
            <div>
              <span>Jam paling produktif</span>
              <strong>{String(trendData.bestHour).padStart(2, "0")}:00</strong>
            </div>
          </div>
        </article>

        <article className="card insights-card">
          <h2>Fondasi Database</h2>
          <p className="section-note">Struktur data fase awal sudah sesuai blueprint tabelmu</p>
          <div className="insights-grid">
            <div>
              <span>Habits</span>
              <strong>name, category, type, target_value, frequency_rule</strong>
            </div>
            <div>
              <span>Habit_Logs</span>
              <strong>habit_id, actual_value, status, notes, created_at</strong>
            </div>
            <div>
              <span>Users_Stats</span>
              <strong>total_points, level, current_streak, best_streak</strong>
            </div>
            <div>
              <span>Financial_Link</span>
              <strong>habit_id, reward_amount, penalty_amount</strong>
            </div>
          </div>
          <blockquote>
            Langkah pertama selesai: core system stabil. Fase berikutnya tinggal menambah heatmap tahunan,
            reward marketplace, sinkronisasi ke database keuangan, notifikasi pintar, dan export laporan.
          </blockquote>
        </article>
      </section>
    </main>
  );
}

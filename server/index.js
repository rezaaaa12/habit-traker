import "dotenv/config";
import express from "express";
import cors from "cors";
import cron from "node-cron";

const app = express();
const port = Number(process.env.PORT || 8787);
const timezone = process.env.TZ || "Asia/Jakarta";

const botToken = process.env.TELEGRAM_BOT_TOKEN || "8487857813:AAECWuLzxqnlI0FO6fbgFrGogAjuCQQEIps";
const chatId = process.env.TELEGRAM_CHAT_ID || "waktunya aja_bot";
const reminderTimes = String(process.env.REMINDER_TIMES || "07:00,20:00")
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);

const state = {
  lastMetrics: {
    dueToday: 0,
    doneToday: 0,
    dangerHabits: 0,
    currentStreak: 0,
    bestStreak: 0,
    updatedAt: Date.now(),
  },
  lastReminderKey: "",
  lastStreakAlertKey: "",
};

app.use(cors());
app.use(express.json());

function canSendTelegram() {
  return Boolean(botToken && chatId);
}

async function sendTelegramMessage(text) {
  if (!canSendTelegram()) {
    throw new Error("Telegram is not configured. Check TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID.");
  }

  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: "HTML",
      disable_web_page_preview: true,
    }),
  });

  const payload = await response.json();
  if (!response.ok || !payload.ok) {
    const message = payload?.description || "Unknown Telegram API error";
    throw new Error(message);
  }
}

function nowKey() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function shouldSendAtCurrentMinute(target) {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}` === target;
}

function getPendingCount() {
  const { dueToday, doneToday } = state.lastMetrics;
  return Math.max(0, Number(dueToday || 0) - Number(doneToday || 0));
}

function setupReminderJobs() {
  cron.schedule(
    "* * * * *",
    async () => {
      const dateKey = nowKey();

      for (const time of reminderTimes) {
        if (!shouldSendAtCurrentMinute(time)) continue;

        const uniqueKey = `${dateKey}-${time}`;
        if (state.lastReminderKey === uniqueKey) continue;

        const pending = getPendingCount();
        const text =
          pending > 0
            ? `⏰ <b>Habit Reminder ${time}</b>\nMasih ada <b>${pending}</b> habit due hari ini. Jaga streak kamu!`
            : `✅ <b>Habit Reminder ${time}</b>\nSemua habit due hari ini sudah selesai. Mantap!`;

        await sendTelegramMessage(text);
        state.lastReminderKey = uniqueKey;
      }

      const dangerHabits = Number(state.lastMetrics.dangerHabits || 0);
      if (dangerHabits >= 1) {
        const streakKey = `${dateKey}-${dangerHabits}`;
        if (state.lastStreakAlertKey !== streakKey) {
          await sendTelegramMessage(
            `🚨 <b>Streak Alert</b>\nAda <b>${dangerHabits}</b> habit rawan putus streak (Never Miss Twice).`
          );
          state.lastStreakAlertKey = streakKey;
        }
      }
    },
    {
      timezone,
    }
  );
}

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    telegramReady: canSendTelegram(),
    timezone,
    reminderTimes,
    lastMetrics: state.lastMetrics,
  });
});

app.post("/api/metrics", (req, res) => {
  const payload = req.body || {};

  state.lastMetrics = {
    dueToday: Number(payload.dueToday || 0),
    doneToday: Number(payload.doneToday || 0),
    dangerHabits: Number(payload.dangerHabits || 0),
    currentStreak: Number(payload.currentStreak || 0),
    bestStreak: Number(payload.bestStreak || 0),
    updatedAt: Date.now(),
  };

  res.json({ ok: true });
});

app.post("/api/telegram/test", async (_req, res) => {
  try {
    await sendTelegramMessage("🧪 Test notifikasi Telegram dari Habit Tracker berhasil.");
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ ok: false, error: String(error) });
  }
});

app.listen(port, () => {
  setupReminderJobs();
  console.log(`Telegram reminder server running on http://localhost:${port}`);
  console.log(`Timezone: ${timezone}`);
  console.log(`Reminder times: ${reminderTimes.join(", ")}`);
  console.log(`Telegram configured: ${canSendTelegram() ? "yes" : "no"}`);
});

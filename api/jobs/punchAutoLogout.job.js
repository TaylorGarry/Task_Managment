
import cron from "node-cron";
import PunchSession from "../Modals/PunchSession.modal.js";

const HEARTBEAT_TIMEOUT_MS = 90 * 1000;

const APP_TZ = "Asia/Kolkata";

// Get today's calendar date in IST as YYYY-MM-DD.
const getTodayISTDateKey = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;

  return `${year}-${month}-${day}`;
};

// Get current hour in IST.
const getISTHour = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: APP_TZ,
    hour: "2-digit",
    hour12: false,
  }).formatToParts(date);

  return Number(parts.find((p) => p.type === "hour")?.value);
};

// 1. Detect stale browser connections.
const markStaleConnectionsDisconnected = async () => {
  const cutoffTime = new Date(Date.now() - HEARTBEAT_TIMEOUT_MS);

  const result = await PunchSession.updateMany(
    {
      shiftStartAt: { $ne: null },
      shiftEndAt: null,
      status: "active",
      connectionStatus: "connected",
      lastConnectedAt: { $lte: cutoffTime },
    },
    [
      {
        $set: {
          lastDisconnectedAt: "$lastConnectedAt",
          connectionStatus: "disconnected",
          lastConnectedAt: null,
        },
      },
    ]
  );

  if (result.modifiedCount > 0) {
    console.log(
      `[PUNCHX] Marked ${result.modifiedCount} stale connection(s) as disconnected`
    );
  }
};

// 2. Finalize disconnected sessions after their operational day ends.


const finalizeDisconnectedSessions = async () => {
  const now = new Date();
  const istHour = getISTHour(now);

  // Finalize only at or after 12 PM IST.
  if (istHour < 12) return;

  const todayISTDateKey = getTodayISTDateKey(now);

  const result = await PunchSession.updateMany(
    {
      // Sessions belonging to any older date.
      dateKey: { $lt: todayISTDateKey },

      shiftStartAt: { $ne: null },
      shiftEndAt: null,

      status: { $in: ["active", "on_break"] },
      connectionStatus: "disconnected",
      lastDisconnectedAt: { $ne: null },
    },
    [
      {
        $set: {
          shiftEndAt: "$lastDisconnectedAt",
          shiftEndReason: "browser_closed",
          status: "ended",
        },
      },
    ]
  );

  if (result.modifiedCount > 0) {
    console.log(
      `[PUNCHX] Finalized ${result.modifiedCount} disconnected session(s) belonging to older dates`
    );
  }
};



// Run every minute.
// First detect stale connections, then finalize eligible sessions.
cron.schedule(
  "* * * * *",
  async () => {
    try {
      await markStaleConnectionsDisconnected();
      await finalizeDisconnectedSessions();
    } catch (error) {
      console.error("[PUNCHX] Auto logout cron error:", error);
    }
  },
  {
    timezone: APP_TZ,
  }
);

console.log("[PUNCHX] Auto logout cron scheduled successfully");

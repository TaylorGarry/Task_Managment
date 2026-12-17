import cron from "node-cron";
import ShiftNotification from "../Modals/ShiftNotification.modal.js";
import TaskStatus from "../Modals/TaskStatus.modal.js";
import PushSubscription from "../utils/PushSubscription.js";
import webpush from "web-push";
import { getISTime, getShiftWindow } from "../utils/shiftCalculator.js";

webpush.setVapidDetails(
  process.env.VAPID_SUBJECT,
  process.env.PUBLIC_KEY,
  process.env.PRIVATE_KEY
);


cron.schedule("*/5 * * * *", async () => {
  try {
    const now = getISTime();
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);

    const taskStatuses = await TaskStatus.find({
      date: { $gte: today },
    }).populate("employeeId taskId");
    const shiftMap = new Map();

    for (const status of taskStatuses) {
      const employee = status.employeeId;
      const shift = status.taskId?.shift;

      if (!employee || !shift) continue;

      const key = `${employee._id}_${shift}_${today.toISOString()}`;

      if (!shiftMap.has(key)) {
        shiftMap.set(key, {
          employee,
          shift,
          date: today,
        });
      }
    }
    for (const [key, data] of shiftMap.entries()) {
      const { employee, shift, date } = data;
      const alreadyNotified = await ShiftNotification.findOne({
        employeeId: employee._id,
        shift,
        date,
      });

      if (alreadyNotified) {
        continue;
      }
      const window = getShiftWindow(employee, date, shift);

      if (!window) {
        continue;
      }

      const total = window.end - window.start;
      const passed = now - window.start;

      if (passed < 0 || passed >= total) {
        continue;
      }

      const percentage = (passed / total) * 100;
      if (percentage < 80 || percentage >= 85) {
        continue;
      }
      const sub = await PushSubscription.findOne({
        userId: employee._id,
      });
      if (!sub) {
        continue;
      }
      try {
        await webpush.sendNotification(
          sub.subscription,
          JSON.stringify({
            title: " Shift Alert",
            body: "80% of your shift time has passed.",
            url: "/dashboard",
            icon: "/logo.png",
          })
        );

        await ShiftNotification.create({
          employeeId: employee._id,
          shift,
          date,
          notifiedAt: now,
        });

      } catch (err) {
        console.error("❌ Push failed:", err.statusCode);

        if ([404, 410].includes(err.statusCode)) {
          await PushSubscription.deleteOne({ _id: sub._id });
        }
      }
    }
  } catch (error) {
    console.error("❌ CRON ERROR:", error);
  }
});

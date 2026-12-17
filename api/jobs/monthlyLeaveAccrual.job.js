import cron from "node-cron";
import { accrueMonthlyLeaveBalances } from "../Controllers/leave.controller.js";

cron.schedule(
  "55 23 28-31 * *",
  async () => {
    try {
      const result = await accrueMonthlyLeaveBalances(new Date());
      if (!result.skipped) {
        console.log(`[leave] Month-end accrual processed ${result.processed} employees`);
      }
    } catch (error) {
      console.error("[leave] Month-end accrual failed:", error?.message || error);
    }
  },
  { timezone: "Asia/Kolkata" }
);

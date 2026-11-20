import express from "express";
import { authMiddleware } from "../Middlewares/auth.middleware.js";
import {
  endBreak,
  endShift,
  getManagerTeamStatus,
  exportSuperAdminDailyStatusExcel,
  getFloorStatusDashboard,
  getSuperAdminDailyStatus,
  getSessionHistory,
  getTodaySession,
  postActivity,
  startBreak,
  startShift,
  getMonthlyWOUtilization,
  getSuperAdminDailyStatusRange,
  exportSuperAdminDailyStatusRangeExcel,
  connectionHeartbeat,
  disconnectShift,
} from "../Controllers/punchx.controller.js";
import { cacheGetResponse, invalidateCacheTag } from "../Middlewares/responseCache.middleware.js";

const router = express.Router();

router.use(authMiddleware);

router.get("/session/today", getTodaySession);
router.get("/session/history", getSessionHistory);
router.post("/shift/start", invalidateCacheTag("attendance"), startShift);
router.post("/shift/end", invalidateCacheTag("attendance"), endShift);
router.post("/break/start", invalidateCacheTag("attendance"), startBreak);
router.post("/break/end", invalidateCacheTag("attendance"), endBreak);
router.post("/activity", invalidateCacheTag("attendance"), postActivity);

router.post(
  "/connection/heartbeat",
  invalidateCacheTag("attendance"),
  connectionHeartbeat
);

router.post(
  "/shift/disconnect",
  invalidateCacheTag("attendance"),
  disconnectShift
);
router.get(
  "/superadmin/daily-status/range",
  getSuperAdminDailyStatusRange
);

router.get(
  "/superadmin/daily-status/export-range",
  exportSuperAdminDailyStatusRangeExcel
);

router.get(
  "/manager/team-status",
  cacheGetResponse({ keyPrefix: "team-status", ttlMs: 15 * 1000, tag: "attendance" }),
  getManagerTeamStatus
);
router.get(
  "/superadmin/daily-status",
  cacheGetResponse({ keyPrefix: "daily-status", ttlMs: 15 * 1000, tag: "attendance" }),
  getSuperAdminDailyStatus
);
router.get(
  "/floor-status",
  cacheGetResponse({ keyPrefix: "floor-status", ttlMs: 10 * 1000, tag: "attendance" }),
  getFloorStatusDashboard
);
router.get("/superadmin/daily-status/export", exportSuperAdminDailyStatusExcel); 

router.get(
  '/monthly-wo-utilization',
  cacheGetResponse({ 
    keyPrefix: "monthly-wo", 
    ttlMs: 5 * 60 * 1000, // 5 minutes cache
    tag: "attendance" 
  }),
  getMonthlyWOUtilization
);

export default router;

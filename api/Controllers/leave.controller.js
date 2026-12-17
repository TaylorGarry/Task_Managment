import LeaveBalance from "../Modals/LeaveBalance.modal.js";
import LeaveRequest from "../Modals/LeaveRequest.modal.js";
import Roster from "../Modals/Roster.modal.js";
import User from "../Modals/User.modal.js";
import { getTeamMembersByTeamLeader } from "../utils/teamHelper.js";
import {
  canUsePaidLeave,
  computeMonthlyAccrual,
  computeSandwichAndChargeDays,
  getAccrualStartMonth,
  getFinancialYearBounds,
  getLeaveConfig,
  getLastCompletedAccrualMonth,
  isLastDayOfAccrualMonth,
  getProbationEndDate,
} from "../utils/leavePolicy.js";

const ADMIN_ROLES = new Set(["hr", "superadmin", "admin"]);
const LEAVE_TYPES = new Set(["BL", "L", "LWP", "FL"]);
// FL ADDED to PAID_LEAVE_TYPES - so it WILL deduct from balance
const PAID_LEAVE_TYPES = new Set(["L", "EL", "CL", "ML", "FL"]);

const roundHalf = (value) => Math.round(Number(value || 0) * 2) / 2;

const startOfDay = (date) => {
  if (typeof date === "string") {
    const m = date.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) {
      return new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00+05:30`);
    }
  }
  const d = new Date(date);
  return new Date(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .format(d)
      .replace(/\//g, "-") + "T00:00:00+05:30"
  );
};

const normalizeRosterStatus = (value = "") => String(value || "").trim().toUpperCase();

const getWeekoffCountForUserInRange = async (userId, fromDate, toDate) => {
  const from = startOfDay(fromDate);
  const to = startOfDay(toDate);
  if (from > to) return 0;

  const rosters = await Roster.find({
    $or: [
      {
        rosterStartDate: { $lte: to },
        rosterEndDate: { $gte: from },
      },
      {
        weeks: {
             $elemMatch: {
            startDate: { $lte: to },
            endDate: { $gte: from },
          },
        },
      },
    ],
  })
    .select("weeks.startDate weeks.endDate weeks.employees.userId weeks.employees.name weeks.employees.dailyStatus")
    .lean();

  const weekoffDates = new Set();
  const targetUserId = String(userId);

  for (const roster of rosters || []) {
    for (const week of roster?.weeks || []) {
      for (const employee of week?.employees || []) {
        if (String(employee?.userId || "") !== targetUserId) continue;
        for (const dayEntry of employee?.dailyStatus || []) {
          if (!dayEntry?.date) continue;
          const day = startOfDay(dayEntry.date);
          if (Number.isNaN(day.getTime())) continue;
          if (day < from || day > to) continue;

          const status = normalizeRosterStatus(
            dayEntry?.overrideStatus ||
              dayEntry?.status ||
              dayEntry?.departmentStatus ||
              dayEntry?.transportStatus ||
              ""
          );
          if (WEEKOFF_STATUSES.has(status)) {
            weekoffDates.add(day.getTime());
          }
        }
      }
    }
  }

  return weekoffDates.size;
};

const getSandwichGapWeekoffCount = async (userId, fromDate) => {
  const previousRequest = await LeaveRequest.findOne({
    userId,
    status: { $in: ["pending", "approved"] },
    endDate: { $lt: fromDate },
  })
    .sort({ endDate: -1 })
    .lean();

  if (!previousRequest?.endDate) return 0;

  const gapStart = startOfDay(previousRequest.endDate);
  gapStart.setDate(gapStart.getDate() + 1);
  const gapEnd = startOfDay(fromDate);
  gapEnd.setDate(gapEnd.getDate() - 1);

  if (gapStart > gapEnd) return 0;

  return getWeekoffCountForUserInRange(userId, gapStart, gapEnd);
};

const isAdminUser = (user) => {
  const accountType = String(user?.accountType || "").trim().toLowerCase();
  const department = String(user?.department || "").trim().toLowerCase();
  return ADMIN_ROLES.has(accountType) || department === "hr";
};
const isSuperAdminUser = (user) => String(user?.accountType || "").trim().toLowerCase() === "superadmin";
const canViewTeamLeaveBalances = (user) =>
  isAdminUser(user) || user?.roleType === "supervisor" || Boolean(user?.isTeamLeader);
const WEEKOFF_STATUSES = new Set(["WO", "FWO"]);
let legacyIndexChecked = false;

const getDatesInRange = (fromDate, toDate) => {
  const from = startOfDay(fromDate);
  const to = startOfDay(toDate);
  if (from > to) return [];

  const days = [];
  for (let cursor = new Date(from); cursor <= to; cursor.setDate(cursor.getDate() + 1)) {
    days.push(new Date(cursor));
  }
  return days;
};

const syncRosterLeaveOverride = async ({ request, leaveStatus = "", clear = false }) => {
  if (!request?.userId || !request?.startDate || !request?.endDate) {
    return { modifiedRosters: 0, matchedDays: 0 };
  }

  const from = startOfDay(request.startDate);
  const to = startOfDay(request.endDate);
  const leaveDays = getDatesInRange(from, to);
  if (!leaveDays.length) {
    return { modifiedRosters: 0, matchedDays: 0 };
  }

  const rosters = await Roster.find({
    $or: [
      {
        rosterStartDate: { $lte: to },
        rosterEndDate: { $gte: from },
      },
      {
        weeks: {
          $elemMatch: {
            startDate: { $lte: to },
            endDate: { $gte: from },
          },
        },
      },
    ],
  })
    .select("weeks.startDate weeks.endDate weeks.employees.userId weeks.employees.dailyStatus")
    .lean(false);

  let modifiedRosters = 0;
  let matchedDays = 0;
  const targetUserId = String(request.userId);
  const normalizedLeaveType = String(request.leaveType || "").trim().toUpperCase();
  const normalizedLeaveStatus = String(leaveStatus || "").trim().toUpperCase();
  const targetStatus =
    normalizedLeaveStatus === "L" || normalizedLeaveStatus === "LWP" || normalizedLeaveStatus === "BL" || normalizedLeaveStatus === "FL"
      ? normalizedLeaveStatus
      : normalizedLeaveType === "LWP" || normalizedLeaveType === "BL" || normalizedLeaveType === "FL"
        ? normalizedLeaveType
        : "L";

  for (const roster of rosters || []) {
    let rosterChanged = false;

    for (const week of roster?.weeks || []) {
      for (const employee of week?.employees || []) {
        if (String(employee?.userId || "") !== targetUserId) continue;

        for (const dayEntry of employee?.dailyStatus || []) {
          if (!dayEntry?.date) continue;
          const day = startOfDay(dayEntry.date);
          if (Number.isNaN(day.getTime()) || day < from || day > to) continue;

          matchedDays += 1;

          if (clear) {
            if (String(dayEntry.status || "").trim() === targetStatus) {
              dayEntry.status = "P";
              dayEntry.overrideStatus = "";
              dayEntry.overrideStatusUpdatedBy = null;
              dayEntry.overrideStatusUpdatedAt = null;
              rosterChanged = true;
            } else if (String(dayEntry.overrideStatus || "").trim()) {
              dayEntry.overrideStatus = "";
              dayEntry.overrideStatusUpdatedBy = null;
              dayEntry.overrideStatusUpdatedAt = null;
              rosterChanged = true;
            }
            continue;
          }

          if (dayEntry.status !== targetStatus || String(dayEntry.overrideStatus || "").trim()) {
            dayEntry.status = targetStatus;
            dayEntry.overrideStatus = "";
            dayEntry.overrideStatusUpdatedBy = null;
            dayEntry.overrideStatusUpdatedAt = null;
            rosterChanged = true;
          }
        }
      }
    }

    if (rosterChanged) {
      await roster.save();
      modifiedRosters += 1;
    }
  }

  return { modifiedRosters, matchedDays };
};

const ensureBucket = (obj = {}) => ({
  EL: roundHalf(obj?.EL || 0),
  CL: roundHalf(obj?.CL || 0),
  ML: roundHalf(obj?.ML || 0),
  LWP: roundHalf(obj?.LWP || 0),
});

const getLegacyPaidTotal = (bucket = {}) =>
  roundHalf((bucket?.EL || 0) + (bucket?.CL || 0) + (bucket?.ML || 0));

const syncCurrentBalanceFields = (balance) => {
  if (!balance) return;

  const legacyCredited = getLegacyPaidTotal(balance.credited);
  const legacyUsed = getLegacyPaidTotal(balance.used);
  const legacyAvailable = getLegacyPaidTotal(balance.available);

  if (
    roundHalf(balance.currentCredited || 0) <= 0 &&
    roundHalf(balance.currentUsed || 0) <= 0 &&
    roundHalf(balance.currentAvailable || 0) <= 0 &&
    legacyCredited > 0
  ) {
    balance.currentCredited = legacyCredited;
    balance.currentUsed = legacyUsed;
    balance.currentAvailable = legacyAvailable;
  }

  balance.currentCredited = roundHalf(balance.currentCredited || 0);
  balance.currentUsed = roundHalf(balance.currentUsed || 0);
  
  // Calculate the raw difference
  const rawBalance = roundHalf(balance.currentCredited - balance.currentUsed);
  
  // If the balance is negative, keep it negative (for FL)
  // Otherwise, ensure it's not negative
  if (rawBalance < 0) {
    balance.currentAvailable = rawBalance;
  } else {
    balance.currentAvailable = Math.max(0, rawBalance);
  }
};

const cleanupLegacyLeaveBalanceIndexes = async () => {
  if (legacyIndexChecked) return;
  legacyIndexChecked = true;
  try {
    const indexes = await LeaveBalance.collection.indexes();
    const hasLegacyUserUnique = indexes.some(
      (idx) =>
        idx?.name === "user_1" &&
        idx?.unique === true &&
        idx?.key &&
        Object.keys(idx.key).length === 1 &&
        idx.key.user === 1
    );
    if (hasLegacyUserUnique) {
      await LeaveBalance.collection.dropIndex("user_1");
    }

    const legacyYearIndexByUserId = indexes.find(
      (idx) =>
        idx?.unique === true &&
        idx?.key &&
        Object.keys(idx.key).length === 2 &&
        idx.key.userId === 1 &&
        idx.key.year === 1
    );
    if (legacyYearIndexByUserId?.name) {
      await LeaveBalance.collection.dropIndex(legacyYearIndexByUserId.name);
    }

    const legacyYearIndexByUser = indexes.find(
      (idx) =>
        idx?.unique === true &&
        idx?.key &&
        Object.keys(idx.key).length === 2 &&
        idx.key.user === 1 &&
        idx.key.year === 1
    );
    if (legacyYearIndexByUser?.name) {
      await LeaveBalance.collection.dropIndex(legacyYearIndexByUser.name);
    }
  } catch (err) {
    console.error("[leave] Legacy index cleanup skipped:", err?.message || err);
  }
};

const serializeBalance = (balanceDoc) => {
  if (!balanceDoc) return null;
  const legacyAvailable = getLegacyPaidTotal(balanceDoc.available);
  // Don't override negative values with legacyAvailable
  let currentLeaveBalance;
  if (balanceDoc.currentAvailable < 0) {
    // Keep negative value for FL
    currentLeaveBalance = roundHalf(balanceDoc.currentAvailable);
  } else {
    currentLeaveBalance = roundHalf(
      balanceDoc.currentAvailable > 0 || legacyAvailable === 0 ? balanceDoc.currentAvailable || 0 : legacyAvailable
    );
  }
  return {
    credited: balanceDoc.credited || { EL: 0, CL: 0, ML: 0, LWP: 0 },
    used: balanceDoc.used || { EL: 0, CL: 0, ML: 0, LWP: 0 },
    available: balanceDoc.available || { EL: 0, CL: 0, ML: 0, LWP: 0 },
    currentCredited: roundHalf(balanceDoc.currentCredited || 0),
    currentUsed: roundHalf(balanceDoc.currentUsed || 0),
    currentAvailable: currentLeaveBalance,
    currentLeaveBalance,
    financialYearStart: balanceDoc.financialYearStart,
    financialYearEnd: balanceDoc.financialYearEnd,
    lastAccruedMonth: balanceDoc.lastAccruedMonth,
    flAdjustments: balanceDoc.flAdjustments || [],
  };
};

const maskPaidLeavesDuringProbation = (serializedBalance, probationCompleted) => {
  if (!serializedBalance) return serializedBalance;
  if (probationCompleted) return serializedBalance;
  return {
    ...serializedBalance,
    credited: {
      ...(serializedBalance.credited || {}),
      EL: 0,
      CL: 0,
      ML: 0,
    },
    available: {
      ...(serializedBalance.available || {}),
      EL: 0,
      CL: 0,
      ML: 0,
    },
    currentCredited: 0,
    currentUsed: 0,
    // Keep negative FL balance even during probation
    currentAvailable: serializedBalance.currentAvailable < 0 ? serializedBalance.currentAvailable : 0,
    currentLeaveBalance: serializedBalance.currentAvailable < 0 ? serializedBalance.currentAvailable : 0,
  };
};

export const ensureLeaveBalanceForUser = async (
  userId,
  balancePeriodDate = new Date(),
  accrualAsOfDate = balancePeriodDate
) => {
  await cleanupLegacyLeaveBalanceIndexes();
  const user = await User.findById(userId).select("_id dateOfJoining accountType username").lean();
  if (!user) throw new Error("User not found");

  const { start, end } = getFinancialYearBounds(balancePeriodDate);
  const startYear = start.getFullYear();
  let balance = await LeaveBalance.findOne({
    userId: user._id,
    $or: [{ financialYearStart: start }, { year: startYear }],
  });

  let isNewBalance = false;
  if (!balance) {
    balance = await LeaveBalance.findOne({
      user: user._id,
      $or: [{ financialYearStart: start }, { year: startYear }],
    });
  }

  if (!balance) {
    isNewBalance = true;
    balance = await LeaveBalance.findOneAndUpdate(
      {
        userId: user._id,
        $or: [{ financialYearStart: start }, { year: startYear }],
      },
      {
        $setOnInsert: {
          user: user._id,
          userId: user._id,
          year: startYear,
          financialYearStart: start,
          financialYearEnd: end,
          credited: { EL: 0, CL: 0, ML: 0, LWP: 0 },
          used: { EL: 0, CL: 0, ML: 0, LWP: 0 },
          available: { EL: 0, CL: 0, ML: 0, LWP: 0 },
          currentCredited: 0,
          currentUsed: 0,
          currentAvailable: 0,
          lastAccruedMonth: null,
          lastCreditedMonth: null,
          flAdjustments: [],
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }

  if (!balance) {
    throw new Error("Failed to initialize leave balance");
  }

  if (balance && !balance.user) {
    balance.user = user._id;
  }
  if (balance && !balance.userId) {
    balance.userId = user._id;
  }
  if (balance && (balance.year === null || balance.year === undefined)) {
    balance.year = startYear;
  }
  if (balance && Number(balance.year) !== Number(startYear)) {
    balance.year = startYear;
  }
  if (balance && String(balance.financialYearStart || "") !== String(start)) {
    balance.financialYearStart = start;
  }
  if (balance && String(balance.financialYearEnd || "") !== String(end)) {
    balance.financialYearEnd = end;
  }
  balance.credited = ensureBucket(balance.credited);
  balance.used = ensureBucket(balance.used);
  balance.available = ensureBucket(balance.available);
  const originalCurrentValues = {
    currentCredited: roundHalf(balance.currentCredited || 0),
    currentUsed: roundHalf(balance.currentUsed || 0),
    currentAvailable: roundHalf(balance.currentAvailable || 0),
  };
  syncCurrentBalanceFields(balance);

  const accrualStartMonth = getAccrualStartMonth({
    dateOfJoining: user.dateOfJoining,
    financialYearStart: start,
  });

  const accrualThroughMonth = getLastCompletedAccrualMonth(
    new Date(Math.min(new Date(accrualAsOfDate).getTime(), end.getTime()))
  );
  // Existing rows predate the month-end ledger marker. Start their new accrual
  // schedule after the last completed month so their historical credits are not duplicated.
  if (!isNewBalance && balance.lastCreditedMonth == null) {
    balance.lastCreditedMonth = isLastDayOfAccrualMonth(accrualAsOfDate)
      ? getLastCompletedAccrualMonth(new Date(accrualThroughMonth.getTime() - 1))
      : accrualThroughMonth;
  }
  const accrual = computeMonthlyAccrual({
    lastAccruedMonth: balance.lastCreditedMonth || null,
    accrualStartMonth,
    asOfDate: accrualThroughMonth,
  });

  balance.available.LWP = 0;
  const previousMarker = balance.lastCreditedMonth;
  const markerCondition = previousMarker
    ? { lastCreditedMonth: previousMarker }
    : { $or: [{ lastCreditedMonth: null }, { lastCreditedMonth: { $exists: false } }] };
  const setFields = {
    user: balance.user,
    userId: balance.userId,
    year: balance.year,
    financialYearStart: balance.financialYearStart,
    financialYearEnd: balance.financialYearEnd,
    credited: balance.credited,
    used: balance.used,
    available: balance.available,
  };
  const currentValuesChanged = Object.keys(originalCurrentValues).some(
    (key) => originalCurrentValues[key] !== roundHalf(balance[key] || 0)
  );
  if (currentValuesChanged) {
    setFields.currentCredited = roundHalf(balance.currentCredited || 0) + roundHalf(accrual.totalCredit || 0);
    setFields.currentUsed = roundHalf(balance.currentUsed || 0);
    setFields.currentAvailable = roundHalf(balance.currentAvailable || 0) + roundHalf(accrual.totalCredit || 0);
  }
  const $set = { ...setFields };
  if (balance.lastCreditedMonth) $set.lastCreditedMonth = balance.lastCreditedMonth;
  if (accrual.totalCredit > 0 && accrual.lastAccruedMonth) {
    $set.lastCreditedMonth = accrual.lastAccruedMonth;
    $set.lastAccruedMonth = accrual.lastAccruedMonth;
  }
  const updateOperation = { $set };
  if (accrual.totalCredit > 0 && accrual.lastAccruedMonth && !currentValuesChanged) {
    updateOperation.$inc = {
      currentCredited: accrual.totalCredit,
      currentAvailable: accrual.totalCredit,
    };
  }
  await LeaveBalance.updateOne({ _id: balance._id, ...markerCondition }, updateOperation);
  balance = await LeaveBalance.findById(balance._id);

  return { balance, user };
};

export const accrueMonthlyLeaveBalances = async (asOfDate = new Date()) => {
  const { year, month, day } = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(asOfDate).reduce((parts, part) => {
    if (part.type !== "literal") parts[part.type] = Number(part.value);
    return parts;
  }, {});
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day !== lastDay) return { processed: 0, skipped: true };

  const employees = await User.find({ accountType: { $in: ["employee", "agent", "supervisor"] } })
    .select("_id")
    .lean();
  for (const employee of employees) {
    await ensureLeaveBalanceForUser(employee._id, asOfDate);
  }
  return { processed: employees.length, skipped: false };
};

const applyApprovedLeaveUsage = async ({ request, approverId }) => {
  try {
    const { balance } = await ensureLeaveBalanceForUser(request.userId, request.startDate, new Date());
    const leaveType = request.leaveType;
    const charge = roundHalf(request.chargedDays);

    // FL is now in PAID_LEAVE_TYPES, so it WILL deduct from balance
    if (PAID_LEAVE_TYPES.has(leaveType)) {
      // For FL, allow negative balance
      if (leaveType === "FL") {
        // Allow currentAvailable to go negative for FL
        balance.currentUsed = roundHalf((balance.currentUsed || 0) + charge);
        // Current available can go negative for FL
        balance.currentAvailable = roundHalf((balance.currentCredited || 0) - balance.currentUsed);
      } else {
        // For other paid leaves (L, EL, CL, ML), check balance
        const available = roundHalf(balance.currentAvailable || 0);
        if (available < charge) {
          return { ok: false, message: "Insufficient current leave balance" };
        }
        balance.currentUsed = roundHalf((balance.currentUsed || 0) + charge);
        balance.currentAvailable = roundHalf(Math.max(0, (balance.currentCredited || 0) - balance.currentUsed));
      }
      await balance.save();
    } else if (leaveType === "LWP") {
      balance.used.LWP = roundHalf((balance.used.LWP || 0) + charge);
      await balance.save();
    }

    request.status = "approved";
    request.reviewedBy = approverId;
    request.reviewedAt = new Date();
    await request.save();
    
    return { ok: true, balance };
  } catch (error) {
    console.error("applyApprovedLeaveUsage error:", error);
    return { ok: false, message: error.message || "Failed to approve leave" };
  }
};

const revertApprovedLeaveUsage = async ({ request }) => {
  try {
    const { balance } = await ensureLeaveBalanceForUser(request.userId, request.startDate, new Date());
    const leaveType = request.leaveType;
    const charge = roundHalf(request.chargedDays);

    // FL is now in PAID_LEAVE_TYPES, so it WILL revert from balance
    if (PAID_LEAVE_TYPES.has(leaveType)) {
      balance.currentUsed = roundHalf(Math.max(0, (balance.currentUsed || 0) - charge));
      // For FL, allow negative balance; for others, ensure non-negative
      if (leaveType === "FL") {
        balance.currentAvailable = roundHalf((balance.currentCredited || 0) - balance.currentUsed);
      } else {
        balance.currentAvailable = roundHalf(Math.max(0, (balance.currentCredited || 0) - balance.currentUsed));
      }
    } else if (leaveType === "LWP") {
      balance.used.LWP = roundHalf(Math.max(0, (balance.used?.LWP || 0) - charge));
    }

    await balance.save();
    return { ok: true, balance };
  } catch (error) {
    console.error("revertApprovedLeaveUsage error:", error);
    return { ok: false, message: error.message || "Failed to revert leave" };
  }
};

// ============== HELPER FUNCTION FOR LEAVE APPLICATION ==============
const createLeaveRequestForUser = async ({
  applicantId,
  actor,
  body,
  appliedBy = "employee",
  appliedOnBehalf = false,
}) => {
  try {
    const { leaveType, startDate, endDate, startSession, endSession, reason } = body || {};
    const normalizedType = String(leaveType || "").trim().toUpperCase();
    if (!LEAVE_TYPES.has(normalizedType)) {
      return { ok: false, status: 400, message: "Invalid leave type" };
    }
    if (!startDate || !endDate) {
      return { ok: false, status: 400, message: "Start date and end date are required" };
    }

    const from = startOfDay(startDate);
    const to = startOfDay(endDate);
    if (from > to) {
      return { ok: false, status: 400, message: "Start date cannot be after end date" };
    }

    const rangeWeekoffDays = await getWeekoffCountForUserInRange(applicantId, from, to);

    const { APPROVAL_MAX_DAYS } = getLeaveConfig();
    const leaveDays = computeSandwichAndChargeDays({
      startDate: from,
      endDate: to,
      startSession,
      endSession,
      weekoffCount: rangeWeekoffDays,
    });
    if (leaveDays.invalid) {
      return {
        ok: false,
        status: 400,
        message: leaveDays.message || "Invalid half-day combination",
      };
    }
    const totalChargedDays = roundHalf(leaveDays.chargedDays);
    if (leaveDays.chargedDays > APPROVAL_MAX_DAYS) {
      return {
        ok: false,
        status: 400,
        message: `Max ${APPROVAL_MAX_DAYS} leave days allowed in one request`,
      };
    }

    const applicantRemark = String(reason || "").trim();
    if (applicantRemark.length < 5) {
      return {
        ok: false,
        status: 400,
        message: "Please provide a clear leave reason",
      };
    }

    const { start } = getFinancialYearBounds(from);
    const { balance, user } = await ensureLeaveBalanceForUser(applicantId, from, new Date());

    if (normalizedType === "BL") {
      if (leaveDays.chargedDays !== 1) {
        return {
          ok: false,
          status: 400,
          message: "Birthday Leave can be applied only for 1 day in a financial year",
        };
      }
      const existingBirthdayLeave = await LeaveRequest.findOne({
        userId: applicantId,
        leaveType: "BL",
        financialYearStart: start,
        status: { $in: ["pending", "approved"] },
      }).lean();
      if (existingBirthdayLeave) {
        return {
          ok: false,
          status: 400,
          message: "Birthday Leave can be applied only once in a financial year",
        };
      }
    }

    // FL balance check - allow negative for FL only
    if (normalizedType === "L") {
      const paidAllowed = canUsePaidLeave({
        dateOfJoining: user.dateOfJoining,
        leaveStartDate: from,
      });
      if (!paidAllowed) {
        return {
          ok: false,
          status: 400,
          message: "Paid leave is not allowed during first 90 days from joining",
        };
      }
      const available = roundHalf(balance.currentAvailable || 0);
      const pendingReserved = await LeaveRequest.aggregate([
        {
          $match: {
            userId: applicantId,
            financialYearStart: start,
            status: "pending",
            leaveType: { $in: ["L"] },
          },
        },
        {
          $group: {
            _id: null,
            total: { $sum: "$chargedDays" },
          },
        },
      ]);
      const pendingReservedDays = roundHalf(pendingReserved?.[0]?.total || 0);
      const required = roundHalf((pendingReservedDays || 0) + (totalChargedDays || 0));
      if (available < required) {
        return {
          ok: false,
          status: 400,
          message: "Insufficient current leave balance",
        };
      }
    }

    // FL - No balance check, allow negative
    if (normalizedType === "FL") {
      const paidAllowed = canUsePaidLeave({
        dateOfJoining: user.dateOfJoining,
        leaveStartDate: from,
      });
      if (!paidAllowed) {
        return {
          ok: false,
          status: 400,
          message: "Paid leave is not allowed during first 90 days from joining",
        };
      }
    }

    const overlap = await LeaveRequest.findOne({
      userId: applicantId,
      status: { $in: ["pending", "approved"] },
      startDate: { $lte: to },
      endDate: { $gte: from },
    }).lean();
    if (overlap) {
      return {
        ok: false,
        status: 400,
        message: "Overlapping leave request already exists",
      };
    }

    const actorName = actor?.pseudoName || actor?.realName || actor?.username || "";
    const createdOn = new Date();
    const requestDoc = await LeaveRequest.create({
      userId: applicantId,
      financialYearStart: start,
      leaveType: normalizedType,
      startSession: startSession || "full",
      endSession: endSession || "full",
      startDate: from,
      endDate: to,
      requestedDays: totalChargedDays,
      sandwichDays: leaveDays.sandwichDays,
      chargedDays: totalChargedDays,
      reason: applicantRemark,
      appliedBy,
      appliedByUser: actor?._id || null,
      createdBy: actor?._id || null,
      createdOn,
      appliedOnBehalf,
      status: "pending",
      reviewTrail: [
        {
          action: "applied",
          remark: appliedOnBehalf
            ? `Applied by SuperAdmin on behalf of employee. ${applicantRemark}`
            : applicantRemark,
          actorId: actor?._id || applicantId,
          actorName,
          at: createdOn,
        },
      ],
    });

    return { ok: true, request: requestDoc };
  } catch (error) {
    console.error("createLeaveRequestForUser error:", error);
    return { ok: false, status: 500, message: "Failed to create leave request" };
  }
};

// ============== EXPORTED CONTROLLER FUNCTIONS ==============

export const getMyLeaveSummary = async (req, res) => {
  try {
    const { balance, user } = await ensureLeaveBalanceForUser(req.user._id, new Date());
    const probationEnd = getProbationEndDate(user.dateOfJoining);
    const probationCompleted = probationEnd ? new Date() >= probationEnd : true;
    const pendingCount = await LeaveRequest.countDocuments({
      userId: req.user._id,
      status: "pending",
    });

    const serialized = serializeBalance(balance);
    const masked = maskPaidLeavesDuringProbation(serialized, probationCompleted);
    
    // If balance is negative (FL), show actual negative value even during probation
    if (balance.currentAvailable < 0) {
      masked.currentAvailable = balance.currentAvailable;
      masked.currentLeaveBalance = balance.currentAvailable;
    }

    return res.status(200).json({
      success: true,
      balance: masked,
      currentLeaveBalance: masked?.currentLeaveBalance || 0,
      stats: {
        pendingRequests: pendingCount,
        probationEndDate: probationEnd,
        probationCompleted,
      },
      config: getLeaveConfig(),
    });
  } catch (error) {
    console.error("getMyLeaveSummary error:", error);
    return res.status(500).json({ success: false, message: "Failed to fetch leave summary" });
  }
};

export const getMyLeaveRequests = async (req, res) => {
  try {
    const requests = await LeaveRequest.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .populate("reviewedBy", "username pseudoName realName")
      .populate("appliedByUser", "username pseudoName realName")
      .populate("createdBy", "username pseudoName realName");
    return res.status(200).json({ success: true, requests });
  } catch (error) {
    console.error("getMyLeaveRequests error:", error);
    return res.status(500).json({ success: false, message: "Failed to fetch leave requests" });
  }
};

export const applyLeaveRequest = async (req, res) => {
  try {
    const result = await createLeaveRequestForUser({
      applicantId: req.user._id,
      actor: req.user,
      body: req.body,
      appliedBy: "employee",
      appliedOnBehalf: false,
    });
    if (!result.ok) {
      return res.status(result.status || 400).json({ success: false, message: result.message });
    }
    return res.status(201).json({ success: true, request: result.request });
  } catch (error) {
    console.error("applyLeaveRequest error:", error);
    return res.status(500).json({ success: false, message: "Failed to apply leave" });
  }
};

export const applyLeaveOnBehalf = async (req, res) => {
  try {
    if (!isSuperAdminUser(req.user)) {
      return res.status(403).json({ success: false, message: "Only superAdmin can apply leave on behalf of employees" });
    }

    const { employeeId } = req.body || {};
    if (!employeeId) {
      return res.status(400).json({ success: false, message: "Employee is required" });
    }

    const selectedEmployee = await User.findById(employeeId).select("_id").lean();
    if (!selectedEmployee) {
      return res.status(404).json({ success: false, message: "Selected employee not found" });
    }

    const result = await createLeaveRequestForUser({
      applicantId: selectedEmployee._id,
      actor: req.user,
      body: req.body,
      appliedBy: "superAdmin",
      appliedOnBehalf: true,
    });
    if (!result.ok) {
      return res.status(result.status || 400).json({ success: false, message: result.message });
    }
    return res.status(201).json({ success: true, request: result.request });
  } catch (error) {
    console.error("applyLeaveOnBehalf error:", error);
    return res.status(500).json({ success: false, message: "Failed to apply leave on behalf of employee" });
  }
};

export const getAdminLeaveRequests = async (req, res) => {
  try {
    const canViewTeam = canViewTeamLeaveBalances(req.user);
    if (!isAdminUser(req.user) && !canViewTeam) {
      return res.status(403).json({ success: false, message: "Only HR/superAdmin/admin/team leaders can access" });
    }

    const { status = "pending", search = "" } = req.query || {};
    const page = Math.max(1, Number.parseInt(req.query?.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query?.limit, 10) || 10));
    const usePagination = req.query?.page !== undefined || req.query?.limit !== undefined;
    const query = {};
    if (status === "calendar") query.status = { $in: ["pending", "approved"] };
    else if (status && status !== "all") query.status = status;
    const requestedRangeStart = req.query?.startDate ? startOfDay(req.query.startDate) : null;
    const requestedRangeEnd = req.query?.endDate ? startOfDay(req.query.endDate) : null;
    if (requestedRangeStart && requestedRangeEnd) {
      if (requestedRangeStart > requestedRangeEnd) {
        return res.status(400).json({ success: false, message: "Invalid leave calendar date range" });
      }
      query.startDate = { $lte: requestedRangeEnd };
      query.endDate = { $gte: requestedRangeStart };
    }

    let userFilterIds = null;
    const normalizedSearch = String(search || "").trim();
    if (normalizedSearch) {
      const regex = new RegExp(normalizedSearch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      const users = await User.find({
        $or: [{ username: regex }, { pseudoName: regex }, { realName: regex }, { empId: regex }],
      })
        .select("_id")
        .lean();
      userFilterIds = users.map((u) => u._id);
      if (!userFilterIds.length) {
        return res.status(200).json({
          success: true,
          requests: [],
          ...(usePagination ? { pagination: { page, limit, total: 0, totalPages: 0 } } : {}),
        });
      }
    }

    if (!isAdminUser(req.user)) {
      const teamMembers = await getTeamMembersByTeamLeader(req.user._id, new Date());
      const teamUserIds = teamMembers.map((member) => member?.userId).filter(Boolean);
      const scopedUserIds = userFilterIds
        ? teamUserIds.filter((id) => userFilterIds.some((filteredId) => String(filteredId) === String(id)))
        : teamUserIds;
      if (!scopedUserIds.length) {
        return res.status(200).json({
          success: true,
          requests: [],
          ...(usePagination ? { pagination: { page, limit, total: 0, totalPages: 0 } } : {}),
        });
      }
      query.userId = { $in: scopedUserIds };
    } else if (userFilterIds) {
      query.userId = { $in: userFilterIds };
    }

    let requestFind = LeaveRequest.find(query)
      .sort({ createdAt: -1, _id: -1 })
      .select("userId leaveType startSession endSession startDate endDate requestedDays sandwichDays chargedDays reason appliedBy appliedByUser appliedOnBehalf status reviewedBy reviewedAt reviewComment createdAt")
      .populate("userId", "username pseudoName realName empId department dateOfJoining")
      .populate("reviewedBy", "username pseudoName realName")
      .populate("appliedByUser", "username pseudoName realName");

    if (usePagination) {
      requestFind = requestFind.skip((page - 1) * limit).limit(limit);
      const [requests, total] = await Promise.all([
        requestFind.lean(),
        LeaveRequest.countDocuments(query),
      ]);
      return res.status(200).json({
        success: true,
        requests,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      });
    }

    const requests = await requestFind.lean();

    return res.status(200).json({ success: true, requests });
  } catch (error) {
    console.error("getAdminLeaveRequests error:", error);
    return res.status(500).json({ success: false, message: "Failed to fetch leave requests" });
  }
};

export const reviewLeaveRequest = async (req, res) => {
  try {
    if (!isAdminUser(req.user)) {
      return res.status(403).json({ success: false, message: "Only HR/superAdmin/admin can review" });
    }

    const requestId = req.params.id;
    const { action, comment } = req.body || {};
    const normalizedAction = String(action || "").trim().toLowerCase();
    const reviewRemark = String(comment || "").trim();
    if (!["approve", "reject", "reset"].includes(normalizedAction)) {
      return res.status(400).json({ success: false, message: "Action must be approve, reject or reset" });
    }
    if (normalizedAction !== "reset" && reviewRemark.length < 5) {
      return res.status(400).json({
        success: false,
        message: "Please add a clear remark for approving/rejecting (minimum 5 characters)",
      });
    }

    const leaveRequest = await LeaveRequest.findById(requestId);
    if (!leaveRequest) {
      return res.status(404).json({ success: false, message: "Leave request not found" });
    }
    if (normalizedAction === "reset") {
      if (!isSuperAdminUser(req.user)) {
        return res.status(403).json({ success: false, message: "Only superAdmin can reset reviewed requests" });
      }
      if (!["approved", "rejected"].includes(leaveRequest.status)) {
        return res.status(400).json({ success: false, message: "Only approved or rejected requests can be reset" });
      }

      const targetStatus = leaveRequest.status === "approved" ? "rejected" : "approved";
      let balance = null;
      if (leaveRequest.status === "approved") {
        await syncRosterLeaveOverride({
          request: leaveRequest,
          clear: true,
        });
        const resetResult = await revertApprovedLeaveUsage({ request: leaveRequest });
        if (!resetResult.ok) {
          await syncRosterLeaveOverride({
            request: leaveRequest,
            leaveStatus: leaveRequest.leaveType,
          });
          return res.status(400).json({ success: false, message: resetResult.message || "Failed to reset leave usage" });
        }
        balance = resetResult.balance;
        leaveRequest.status = "rejected";
        leaveRequest.reviewedBy = req.user._id;
        leaveRequest.reviewedAt = new Date();
      } else {
        await syncRosterLeaveOverride({
          request: leaveRequest,
          leaveStatus: leaveRequest.leaveType,
        });
        const approveResult = await applyApprovedLeaveUsage({
          request: leaveRequest,
          approverId: req.user._id,
        });
        if (!approveResult.ok) {
          await syncRosterLeaveOverride({
            request: leaveRequest,
            clear: true,
          });
          return res.status(400).json({ success: false, message: approveResult.message || "Failed to approve leave usage" });
        }
        balance = approveResult.balance;
      }
      leaveRequest.reviewTrail = [
        ...(Array.isArray(leaveRequest.reviewTrail) ? leaveRequest.reviewTrail : []),
        {
          action: "reset",
          remark: reviewRemark,
          actorId: req.user._id,
          actorName: req.user?.pseudoName || req.user?.realName || req.user?.username || "",
          at: new Date(),
        },
      ];
      await leaveRequest.save();

      return res.status(200).json({
        success: true,
        message: `Leave request moved to ${targetStatus}`,
        request: leaveRequest,
        balance: balance ? serializeBalance(balance) : undefined,
      });
    }
    if (leaveRequest.status !== "pending") {
      return res.status(400).json({ success: false, message: "Only pending request can be reviewed" });
    }

    const { APPROVAL_MAX_DAYS } = getLeaveConfig();
    if (leaveRequest.chargedDays > APPROVAL_MAX_DAYS) {
      return res.status(400).json({
        success: false,
        message: `Cannot approve more than ${APPROVAL_MAX_DAYS} days in one request`,
      });
    }

    if (normalizedAction === "reject") {
      leaveRequest.status = "rejected";
      leaveRequest.reviewedBy = req.user._id;
      leaveRequest.reviewedAt = new Date();
      leaveRequest.reviewComment = reviewRemark;
      leaveRequest.reviewTrail = [
        ...(Array.isArray(leaveRequest.reviewTrail) ? leaveRequest.reviewTrail : []),
        {
          action: "rejected",
          remark: reviewRemark,
          actorId: req.user._id,
          actorName: req.user?.pseudoName || req.user?.realName || req.user?.username || "",
          at: new Date(),
        },
      ];
      await leaveRequest.save();
      return res.status(200).json({ success: true, message: "Leave request rejected", request: leaveRequest });
    }

    await syncRosterLeaveOverride({
      request: leaveRequest,
      leaveStatus: leaveRequest.leaveType,
    });
    const result = await applyApprovedLeaveUsage({
      request: leaveRequest,
      approverId: req.user._id,
    });
    if (!result.ok) {
      await syncRosterLeaveOverride({
        request: leaveRequest,
        clear: true,
      });
      return res.status(400).json({ success: false, message: result.message });
    }
    leaveRequest.reviewComment = reviewRemark;
    leaveRequest.reviewTrail = [
      ...(Array.isArray(leaveRequest.reviewTrail) ? leaveRequest.reviewTrail : []),
      {
        action: "approved",
        remark: reviewRemark,
        actorId: req.user._id,
        actorName: req.user?.pseudoName || req.user?.realName || req.user?.username || "",
        at: new Date(),
      },
    ];
    await leaveRequest.save();

    return res.status(200).json({
      success: true,
      message: "Leave request approved",
      request: leaveRequest,
      balance: serializeBalance(result.balance),
    });
  } catch (error) {
    console.error("reviewLeaveRequest error:", error);
    return res.status(500).json({ success: false, message: "Failed to review leave request" });
  }
};

export const getAdminLeaveDashboard = async (req, res) => {
  try {
    if (!canViewTeamLeaveBalances(req.user)) {
      return res.status(403).json({ success: false, message: "Only HR/superAdmin/admin/team leaders can access" });
    }

    const isManagementUser = isAdminUser(req.user);
    const page = Math.max(1, Number.parseInt(req.query?.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query?.limit, 10) || 10));
    const search = String(req.query?.search || "").trim();
    const includeEmployeeOptions = req.query?.includeEmployeeOptions === "true";
    const teamMembers = isManagementUser ? [] : await getTeamMembersByTeamLeader(req.user._id, new Date());
    const teamMemberIds = [...new Set(teamMembers.map((member) => String(member?.userId || "")).filter(Boolean))];
    const employeeQuery = isManagementUser
      ? { accountType: "employee" }
      : { _id: { $in: teamMemberIds } };
    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      employeeQuery.$or = [
        { username: regex },
        { pseudoName: regex },
        { realName: regex },
        { empId: regex },
        { department: regex },
      ];
    }

    const employeeProjection = "_id username pseudoName realName empId dateOfJoining department";
    const shouldComputeGlobalStats = isSuperAdminUser(req.user);
    const totalEmployeesPromise = shouldComputeGlobalStats
      ? User.countDocuments({ accountType: "employee" }).exec()
      : Promise.resolve(0);
    const filteredEmployeeCountPromise = search
      ? User.countDocuments(employeeQuery).exec()
      : shouldComputeGlobalStats
        ? totalEmployeesPromise
        : isManagementUser
          ? User.countDocuments(employeeQuery).exec()
          : Promise.resolve(teamMemberIds.length);
    const statusCountsPromise = shouldComputeGlobalStats
      ? LeaveRequest.aggregate([
          { $match: { status: { $in: ["pending", "approved"] } } },
          { $group: { _id: "$status", count: { $sum: 1 } } },
        ]).exec()
      : Promise.resolve([]);
    const [employees, filteredEmployeeCount, totalEmployees, employeeOptions, statusCounts] = await Promise.all([
      User.find(employeeQuery)
        .select(employeeProjection)
        .sort({ pseudoName: 1, username: 1, _id: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      filteredEmployeeCountPromise,
      totalEmployeesPromise,
      includeEmployeeOptions && isSuperAdminUser(req.user)
        ? User.find({ accountType: "employee" })
            .select("_id username pseudoName realName empId department")
            .sort({ pseudoName: 1, username: 1, _id: 1 })
            .lean()
        : Promise.resolve(undefined),
      statusCountsPromise,
    ]);

    const employeeIds = employees.map((e) => e._id);
    const { start: financialYearStart } = getFinancialYearBounds(new Date());
    const balanceDocs = employeeIds.length
      ? await LeaveBalance.find({
          $or: [
            { userId: { $in: employeeIds }, financialYearStart },
            { user: { $in: employeeIds }, financialYearStart },
            { userId: { $in: employeeIds }, year: financialYearStart.getFullYear() },
            { user: { $in: employeeIds }, year: financialYearStart.getFullYear() },
          ],
        })
          .select("user userId year financialYearStart credited used available currentCredited currentUsed currentAvailable flAdjustments")
          .lean()
      : [];
    const balanceDocsByUser = new Map();
    for (const balanceDoc of balanceDocs) {
      const userId = String(balanceDoc.userId || balanceDoc.user || "");
      if (userId && !balanceDocsByUser.has(userId)) balanceDocsByUser.set(userId, balanceDoc);
    }

    const pendingCount = statusCounts.find((item) => item._id === "pending")?.count || 0;
    const approvedCount = statusCounts.find((item) => item._id === "approved")?.count || 0;

    const employeeRows = employees.map((emp) => {
      const balanceDoc = balanceDocsByUser.get(String(emp._id));
      const probationEnd = getProbationEndDate(emp.dateOfJoining);
      const probationCompleted = probationEnd ? new Date() >= probationEnd : true;
      const balance = balanceDoc
        ? maskPaidLeavesDuringProbation(serializeBalance(balanceDoc), probationCompleted)
        : null;
      return {
        userId: emp._id,
        name: emp.pseudoName || emp.username,
        username: emp.username,
        empId: emp.empId || "",
        department: emp.department || "",
        dateOfJoining: emp.dateOfJoining || null,
        balance,
        currentLeaveBalance: balance?.currentLeaveBalance || 0,
        flAdjustments: balance?.flAdjustments || [],
      };
    });

    return res.status(200).json({
      success: true,
      stats: {
        totalEmployees,
        pendingRequests: pendingCount,
        approvedRequests: approvedCount,
      },
      employees: employeeRows,
      ...(employeeOptions ? { employeeOptions } : {}),
      pagination: {
        page,
        limit,
        total: filteredEmployeeCount,
        totalPages: Math.ceil(filteredEmployeeCount / limit),
        search,
      },
      config: getLeaveConfig(),
    });
  } catch (error) {
    console.error("getAdminLeaveDashboard error:", error);
    return res.status(500).json({ success: false, message: "Failed to fetch leave dashboard" });
  }
};


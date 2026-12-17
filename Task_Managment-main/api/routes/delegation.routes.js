// routes/delegation.js
import express from "express";
import {
  createDelegation,
  getActiveDelegations,
  endDelegationEarly,
  getDelegationHistory,
  getAllTeamLeadersForDropdown,
  getTeamMembersForTeamLeader,
  getMyDelegations   
} from "../Controllers/delegation.controller.js";
import { authMiddleware } from "../Middlewares/auth.middleware.js";
import Delegation from "../Modals/Delegation/delegation.modal.js";

const router = express.Router();
const canManageDelegation = (req, res, next) => {
  const accountType = String(req.user?.accountType || "").trim();
  const department = String(req.user?.department || "").trim().toLowerCase();
  const isHrOrSuperAdmin = accountType === "HR" || accountType === "superAdmin";
  const isOpsMetaEmployee = accountType === "employee" && department === "ops - meta";

  if (isHrOrSuperAdmin || isOpsMetaEmployee) return next();
  return res.status(403).json({ message: "Forbidden: You do not have access to delegation management" });
};
const getUtcDayRange = (base = new Date()) => {
  const startOfDayUtc = new Date(
    Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), 0, 0, 0, 0)
  );
  const endOfDayUtc = new Date(
    Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), 23, 59, 59, 999)
  );
  return { startOfDayUtc, endOfDayUtc };
};

router.use(authMiddleware);
router.post("/", canManageDelegation, createDelegation);
router.get("/active", canManageDelegation, getActiveDelegations);
router.put("/:id/end", canManageDelegation, endDelegationEarly);
router.get("/history/:delegatorId", canManageDelegation, getDelegationHistory);
router.get("/team-leaders", canManageDelegation, getAllTeamLeadersForDropdown);
router.get("/team-leaders/:teamLeaderId/members", canManageDelegation, getTeamMembersForTeamLeader);
router.get("/my-delegations", getMyDelegations);
router.get("/my-delegated-work", async (req, res) => {
  try {
    
    const now = new Date();
    const { startOfDayUtc, endOfDayUtc } = getUtcDayRange(now);
    const delegations = await Delegation.find({
      delegator: req.user._id,
      status: "active",
      startDate: { $lte: endOfDayUtc },
      endDate: { $gte: startOfDayUtc }
    }).populate("assignee", "username department _id");
    
    res.json({
      success: true,
      data: delegations
    });
  } catch (error) {
    console.error("Error in my-delegated-work:", error);
    res.status(500).json({ 
      success: false, 
      message: error.message,
      data: []
    });
  }
});
router.get("/my-all-delegations", async (req, res) => {
  try {
    const now = new Date();
    const { startOfDayUtc, endOfDayUtc } = getUtcDayRange(now);
    
    const asDelegator = await Delegation.find({
      delegator: req.user._id,
      status: "active",
      startDate: { $lte: endOfDayUtc },
      endDate: { $gte: startOfDayUtc }
    }).populate("assignee", "username department");
    
    const asAssignee = await Delegation.find({
      assignee: req.user._id,
      status: "active",
      startDate: { $lte: endOfDayUtc },
      endDate: { $gte: startOfDayUtc }
    }).populate("delegator", "username department");
    
    res.json({
      success: true,
      data: {
        asDelegator,
        asAssignee
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;

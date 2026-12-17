import jwt from "jsonwebtoken";
import User from "../Modals/User.modal.js";
import {
  getRoleType,
  isHrDepartment,
  normalizeDepartment,
} from "../utils/roleAccess.js";

export const authMiddleware = async (req, res, next) => {
  try {
    // ⭐ NEW: check if any superAdmin exists
    const superAdminExists = req.path === "/signup"
      ? await User.exists({ accountType: "superAdmin" })
      : true;

    // ⭐ NEW: allow first superAdmin signup without token
    if (!superAdminExists && req.path === "/signup") {
      return next();
    }

    const authHeader = req.headers["authorization"];
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res
        .status(401)
        .json({ message: "Unauthorized: No token provided" });
    }

    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.id).select("-password");
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    if (user.isActive === false) {
      return res.status(403).json({ message: "Account is inactive. Please contact HR/admin." });
    }

    const normalizedDepartment = normalizeDepartment(user.department);
    user.normalizedDepartment = normalizedDepartment;
    user.roleType = getRoleType(user);
    user.legacyAccountType = user.accountType;
    if (user.accountType === "floorStatus") {
      user.accountType = "floorStatus";
    } else if (isHrDepartment(user) && user.accountType !== "superAdmin") {
      user.accountType = "HR";
    } else if (user.accountType === "agent" || user.accountType === "supervisor") {
      user.accountType = "employee";
    }

    req.user = user;
    const isVendorIdCardRequest =
      req.method === "GET" &&
      String(req.originalUrl || "").split("?")[0].endsWith("/vendor/id-cards");
    if (
      user.roleType === "vendor" &&
      !isVendorIdCardRequest
    ) {
      return res.status(403).json({ message: "Vendor accounts can only access employee ID cards" });
    }
    next();
  } catch (err) {
    console.error("Auth Middleware Error:", err.message);
    return res.status(403).json({ message: "Invalid or expired token" });
  }
};

export const checkRole = (allowedRoles = []) => {
  return (req, res, next) => {
    const userRole = req.user?.accountType;
    if (!userRole) {
      return res.status(401).json({ message: "Unauthorized: User role not found" });
    }

    if (!allowedRoles.includes(userRole)) {
      return res.status(403).json({ message: "Forbidden: You do not have access to this resource" });
    }

    next();
  };
};

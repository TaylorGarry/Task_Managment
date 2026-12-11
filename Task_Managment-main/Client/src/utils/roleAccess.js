export const DEPARTMENT_OPTIONS = [
  "Accounts",
  "Customer Service",
  "Developer",
  "IT",
  "Marketing",
  "Operations",
  "Sales",
  "SEO",
  "Ticketing",
  "HR",
];

const DEPARTMENT_ALIASES = {
  "ops - meta": "Operations",
  "ops-meta": "Operations",
  "ops meta": "Operations",
  ops: "Operations",
  operations: "Operations",
  cs: "Customer Service",
  "customer service": "Customer Service",
  seo: "SEO",
  hr: "HR",
};

const normalizeText = (value = "") => {
  const text = typeof value === "object" && value !== null ? value.name : value;
  return String(text || "").trim();
};
const TEAM_LEADER_DESIGNATION_RE = /\bteam\s*leader\b/i;

export const normalizeDepartment = (department = "") => {
  const raw = normalizeText(department);
  if (!raw) return "";
  const alias = DEPARTMENT_ALIASES[raw.toLowerCase()];
  if (alias) return alias;
  return raw;
};

export const getRoleType = (userLike = {}) => {
  const accountType = String(userLike?.accountType || "").trim().toLowerCase();

  if (accountType === "superadmin") return "superAdmin";
  if (accountType === "floorstatus") return "floorStatus";
  if (accountType === "supervisor") return "supervisor";
  if (accountType === "agent") return "agent";

  if (accountType === "employee") {
    return userLike?.isTeamLeader ? "supervisor" : "agent";
  }

  if (["admin", "hr", "operations", "am"].includes(accountType)) {
    return "supervisor";
  }

  return userLike?.isTeamLeader ? "supervisor" : "agent";
};

export const isTeamLeaderUser = (userLike = {}) => {
  if (!userLike) return false;
  if (Boolean(userLike?.isTeamLeader)) return true;
  const designation = String(userLike?.designation || "").trim();
  return TEAM_LEADER_DESIGNATION_RE.test(designation);
};

export const isSuperAdmin = (userLike = {}) => getRoleType(userLike) === "superAdmin";
export const isFloorStatus = (userLike = {}) => getRoleType(userLike) === "floorStatus";
export const isSupervisor = (userLike = {}) => getRoleType(userLike) === "supervisor";
export const isAgent = (userLike = {}) => getRoleType(userLike) === "agent";

export const isHrDepartment = (userLike = {}) => {
  const normalizedDepartment = normalizeDepartment(userLike?.department);
  return normalizedDepartment === "HR" || String(userLike?.accountType || "").trim().toLowerCase() === "hr";
};

export const isAccountsDepartment = (userLike = {}) => {
  const normalizedDepartment = normalizeDepartment(userLike?.department);
  const dep = String(normalizedDepartment || userLike?.department || "").trim().toLowerCase();
  return dep === "account" || dep === "accounts";
};

export const isPrivilegedUser = (userLike = {}) => isSuperAdmin(userLike) || isHrDepartment(userLike);

export const canManageAdminPanels = (userLike = {}) => isPrivilegedUser(userLike);

export const canUploadPunchTimes = (userLike = {}) => {
  const accountType = String(userLike?.accountType || "").trim().toLowerCase();
  if (["hr", "superadmin", "it"].includes(accountType)) return true;
  if (accountType !== "employee") return false;

  const department = userLike?.department;
  const departmentName = typeof department === "object" && department !== null
    ? department.name
    : department;
  return ["hr", "it", "admin", "accounts"].includes(
    String(departmentName || "").trim().toLowerCase()
  );
};

export const canAccessAttendanceUpdate = (userLike = {}) => {
  if (isPrivilegedUser(userLike)) return true;
  return getRoleType(userLike) === "agent" || getRoleType(userLike) === "supervisor";
};

export const getRoleLabel = (userLike = {}) => {
  const roleType = getRoleType(userLike);
  if (roleType === "superAdmin") return "Super Admin";
  if (roleType === "supervisor") return "Supervisor";
  return "Agent";
};

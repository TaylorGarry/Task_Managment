import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import http from "http";
import { Server } from "socket.io";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

import authRoutes from "./routes/auth.routes.js";
import taskRoutes from "./routes/task.routes.js";
import taskStatusRoutes from "./routes/taskStatus.routes.js";
import remarkRoutes from "./routes/remark.routes.js";
import rosterRoutes from "./routes/roster.routes.js";
import chatRoutes from "./routes/chat.routes.js";
import messageRoutes from "./routes/message.routes.js";
import pushRoutes from "./routes/push.routes.js";
import delegationRoutes from "./routes/delegation.routes.js";  // ← ADD THIS
import leaveRoutes from "./routes/leave.routes.js";
import notificationRoutes from "./routes/notification.routes.js";
import punchxRoutes from "./routes/punchx.routes.js";
import payrollAttendanceRoutes from "./routes/payrollAttendance.routes.js";
import kraRoutes from "./routes/kra.routes.js";
import announcementRoutes from "./routes/announcement.routes.js";
import employeeExitRoutes from "./routes/employeeExit.routes.js";
import attendanceAuditRoutes from "./routes/attendanceAudit.routes.js";
// import aiAssistantRoutes from "./routes/aiAssistant.routes.js";
import { authMiddleware } from "./Middlewares/auth.middleware.js";
import { isFloorStatus, isPrivilegedUser, normalizeDepartment } from "./utils/roleAccess.js";
import ticketRoutes from "./routes/ticket.routes.js";
import salarySlipRoutes from "./routes/salarySlip.routes.js";
import employeeOnboardingPublic from "./routes/employeeOnboarding.public.routes.js";
import publicEmployeeDetailsRoutes from "./routes/publicEmployeeDetails.routes.js";

import onboardingPublicRoutes from "./routes/onboarding.public.routes.js";
dotenv.config();
const app = express();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.join(process.cwd(), 'uploads', 'temp');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: [
      "http://localhost:5173",
      "https://crm.terranovasolutions.in",
      "https://crm.fdbs.in",
    ],
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
    credentials: true,
  },
  pingTimeout: 60000,
  pingInterval: 25000,
  connectionStateRecovery: {
    maxDisconnectionDuration: 2 * 60 * 1000,
    skipMiddlewares: true,
  }
});

app.set("trust proxy", true);

const allowedOrigins = [
  "http://localhost:5173",
  "https://crm.terranovasolutions.in",
  "https://crm.fdbs.in",
];

app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "socket-id"],
    credentials: true,
    exposedHeaders: ["socket-id"]
  })
);

const allowedIPs = [
  "182.71.112.82",
  // "182.75.147.210",
  "182.95.42.106",
  "14.97.83.226",
  "127.0.0.1",
  "103.21.187.189",
  "14.195.18.186",
  "125.19.155.138",
  "84.17.35.82",
  "::1",
];

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

const ATTENDANCE_SLOW_API_MS = Number.parseInt(process.env.ATTENDANCE_SLOW_API_MS || "800", 10);
app.use((req, res, next) => {
  const isAttendanceRoute = req.originalUrl?.includes("/api/v1/roster");
  if (!isAttendanceRoute) return next();
  const startedAt = Date.now();
  res.on("finish", () => {
    const durationMs = Date.now() - startedAt;
    if (durationMs >= ATTENDANCE_SLOW_API_MS) {
      console.log(
        `[SlowAPI] ${req.method} ${req.originalUrl} ${durationMs}ms status=${res.statusCode}`
      );
    }
  });
  next();
});

app.use((req, res, next) => {
  req.io = io;
  next();
});


const publicRoutes = [
  "/api/v1/login",
  "/api/v1/signup",
  "/api/v1/logout",
  // ── Public onboarding routes (token-gated internally, no login) ──
  "/api/v1/employee/onboarding/v2/verify",
  "/api/v1/employee/onboarding/v2/upload-asset",
  "/api/v1/employee/onboarding/v2/submit",
  "/api/v1/employee/onboarding/v2/esign/verify",
  "/api/v1/employee/onboarding/v2/esign/sign",

  // ── Old onboarding flow (18 docs) — backward compat for existing email links ──
  "/api/v1/employee/onboarding/verify",
  "/api/v1/employee/onboarding/upload-asset",
  "/api/v1/employee/onboarding/submit",

  // ── NEW: Public employee details form ──
  "/api/public/employee-details/verify",
  "/api/public/employee-details/submit",

  // ── Public static files (policy PDFs, uploaded docs, offer letters) ──
  "/policies",
  "/storage/onboarding",
  "/storage/offerLetters",

  "/api/v1/onboarding/application/verify",
  "/api/v1/onboarding/application/upload-asset",
  "/api/v1/onboarding/application/submit",

  "/assets",
];


// const publicRoutes = [
//   "/api/v1/login",
//   "/api/v1/signup",
//   "/api/v1/logout",
//   // ── Public onboarding routes (token-gated internally, no login) ──
//   "/api/v1/employee/onboarding/v2/verify",
//   "/api/v1/employee/onboarding/v2/upload-asset",
//   "/api/v1/employee/onboarding/v2/submit",
//   "/api/v1/employee/onboarding/v2/esign/verify",
//   "/api/v1/employee/onboarding/v2/submit",
//   "/api/v1/employee/onboarding/v2/esign/verify",
//   "/api/v1/employee/onboarding/v2/esign/sign",

//   // ── Old onboarding flow (18 docs) — backward compat for existing email links ──
//   "/api/v1/employee/onboarding/verify",
//   "/api/v1/employee/onboarding/upload-asset",
//   "/api/v1/employee/onboarding/submit",

//   // ── Public static files (policy PDFs, uploaded docs, offer letters) ──
//   "/policies",
//   "/storage/onboarding",
//   "/storage/offerLetters",
// ];
const ipFreeRoutes = [
  "/api/v1/push/subscribe"
];

const ENFORCE_IP_RESTRICTION = true;

// app.use((req, res, next) => {
//   if (publicRoutes.includes(req.path)) {
//     return next();
//   }
//   return authMiddleware(req, res, next);
// });

const isPublicRoute = (reqPath = "") =>
  publicRoutes.some((p) =>
    p.endsWith("/") ? reqPath.startsWith(p) : reqPath === p || reqPath.startsWith(p + "/")
  );

app.use((req, res, next) => {
  if (req.path.includes("employee-details")) {
    console.log("[AUTH-GATE DEBUG] path=", JSON.stringify(req.path));
    console.log("[AUTH-GATE DEBUG] isPublicRoute=", isPublicRoute(req.path));
    console.log("[AUTH-GATE DEBUG] publicRoutes=", publicRoutes);
  }
  if (isPublicRoute(req.path)) return next();
  return authMiddleware(req, res, next);
});

app.use((req, res, next) => {
  if (!ENFORCE_IP_RESTRICTION) return next();

  if (isPublicRoute(req.path)) return next();
  // if (ipFreeRoutes.includes(req.path)) return next();

  if (ipFreeRoutes.some((p) => req.path === p || req.path.startsWith(p + "/"))) return next();
  let clientIp =
    req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
    req.socket?.remoteAddress ||
    req.ip ||
    "";

  clientIp = String(clientIp || "").replace("::ffff:", "").toLowerCase();
  if (clientIp.includes("%")) clientIp = clientIp.split("%")[0];
  if (!clientIp) {
    return res.status(403).json({
      success: false,
      message: "Access denied: Unable to detect client IP",
    });
  }

  if (isPrivilegedUser(req.user || {})) return next();
  if (isFloorStatus(req.user || {})) return next();
  if (normalizeDepartment(req.user?.department) === "Transport") return next();

  if (allowedIPs.includes(clientIp)) return next();

  return res.status(403).json({
    success: false,
    message: `Access denied: IP ${clientIp} not allowed`,
  });
});

io.use(async (socket, next) => {
  try {
    console.log("Socket connection attempt:", {
      auth: socket.handshake.auth,
      query: socket.handshake.query
    });

    let userId = socket.handshake.auth.userId ||
      socket.handshake.query.userId;

    if (userId === "undefined" || userId === "null") {
      console.log("Invalid userId format, setting as anonymous");
      userId = null;
    }

    if (userId) {
      socket.userId = userId;
      console.log("Socket authenticated for user:", userId);
      return next();
    }

    console.log("Socket connection without valid userId, allowing as anonymous");
    socket.userId = 'anonymous_' + Date.now();
    next();

  } catch (error) {
    console.error("Socket middleware error:", error);
    socket.userId = 'error_' + Date.now();
    next();
  }
});

const connectedUsers = new Map();

io.on("connection", (socket) => {
  console.log("User connected:", socket.userId, "Socket ID:", socket.id);

  connectedUsers.set(socket.userId, socket.id);
  socket.join(socket.userId);

  socket.broadcast.emit("user_online", { userId: socket.userId });

  socket.on("join_chat", (chatId) => {
    socket.join(chatId);
    console.log(`User ${socket.userId} joined chat ${chatId}`);
  });

  socket.on("leave_chat", (chatId) => {
    socket.leave(chatId);
    console.log(`User ${socket.userId} left chat ${chatId}`);
  });

  socket.on("typing", ({ chatId }) => {
    socket.to(chatId).emit("user_typing", {
      userId: socket.userId,
      chatId
    });
  });

  socket.on("stop_typing", ({ chatId }) => {
    socket.to(chatId).emit("user_stop_typing", {
      userId: socket.userId,
      chatId
    });
  });

  socket.on("message_edited", (data) => {
    console.log(`User ${socket.userId} editing message ${data.messageId} in chat ${data.chatId}`);

    socket.to(data.chatId).emit("message_edited", {
      ...data,
      editedBy: socket.userId,
      editedAt: new Date()
    });
  });

  socket.on("message_deleted", (data) => {
    console.log(`User ${socket.userId} deleting message ${data.messageId} in chat ${data.chatId}`);

    socket.to(data.chatId).emit("message_deleted", {
      ...data,
      deletedBy: socket.userId,
      deletedAt: new Date()
    });
  });

  socket.on("message_reaction", (data) => {
    console.log(`User ${socket.userId} reacted to message ${data.messageId} in chat ${data.chatId}`);

    socket.to(data.chatId).emit("message_reaction", {
      ...data,
      reactedBy: socket.userId,
      reactedAt: new Date()
    });
  });

  socket.on("message_delivered", ({ messageId, chatId, receiverId }) => {
    socket.to(chatId).emit("message_status_update", {
      messageId,
      status: "delivered",
      receiverId
    });
  });

  socket.on("message_seen", ({ chatId, userId }) => {
    socket.to(chatId).emit("message_status_update", {
      chatId,
      status: "seen",
      userId
    });
  });

  socket.on("disconnect", () => {
    console.log("👋 User disconnected:", socket.userId);
    connectedUsers.delete(socket.userId);
    socket.broadcast.emit("user_offline", { userId: socket.userId });
  });

  socket.on("get_online_users", () => {
    const online = Array.from(connectedUsers.keys());
    socket.emit("online_users_list", online);
  });

  socket.on("error", (error) => {
    console.error("Socket error:", error);
  });
});

// Public onboarding routes — no auth, no IP restriction (already whitelisted above)
app.use("/api/v1", employeeOnboardingPublic);

// New
app.use("/api/v1", onboardingPublicRoutes);

// Static file serving
app.use("/policies", express.static(path.resolve("assets/policies")));
app.use("/storage/onboarding", express.static(path.resolve("storage/onboarding")));
app.use("/storage/offerLetters", express.static(path.resolve("storage", "offerLetters")));

app.use("/assets", express.static(path.join(__dirname, "assets")));
// ============= ROUTES REGISTRATION =============
app.use("/api/v1", authRoutes);
app.use("/api/public/employee-details", publicEmployeeDetailsRoutes);
app.use("/api/v1/tasks", taskRoutes);
app.use("/api/v1/task-status", taskStatusRoutes);
app.use("/api/remarks", remarkRoutes);
app.use("/api/v1/roster", rosterRoutes);
app.use("/api/chats", chatRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/v1/push", pushRoutes);
app.use("/api/v1/delegations", delegationRoutes);
app.use("/api/v1/leaves", leaveRoutes);
app.use("/api/v1/notifications", notificationRoutes);
app.use("/api/v1/punchx", punchxRoutes);
app.use("/api/v1/payroll", payrollAttendanceRoutes);
app.use("/api/v1/kras", kraRoutes);
app.use("/api/v1/announcements", announcementRoutes);
app.use("/api/v1/employee-exit", employeeExitRoutes);
app.use("/api/employee-exit", employeeExitRoutes);
app.use("/api/v1/attendance", attendanceAuditRoutes);
// app.use("/api/v1/ai-assistant", aiAssistantRoutes);
app.use("/api/v1/tickets", ticketRoutes);
app.use("/api/payroll", salarySlipRoutes);

app.get("/", (req, res) => {
  res.json({
    status: "SUCCESS",
    message: "Task Management API is running with Socket.io!",
    version: "1.0.0",
    timestamp: new Date().toISOString(),
    features: {
      chat: true,
      realtime: true,
      fileUpload: true,
      messageEdit: true,
      messageDelete: true,
      reactions: true,
      delegation: true  // ← ADD THIS
    }
  });
});

app.get("/check-ip", (req, res) => {
  const clientIp =
    req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
    req.socket.remoteAddress?.replace("::ffff:", "");

  res.json({
    detectedIP: clientIp,
    allowedIPs: allowedIPs,
    message: "Use this IP to add to allowedIPs array if needed",
  });
});

app.get("/socket-debug", (req, res) => {
  const sockets = Array.from(io.sockets.sockets.values());
  const rooms = Array.from(io.sockets.adapter.rooms.entries());

  res.json({
    totalConnections: sockets.length,
    connections: sockets.map(socket => ({
      id: socket.id,
      userId: socket.userId,
      connectedAt: socket.handshake.issued,
      rooms: Array.from(socket.rooms),
      handshake: {
        auth: socket.handshake.auth,
        query: socket.handshake.query
      }
    })),
    activeRooms: rooms.map(([roomId, socketIds]) => ({
      roomId,
      memberCount: socketIds.size,
      isChatRoom: roomId.length === 24 || roomId.startsWith('chat_')
    })),
    connectedUsers: Array.from(connectedUsers.entries()).map(([userId, socketId]) => ({
      userId,
      socketId
    }))
  });
});

app.get("/socket-health", (req, res) => {
  const activeRooms = Array.from(io.sockets.adapter.rooms);
  const chatRooms = activeRooms.filter(([roomId]) =>
    roomId.length === 24 ||
    roomId.startsWith('chat_') ||
    /^[0-9a-fA-F]{24}$/.test(roomId)
  );

  res.json({
    socket: {
      connectedClients: io.engine.clientsCount,
      activeRooms: activeRooms.length,
      chatRooms: chatRooms.length,
      connectedUsers: Array.from(connectedUsers.keys()),
      connectedUsersCount: connectedUsers.size,
      status: "active"
    }
  });
});

app.post("/api/test-upload", (req, res) => {
  res.json({
    message: "Upload endpoint is working",
    uploadDir: uploadsDir,
    exists: fs.existsSync(uploadsDir)
  });
});

setInterval(() => {
  const now = Date.now();
  const maxAge = 30 * 60 * 1000;

  if (fs.existsSync(uploadsDir)) {
    fs.readdir(uploadsDir, (err, files) => {
      if (err) return;

      files.forEach(file => {
        const filePath = path.join(uploadsDir, file);
        fs.stat(filePath, (err, stats) => {
          if (err) return;

          if (now - stats.mtimeMs > maxAge) {
            fs.unlink(filePath, (err) => {
              if (!err) console.log(`🧹 Cleaned up old temp file: ${file}`);
            });
          }
        });
      });
    });
  }
}, 60 * 60 * 1000);

app.use((req, res) => {
  res.status(404).json({
    error: "API endpoint not found",
    path: req.originalUrl,
    method: req.method,
  });
});

app.use((err, req, res, next) => {
  console.error("❌ Error:", err.message);
  console.error("Stack:", err.stack);

  if (err.message.includes("CORS")) {
    return res.status(403).json({
      success: false,
      message: "CORS not allowed for this origin"
    });
  }

  if (err.name === "MulterError") {
    return res.status(400).json({
      success: false,
      message: "File upload error",
      error: err.message
    });
  }

  if (err.type === "entity.too.large" || err.status === 413) {
    return res.status(413).json({
      success: false,
      message: "Request payload is too large",
      error: process.env.NODE_ENV === "production" ? "Payload too large" : err.message,
    });
  }

  res.status(500).json({
    success: false,
    message: "Internal Server Error",
    error: process.env.NODE_ENV === "production" ? "Something went wrong!" : err.message,
  });
});

export { app, io, server };
export default server;

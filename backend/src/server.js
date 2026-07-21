const express = require("express");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
require("dotenv").config();

const pool = require("./db/db");
const authRoutes = require("./routes/authRoutes");
const conversationRoutes = require("./routes/conversationRoutes");
const messageRoutes = require("./routes/messageRoutes");

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "http://localhost:5174",
    methods: ["GET", "POST"],
  },
});

app.use(cors({ origin: "http://localhost:5174" }));
app.use(express.json());

app.get("/", (req, res) => {
  res.send("Chat App Backend is running! 🚀");
});

app.use("/api/auth", authRoutes);
app.use("/api/conversations", conversationRoutes);
app.use("/api/messages", messageRoutes);

// ---------- SOCKET.IO ----------

io.use((socket, next) => {
  const token = socket.handshake.auth.token;
  if (!token) {
    return next(new Error("Authentication error: No token"));
  }
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    socket.userId = decoded.userId;
    next();
  } catch (err) {
    next(new Error("Authentication error: Invalid token"));
  }
});

io.on("connection", async (socket) => {
  console.log(`User ${socket.userId} connected with socket ${socket.id}`);

  try {
    await pool.query("UPDATE users SET is_online = true WHERE id = $1", [socket.userId]);
    io.emit("userStatusChanged", { userId: socket.userId, isOnline: true });
  } catch (err) {
    console.error("Error setting online status:", err.message);
  }

  socket.on("joinConversation", (conversationId) => {
    socket.join(`conversation_${conversationId}`);
  });

  socket.on("sendMessage", async ({ conversationId, content }) => {
    try {
      const result = await pool.query(
        `INSERT INTO messages (conversation_id, sender_id, content, status)
         VALUES ($1, $2, $3, 'sent') RETURNING *`,
        [conversationId, socket.userId, content]
      );
      const savedMessage = result.rows[0];

      await pool.query(
        `UPDATE conversations SET updated_at = NOW() WHERE id = $1`,
        [conversationId]
      );

      io.to(`conversation_${conversationId}`).emit("receiveMessage", savedMessage);
    } catch (err) {
      console.error("SEND MESSAGE ERROR:", err.message);
      socket.emit("errorMessage", "Failed to send message");
    }
  });

  socket.on("typing", ({ conversationId }) => {
    socket.to(`conversation_${conversationId}`).emit("userTyping", { userId: socket.userId });
  });

  socket.on("stopTyping", ({ conversationId }) => {
    socket.to(`conversation_${conversationId}`).emit("userStoppedTyping", { userId: socket.userId });
  });

  socket.on("markAsRead", async ({ conversationId }) => {
    try {
      const result = await pool.query(
        `UPDATE messages 
         SET status = 'read' 
         WHERE conversation_id = $1 AND sender_id != $2 AND status != 'read'
         RETURNING id`,
        [conversationId, socket.userId]
      );

      if (result.rows.length > 0) {
        io.to(`conversation_${conversationId}`).emit("messagesRead", {
          conversationId,
          messageIds: result.rows.map((r) => r.id),
        });
      }
    } catch (err) {
      console.error("MARK AS READ ERROR:", err.message);
    }
  });

  socket.on("disconnect", async () => {
    console.log(`User ${socket.userId} disconnected`);
    try {
      await pool.query("UPDATE users SET is_online = false WHERE id = $1", [socket.userId]);
      io.emit("userStatusChanged", { userId: socket.userId, isOnline: false });
    } catch (err) {
      console.error("Error setting offline status:", err.message);
    }
  });
});

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});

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

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/conversations", conversationRoutes);
app.use("/api/messages", messageRoutes);

app.get("/", (req, res) => {
  res.send("Chat App Backend is running! 🚀");
});

// Create HTTP Server
const server = http.createServer(app);

// Attach Socket.IO
const io = new Server(server, {
  cors: {
    origin: "http://localhost:5173",
    methods: ["GET", "POST"],
  },
});

// ===============================
// Socket Authentication Middleware
// ===============================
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

// ===============================
// Socket Connection
// ===============================
io.on("connection", async (socket) => {
  console.log(`User ${socket.userId} connected`);

  try {
    // Mark user online
    await pool.query(
      "UPDATE users SET is_online = true WHERE id = $1",
      [socket.userId]
    );

    // Notify all clients
    io.emit("userStatusChanged", {
      userId: socket.userId,
      isOnline: true,
    });
  } catch (err) {
    console.error("Error updating online status:", err);
  }

  // Join conversation room
  socket.on("joinConversation", (conversationId) => {
    socket.join(`conversation_${conversationId}`);

    console.log(
      `User ${socket.userId} joined conversation_${conversationId}`
    );
  });

  socket.on("typing", ({ conversationId }) => {
  socket.to(`conversation_${conversationId}`).emit("userTyping", { userId: socket.userId });
});

socket.on("stopTyping", ({ conversationId }) => {
  socket.to(`conversation_${conversationId}`).emit("userStoppedTyping", { userId: socket.userId });
});

  // Send Message
  socket.on("sendMessage", async ({ conversationId, content }) => {
    try {
      const result = await pool.query(
        `INSERT INTO messages
        (conversation_id, sender_id, content, status)
        VALUES ($1, $2, $3, 'sent')
        RETURNING *`,
        [conversationId, socket.userId, content]
      );

      const savedMessage = result.rows[0];

      // Update conversation timestamp
      await pool.query(
        `UPDATE conversations
         SET updated_at = NOW()
         WHERE id = $1`,
        [conversationId]
      );

      // Broadcast message
      io.to(`conversation_${conversationId}`).emit(
        "receiveMessage",
        savedMessage
      );
    } catch (err) {
      console.error(err);

      socket.emit(
        "errorMessage",
        "Failed to send message"
      );
    }
  });

  // NEW: Mark messages as read
socket.on("markAsRead", async ({ conversationId }) => {
  try {
    // Update all unread messages in this conversation NOT sent by this user
    const result = await pool.query(
      `UPDATE messages 
       SET status = 'read' 
       WHERE conversation_id = $1 AND sender_id != $2 AND status != 'read'
       RETURNING id`,
      [conversationId, socket.userId]
    );

    if (result.rows.length > 0) {
      // Notify the sender their messages were read
      io.to(`conversation_${conversationId}`).emit("messagesRead", {
        conversationId,
        messageIds: result.rows.map((r) => r.id),
      });
    }
  } catch (err) {
    console.error(err);
  }
});


  // Disconnect
  socket.on("disconnect", async () => {
    console.log(`User ${socket.userId} disconnected`);

    try {
      await pool.query(
        "UPDATE users SET is_online = false WHERE id = $1",
        [socket.userId]
      );

      io.emit("userStatusChanged", {
        userId: socket.userId,
        isOnline: false,
      });
    } catch (err) {
      console.error(
        "Error updating offline status:",
        err
      );
    }
  });
});

// Start Server
const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(
    `Server is running on http://localhost:${PORT}`
  );
});

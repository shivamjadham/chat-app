const express = require("express");
const router = express.Router();
const protect = require("../middleware/authMiddleware");
const {
  getConversations,
  getAllUsers,
  createConversation,
} = require("../controllers/conversationController");

router.get("/", protect, getConversations);
router.get("/users", protect, getAllUsers);
router.post("/", protect, createConversation);

module.exports = router;
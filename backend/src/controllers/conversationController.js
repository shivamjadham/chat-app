const pool = require("../db/db");

const getConversations = async (req, res) => {
  try {
    const userId = req.userId;

    const result = await pool.query(
      `SELECT 
          c.id,
          c.updated_at,
          CASE WHEN c.user_one_id = $1 THEN c.user_two_id ELSE c.user_one_id END AS other_user_id,
          u.username AS other_username,
          u.is_online,
          lm.content AS last_message,
          lm.sender_id AS last_message_sender_id,
          lm.created_at AS last_message_time
       FROM conversations c
       JOIN users u ON u.id = CASE WHEN c.user_one_id = $1 THEN c.user_two_id ELSE c.user_one_id END
       LEFT JOIN LATERAL (
          SELECT content, sender_id, created_at 
          FROM messages 
          WHERE conversation_id = c.id 
          ORDER BY created_at DESC 
          LIMIT 1
       ) lm ON true
       WHERE c.user_one_id = $1 OR c.user_two_id = $1
       ORDER BY c.updated_at DESC`,
      [userId]
    );

    res.json({ conversations: result.rows });
  } catch (err) {
    console.error("GET CONVERSATIONS ERROR:", err.message);
    res.status(500).json({ message: "Server error", error: err.message });
  }
};

const getAllUsers = async (req, res) => {
  try {
    const userId = req.userId;

    const result = await pool.query(
      "SELECT id, username, email FROM users WHERE id != $1",
      [userId]
    );

    res.json({ users: result.rows });
  } catch (err) {
    console.error("GET ALL USERS ERROR:", err.message);
    res.status(500).json({ message: "Server error", error: err.message });
  }
};

const createConversation = async (req, res) => {
  try {
    const userId = req.userId;
    const { otherUserId } = req.body;

    if (!otherUserId) {
      return res.status(400).json({ message: "otherUserId is required" });
    }

    const existing = await pool.query(
      `SELECT * FROM conversations 
       WHERE (user_one_id = $1 AND user_two_id = $2) 
          OR (user_one_id = $2 AND user_two_id = $1)`,
      [userId, otherUserId]
    );

    if (existing.rows.length > 0) {
      return res.json({ conversation: existing.rows[0] });
    }

    const newConv = await pool.query(
      `INSERT INTO conversations (user_one_id, user_two_id) 
       VALUES ($1, $2) RETURNING *`,
      [userId, otherUserId]
    );

    res.status(201).json({ conversation: newConv.rows[0] });
  } catch (err) {
    console.error("CREATE CONVERSATION ERROR:", err.message);
    res.status(500).json({ message: "Server error", error: err.message });
  }
};

module.exports = { getConversations, getAllUsers, createConversation };
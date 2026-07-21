const pool = require("../db/db");

const getMessages = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const { before } = req.query;
    const limit = 20;

    let query;
    let params;

    if (before) {
      query = `
        SELECT * FROM messages 
        WHERE conversation_id = $1 AND created_at < $2
        ORDER BY created_at DESC
        LIMIT $3
      `;
      params = [conversationId, before, limit];
    } else {
      query = `
        SELECT * FROM messages 
        WHERE conversation_id = $1
        ORDER BY created_at DESC
        LIMIT $2
      `;
      params = [conversationId, limit];
    }

    const result = await pool.query(query, params);
    const messages = result.rows.reverse();

    res.json({
      messages,
      hasMore: result.rows.length === limit,
    });
  } catch (err) {
    console.error("GET MESSAGES ERROR:", err.message);
    res.status(500).json({ message: "Server error", error: err.message });
  }
};

module.exports = { getMessages };
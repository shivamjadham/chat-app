import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import toast from "react-hot-toast";
import api from "../api/axios";
import { useSocket } from "../context/SocketContext";
import { formatChatTime } from "../utils/formatTime";

function Chat() {
  const [conversations, setConversations] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const socket = useSocket();
  const navigate = useNavigate();
  const location = useLocation();
  const currentUser = JSON.parse(localStorage.getItem("user") || "{}");

  const fetchConversations = async () => {
    try {
      const res = await api.get("/conversations");
      setConversations(res.data.conversations);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchConversations();
  }, []);

  // Live update: new message anywhere -> update preview + re-sort + toast
  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = (message) => {
      setConversations((prev) => {
        const updated = prev.map((conv) =>
          conv.id === message.conversation_id
            ? {
                ...conv,
                last_message: message.content,
                last_message_sender_id: message.sender_id,
                last_message_time: message.created_at,
                updated_at: message.created_at,
              }
            : conv
        );
        return updated.sort(
          (a, b) => new Date(b.updated_at) - new Date(a.updated_at)
        );
      });

      const currentConversationId = location.pathname.split("/chat/")[1];
      const isCurrentlyViewing =
        currentConversationId === String(message.conversation_id);
      const isOwnMessage = message.sender_id === currentUser.id;

      if (!isCurrentlyViewing && !isOwnMessage) {
        const conv = conversations.find((c) => c.id === message.conversation_id);
        toast(
          (t) => (
            <div
              onClick={() => {
                navigate(`/chat/${message.conversation_id}`);
                toast.dismiss(t.id);
              }}
              className="cursor-pointer"
            >
              <strong>{conv?.other_username || "New message"}</strong>:{" "}
              {message.content}
            </div>
          ),
          { icon: "💬", duration: 4000 }
        );
      }
    };

    socket.on("receiveMessage", handleNewMessage);
    return () => socket.off("receiveMessage", handleNewMessage);
  }, [socket, location, conversations, currentUser.id, navigate]);

  // Live online/offline status
  useEffect(() => {
    if (!socket) return;

    const handleStatusChange = ({ userId, isOnline }) => {
      setConversations((prev) =>
        prev.map((conv) =>
          conv.other_user_id === userId ? { ...conv, is_online: isOnline } : conv
        )
      );
    };

    socket.on("userStatusChanged", handleStatusChange);
    return () => socket.off("userStatusChanged", handleStatusChange);
  }, [socket]);

  const openNewChatModal = async () => {
    try {
      const res = await api.get("/conversations/users");
      setAllUsers(res.data.users);
      setShowModal(true);
    } catch (err) {
      toast.error("Failed to load users");
    }
  };

  const startConversation = async (otherUserId) => {
    try {
      const res = await api.post("/conversations", { otherUserId });
      setShowModal(false);
      await fetchConversations();
      navigate(`/chat/${res.data.conversation.id}`);
    } catch (err) {
      toast.error("Failed to start conversation");
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/login");
  };

  return (
    <div className="flex h-screen">
      <div className="w-full md:w-80 border-r bg-white flex flex-col">
        <div className="flex justify-between items-center p-4 border-b">
          <h2 className="text-xl font-bold">Chats</h2>
          <div className="flex gap-2">
            <button
              onClick={openNewChatModal}
              className="bg-blue-600 text-white px-3 py-1 rounded text-sm"
            >
              + New
            </button>
            <button
              onClick={handleLogout}
              className="bg-gray-200 px-3 py-1 rounded text-sm"
            >
              Logout
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {conversations.length === 0 && (
            <p className="text-center text-gray-400 mt-6 text-sm">
              No conversations yet. Click "+ New" to start one.
            </p>
          )}
          {conversations.map((conv) => (
            <div
              key={conv.id}
              onClick={() => navigate(`/chat/${conv.id}`)}
              className="p-4 border-b hover:bg-gray-100 cursor-pointer"
            >
              <div className="flex justify-between items-start">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      conv.is_online ? "bg-green-500" : "bg-gray-400"
                    }`}
                  ></span>
                  <p className="font-semibold">{conv.other_username}</p>
                </div>
                <span className="text-xs text-gray-400">
                  {formatChatTime(conv.last_message_time)}
                </span>
              </div>
              <p className="text-sm text-gray-500 truncate mt-1">
                {conv.last_message_sender_id === currentUser.id ? "You: " : ""}
                {conv.last_message || "No messages yet"}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="hidden md:flex flex-1 items-center justify-center text-gray-400">
        Select a chat to start messaging
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white p-4 rounded w-80 max-h-96 overflow-y-auto">
            <h3 className="font-bold mb-2">Start a chat</h3>
            {allUsers.length === 0 && (
              <p className="text-sm text-gray-400">No other users found.</p>
            )}
            {allUsers.map((u) => (
              <div
                key={u.id}
                onClick={() => startConversation(u.id)}
                className="p-2 hover:bg-gray-100 cursor-pointer rounded"
              >
                {u.username}
              </div>
            ))}
            <button
              onClick={() => setShowModal(false)}
              className="mt-2 text-sm text-red-500"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default Chat;
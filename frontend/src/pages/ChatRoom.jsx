import { useEffect, useState, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useSocket } from "../context/SocketContext";
import api from "../api/axios";

function ChatRoom() {
  const { conversationId } = useParams();
  const socket = useSocket();
  const navigate = useNavigate();

  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [otherUserTyping, setOtherUserTyping] = useState(false);

  const currentUser = JSON.parse(localStorage.getItem("user") || "{}");

  const messagesContainerRef = useRef(null);
  const messagesEndRef = useRef(null);
  const prevScrollHeightRef = useRef(0);
  const isInitialLoad = useRef(true);
  const typingTimeoutRef = useRef(null);

  const loadMessages = async (cursor = null) => {
    const url = cursor
      ? `/messages/${conversationId}?before=${cursor}`
      : `/messages/${conversationId}`;

    const res = await api.get(url);

    if (cursor) {
      setMessages((prev) => [...res.data.messages, ...prev]);
    } else {
      setMessages(res.data.messages);
    }
    setHasMore(res.data.hasMore);
  };

  // Initial load + join room + mark as read
  useEffect(() => {
    if (!socket) return;

    isInitialLoad.current = true;
    loadMessages();

    socket.emit("joinConversation", conversationId);
    socket.emit("markAsRead", { conversationId });
  }, [socket, conversationId]);

  // Listen for incoming messages
  useEffect(() => {
    if (!socket) return;

    const handleReceive = (message) => {
      if (message.conversation_id === Number(conversationId)) {
        setMessages((prev) => [...prev, message]);
        if (message.sender_id !== currentUser.id) {
          socket.emit("markAsRead", { conversationId });
        }
      }
    };

    socket.on("receiveMessage", handleReceive);
    return () => socket.off("receiveMessage", handleReceive);
  }, [socket, conversationId, currentUser.id]);

  // Listen for read receipts
  useEffect(() => {
    if (!socket) return;

    const handleMessagesRead = ({ messageIds }) => {
      setMessages((prev) =>
        prev.map((msg) =>
          messageIds.includes(msg.id) ? { ...msg, status: "read" } : msg
        )
      );
    };

    socket.on("messagesRead", handleMessagesRead);
    return () => socket.off("messagesRead", handleMessagesRead);
  }, [socket]);

  // Typing indicator listeners
  useEffect(() => {
    if (!socket) return;

    const handleUserTyping = () => setOtherUserTyping(true);
    const handleUserStoppedTyping = () => setOtherUserTyping(false);

    socket.on("userTyping", handleUserTyping);
    socket.on("userStoppedTyping", handleUserStoppedTyping);

    return () => {
      socket.off("userTyping", handleUserTyping);
      socket.off("userStoppedTyping", handleUserStoppedTyping);
    };
  }, [socket]);

  // Infinite scroll (load older on scroll to top)
  const handleScroll = () => {
    const container = messagesContainerRef.current;
    if (!container) return;

    if (container.scrollTop < 100 && hasMore && !loadingMore) {
      prevScrollHeightRef.current = container.scrollHeight;
      loadOlderMessages();
    }
  };

  const loadOlderMessages = async () => {
    if (!hasMore || loadingMore || messages.length === 0) return;
    setLoadingMore(true);
    const oldestMessage = messages[0];
    await loadMessages(oldestMessage.created_at);
    setLoadingMore(false);
  };

  // Restore scroll position after older messages load
  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container || prevScrollHeightRef.current === 0) return;

    const newScrollHeight = container.scrollHeight;
    const scrollDiff = newScrollHeight - prevScrollHeightRef.current;
    container.scrollTop = scrollDiff;
    prevScrollHeightRef.current = 0;
  }, [messages]);

  // Auto-scroll to bottom (initial load + smart scroll on new messages)
  const scrollToBottom = (behavior = "smooth") => {
    messagesEndRef.current?.scrollIntoView({ behavior });
  };

  useEffect(() => {
    if (isInitialLoad.current && messages.length > 0) {
      scrollToBottom("auto");
      isInitialLoad.current = false;
      return;
    }

    const container = messagesContainerRef.current;
    if (!container || prevScrollHeightRef.current !== 0) return;

    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;

    if (distanceFromBottom < 150) {
      scrollToBottom("smooth");
    }
  }, [messages]);

const handleTyping = (e) => {
  setText(e.target.value);

  if (!socket) return; // NEW — guard against socket not being ready yet

  socket.emit("typing", { conversationId });

  if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);

  typingTimeoutRef.current = setTimeout(() => {
    socket.emit("stopTyping", { conversationId });
  }, 2000);
};

const sendMessage = () => {
  if (!text.trim() || !socket) return; // already has !socket check — keep as is
  socket.emit("sendMessage", { conversationId, content: text });
  setText("");
  socket.emit("stopTyping", { conversationId });
  if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
};

  return (
    <div className="flex flex-col h-screen w-full">
      <div className="flex items-center gap-3 p-4 border-b bg-white">
        <button onClick={() => navigate("/chat")} className="md:hidden text-xl">
          ←
        </button>
        <p className="font-semibold">Conversation</p>
      </div>

      <div
        ref={messagesContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto p-4 space-y-2 bg-gray-50"
      >
        {loadingMore && (
          <p className="text-center text-sm text-gray-400">
            Loading older messages...
          </p>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${
              msg.sender_id === currentUser.id ? "justify-end" : "justify-start"
            }`}
          >
            <div
              className={`max-w-[75%] md:max-w-xs p-2 rounded-lg ${
                msg.sender_id === currentUser.id
                  ? "bg-blue-600 text-white"
                  : "bg-gray-200"
              }`}
            >
              <p className="break-words">{msg.content}</p>
              {msg.sender_id === currentUser.id && (
                <span className="text-xs ml-1 opacity-75">
                  {msg.status === "sent" && "✓"}
                  {msg.status === "delivered" && "✓✓"}
                  {msg.status === "read" && (
                    <span className="text-blue-200">✓✓</span>
                  )}
                </span>
              )}
            </div>
          </div>
        ))}

        {otherUserTyping && (
          <p className="text-sm text-gray-500">Typing...</p>
        )}

        <div ref={messagesEndRef} />
      </div>

      <div className="p-3 md:p-4 border-t flex gap-2 bg-white">
        <input
          value={text}
          onChange={handleTyping}
          onKeyDown={(e) => e.key === "Enter" && sendMessage()}
          className="flex-1 min-w-0 border rounded p-2 text-sm md:text-base"
          placeholder="Type a message..."
        />
        <button
          onClick={sendMessage}
          className="bg-blue-600 text-white px-3 md:px-4 rounded shrink-0"
        >
          Send
        </button>
      </div>
    </div>
  );
}

export default ChatRoom;
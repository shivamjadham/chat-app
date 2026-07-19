import { useEffect, useState, useRef } from "react";
import { useParams } from "react-router-dom";
import { useSocket } from "../context/SocketContext";
import { useNavigate } from "react-router-dom";
import api from "../api/axios";

function ChatRoom() {
  const { conversationId } = useParams(); // grabs :conversationId from the URL
  const socket = useSocket();
  const navigate = useNavigate();
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
const [hasMore, setHasMore] = useState(true);
const [loadingMore, setLoadingMore] = useState(false);

 // ...existing state from previous phases
 
  
  const currentUser = JSON.parse(localStorage.getItem("user"));
  
  const typingTimeoutRef = useRef(null);
   const messagesContainerRef = useRef(null);
  const prevScrollHeightRef = useRef(0);
const [otherUserTyping, setOtherUserTyping] = useState(false);
 const messagesEndRef = useRef(null); 
const isInitialLoad = useRef(true);


// 1. Load message history + join the room

   const loadMessages = async (cursor = null) => {
  const url = cursor
    ? `/messages/${conversationId}?before=${cursor}`
    : `/messages/${conversationId}`;

  const res = await api.get(url);

  if (cursor) {
    // prepend older messages
    setMessages((prev) => [...res.data.messages, ...prev]);
  } else {
    // first load
    setMessages(res.data.messages);
  }

  setHasMore(res.data.hasMore);
};

const scrollToBottom = (behavior = "smooth") => {
  messagesEndRef.current?.scrollIntoView({
    behavior,
  });
};

  useEffect(() => {
    if (!socket) return;

loadMessages();

    socket.emit("joinConversation", conversationId);

      socket.emit("markAsRead", { conversationId });
  return () => {
    socket.emit("stopTyping", { conversationId });
  };

  }, [socket, conversationId]);

  // 2. Listen for incoming messages
  useEffect(() => {
    if (!socket) return;

    const handleReceive = (message) => {
      // Only add if it belongs to this open conversation
      if (message.conversation_id === Number(conversationId)) {
        setMessages((prev) => [...prev, message]);
      }
    };

    socket.on("receiveMessage", handleReceive);

    // Cleanup: remove listener when component unmounts or socket changes
    return () => socket.off("receiveMessage", handleReceive);
  }, [socket, conversationId]);



// Listen for the other user's typing status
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



useEffect(() => {
  if (!socket) return;

  const handleMessagesRead = ({ messageIds }) => {
    setMessages((prev) =>
      prev.map((msg) =>
        messageIds.includes(msg.id)
          ? { ...msg, status: "read" }
          : msg
      )
    );
  };

  socket.on("messagesRead", handleMessagesRead);

  return () => {
    socket.off("messagesRead", handleMessagesRead);
  };
}, [socket]);

useEffect(() => {
  if (isInitialLoad.current && messages.length > 0) {
    scrollToBottom("auto");
    isInitialLoad.current = false;
    return;
  }

  const container = messagesContainerRef.current;
  if (!container) return;

  const distanceFromBottom =
    container.scrollHeight -
    container.scrollTop -
    container.clientHeight;

  if (distanceFromBottom < 150) {
    scrollToBottom("smooth");
  }
}, [messages]);

useEffect(() => {
  const container = messagesContainerRef.current;

  if (!container || prevScrollHeightRef.current === 0) return;

  const newScrollHeight = container.scrollHeight;

  const scrollDiff =
    newScrollHeight - prevScrollHeightRef.current;

  container.scrollTop = scrollDiff;

  prevScrollHeightRef.current = 0;
}, [messages]);



  // 3. Send a message
const sendMessage = () => {
  if (!text.trim()) return;

  socket.emit("sendMessage", {
    conversationId,
    content: text,
  });

  socket.emit("stopTyping", { conversationId });

  if (typingTimeoutRef.current) {
    clearTimeout(typingTimeoutRef.current);
  }

  setText("");
};

  const handleTyping = (e) => {
  setText(e.target.value);

  socket.emit("typing", { conversationId });

  // Clear previous timer
  if (typingTimeoutRef.current) {
    clearTimeout(typingTimeoutRef.current);
  }

  // Emit stopTyping after 2 seconds of inactivity
  typingTimeoutRef.current = setTimeout(() => {
    socket.emit("stopTyping", { conversationId });
  }, 2000);
};


const handleScroll = () => {
  const container = messagesContainerRef.current;

  if (!container) return;

  if (
    container.scrollTop < 100 &&
    hasMore &&
    !loadingMore
  ) {
    prevScrollHeightRef.current =
      container.scrollHeight;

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
useEffect(() => {
  const container = messagesContainerRef.current;

  if (!container) return;

  if (prevScrollHeightRef.current === 0) return;

  const newScrollHeight = container.scrollHeight;

  const scrollDiff =
    newScrollHeight -
    prevScrollHeightRef.current;

  container.scrollTop = scrollDiff;

  prevScrollHeightRef.current = 0;
}, [messages]);

  return (
   <div className="flex flex-col h-screen w-full">

  <div className="flex items-center gap-3 p-4 border-b bg-white">
    <button
      onClick={() => navigate("/chat")}
      className="md:hidden text-xl"
    >
      ←
    </button>

    <h2 className="font-semibold">
      Chat
    </h2>
  </div>
    <div
  ref={messagesContainerRef}
  onScroll={handleScroll}
  className="flex-1 overflow-y-auto p-4 space-y-2"
>
        {loadingMore && (
  <p className="text-center text-sm text-gray-400">
    Loading older messages...
  </p>
)}
        {messages.map((msg) => (
        <div
  key={msg.id}
className={`max-w-[75%] md:max-w-xs p-2 rounded-lg ${
    msg.sender_id === currentUser.id
      ? "bg-blue-600 text-white ml-auto"
      : "bg-gray-200"
  }`}
>
  <p>{msg.content}</p>

  {msg.sender_id === currentUser.id && (
    <div className="text-xs mt-1 opacity-75 text-right">
      {msg.status === "sent" && "✓"}

      {msg.status === "delivered" && "✓✓"}

      {msg.status === "read" && (
        <span className="text-blue-300">✓✓</span>
      )}
    </div>
  )}
</div>
        ))}

        <div ref={messagesEndRef}></div>
      </div>

  <div className="p-3 md:p-4 border-t bg-white">

  {otherUserTyping && (
    <p className="text-sm text-gray-500 mb-2">
      Typing...
    </p>
  )}

  <div className="flex gap-2">
    <input
  className="flex-1 min-w-0 border rounded p-2 text-sm md:text-base"
      value={text}
      onChange={handleTyping}
      onKeyDown={(e) => e.key === "Enter" && sendMessage()}
      className="flex-1 border rounded p-2"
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
    </div>
  );
}
export default ChatRoom;
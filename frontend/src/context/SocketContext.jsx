import { createContext, useContext, useEffect, useState } from "react";
import { io } from "socket.io-client";

// 1. Create the context
const SocketContext = createContext();

// 2. Custom hook so components can easily access it
export const useSocket = () => useContext(SocketContext);

// 3. The Provider component — wraps the whole app
export const SocketProvider = ({ children }) => {
  const [socket, setSocket] = useState(null);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) return; // Don't connect if not logged in

    // Create the socket connection
const newSocket = io(import.meta.env.VITE_SOCKET_URL || "http://localhost:5000", {
  auth: { token },
});

    setSocket(newSocket);

    // Cleanup: disconnect when component unmounts (e.g., logout)
    return () => newSocket.disconnect();
  }, []);

  return (
    <SocketContext.Provider value={socket}>
      {children}
    </SocketContext.Provider>
  );
};
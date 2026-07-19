import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import "./index.css";
import { createRoot } from "react-dom/client";
import { SocketProvider } from "./context/SocketContext";

createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <SocketProvider>
      <App />
    </SocketProvider>
  </BrowserRouter>
);
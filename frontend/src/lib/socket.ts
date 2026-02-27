import { io, Socket } from "socket.io-client";
import type { RoomState } from "./types";

let socket: Socket | null = null;

export function getSocket() {
  if (!socket) {
    socket = io(import.meta.env.VITE_BACKEND_URL || "http://localhost:3001", {
      transports: ["websocket"]
    });
  }
  return socket;
}

export type RoomEventHandlers = {
  onRoomCreated?: (room: RoomState) => void;
  onRoomJoined?: (room: RoomState) => void;
  onStateUpdate?: (room: RoomState) => void;
  onError?: (message: string) => void;
};

export function bindRoomEvents(socketInstance: Socket, handlers: RoomEventHandlers) {
  socketInstance.on("room:created", handlers.onRoomCreated || (() => {}));
  socketInstance.on("room:joined", handlers.onRoomJoined || (() => {}));
  socketInstance.on("state:update", handlers.onStateUpdate || (() => {}));
  socketInstance.on("room:error", (payload: { message: string }) => {
    handlers.onError?.(payload.message);
  });
}

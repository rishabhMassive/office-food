import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { bindRoomEvents, getSocket } from "../lib/socket";
import type { RoomState } from "../lib/types";

type StoredHost = {
  code: string;
  hostKey: string;
  hostName: string;
  updatedAt: number;
};

function loadHosts(): StoredHost[] {
  try {
    const raw = localStorage.getItem("office-feud-hosts");
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

export default function HostLoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const socket = useMemo(() => getSocket(), []);
  const [hosts, setHosts] = useState<StoredHost[]>(loadHosts());
  const [roomCode, setRoomCode] = useState<string>(((location.state as { roomCode?: string })?.roomCode || "").toUpperCase());
  const [hostKey, setHostKey] = useState("");
  const [hostName, setHostName] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    bindRoomEvents(socket, {
      onError: (message) => setError(message)
    });
    socket.on("room:reconnected", (room: RoomState & { hostKey?: string }) => {
      setError(null);
      if (room.hostKey) {
        const payload = {
          code: room.code,
          hostKey: room.hostKey,
          hostName: room.hostName || hostName || "Host",
          updatedAt: Date.now()
        };
        const filtered = hosts.filter((entry) => entry.code !== room.code);
        localStorage.setItem("office-feud-hosts", JSON.stringify([...filtered, payload]));
        localStorage.setItem(`office-feud-host-${room.code}`, room.hostKey);
      }
      navigate(`/room/${room.code}/host`, { state: { room } });
    });
  }, [navigate, socket, hosts, hostName]);

  const selectHost = (entry: StoredHost) => {
    setRoomCode(entry.code);
    setHostKey(entry.hostKey);
    setHostName(entry.hostName);
  };

  const reconnect = () => {
    setError(null);
    socket.emit("host:reconnect", {
      roomCode: roomCode.trim().toUpperCase(),
      hostKey: hostKey.trim(),
      hostName: hostName.trim() || "Host"
    });
  };

  return (
    <div className="page">
      <div className="hero">
        <div className="brand-chip">Office Feud</div>
        <h1>Host login</h1>
        <p>Reconnect to your game room and reclaim the controls.</p>
      </div>

      <div className="panel-grid">
        <section className="panel">
          <h2>Saved host rooms</h2>
          {hosts.length === 0 && <div className="muted">No saved rooms yet.</div>}
          <div className="stack">
            {hosts
              .sort((a, b) => b.updatedAt - a.updatedAt)
              .map((entry) => (
                <button key={entry.code} className="ghost" onClick={() => selectHost(entry)}>
                  {entry.code} · {entry.hostName}
                </button>
              ))}
          </div>
        </section>

        <section className="panel">
          <h2>Reconnect</h2>
          <label>
            Room code
            <input value={roomCode} onChange={(event) => setRoomCode(event.target.value)} placeholder="ABCDE" />
          </label>
          <label>
            Host key
            <input value={hostKey} onChange={(event) => setHostKey(event.target.value)} placeholder="Saved host key" />
          </label>
          <label>
            Host name
            <input value={hostName} onChange={(event) => setHostName(event.target.value)} placeholder="Captain Chaos" />
          </label>
          <button className="cta" onClick={reconnect}>
            Reconnect as host
          </button>
        </section>
      </div>

      {error && <div className="toast">{error}</div>}
    </div>
  );
}

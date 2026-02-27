import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { bindRoomEvents, getSocket } from "../lib/socket";
import type { RoomState } from "../lib/types";

export default function LandingPage() {
  const navigate = useNavigate();
  const socket = useMemo(() => getSocket(), []);
  const [hostName, setHostName] = useState("");
  const [playerName, setPlayerName] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    bindRoomEvents(socket, {
      onRoomCreated: (room: RoomState) => {
        navigate(`/room/${room.code}/host`, { state: { room } });
      },
      onRoomJoined: (room: RoomState) => {
        navigate(`/room/${room.code}/player`, { state: { room, name: playerName.trim() } });
      },
      onError: (message) => setError(message)
    });
  }, [navigate, socket]);

  const createRoom = () => {
    setError(null);
    socket.emit("host:create_room", { hostName: hostName.trim() || "Host" });
  };

  const joinRoom = () => {
    setError(null);
    socket.emit("player:join", {
      roomCode: roomCode.trim().toUpperCase(),
      name: playerName.trim() || "Player"
    });
  };

  return (
    <div className="page">
      <div className="hero">
        <div className="brand-chip">Office Feud</div>
        <h1>Bring the office chaos. Reveal the answers. Bask in glory.</h1>
        <p>
          Play a bright, hilarious, fast-paced team game inspired by Family Feud. The host runs the show, the
          teams battle for points, and the confetti never sleeps.
        </p>
        <div className="row">
          <button className="ghost" onClick={() => navigate("/how-to-play")}>
            How to play
          </button>
        </div>
      </div>

      <div className="panel-grid">
        <section className="panel">
          <h2>Host a game</h2>
          <label>
            Host name
            <input
              value={hostName}
              onChange={(event) => setHostName(event.target.value)}
              placeholder="Captain Chaos"
            />
          </label>
          <button className="cta" onClick={createRoom}>
            Create room
          </button>
          <button className="ghost" onClick={() => navigate("/host-login")}>
            Reconnect as host
          </button>
        </section>

        <section className="panel">
          <h2>Join a game</h2>
          <label>
            Room code
            <input
              value={roomCode}
              onChange={(event) => setRoomCode(event.target.value)}
              placeholder="ABCDE"
            />
          </label>
          <label>
            Your nickname
            <input
              value={playerName}
              onChange={(event) => setPlayerName(event.target.value)}
              placeholder="Snack Ninja"
            />
          </label>
          <button className="cta" onClick={joinRoom}>
            Join room
          </button>
        </section>
      </div>

      {error && <div className="toast">{error}</div>}
    </div>
  );
}

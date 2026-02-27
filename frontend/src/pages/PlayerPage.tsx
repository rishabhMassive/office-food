import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import confetti from "canvas-confetti";
import OptionGrid from "../components/OptionGrid";
import Scoreboard from "../components/Scoreboard";
import Timer from "../components/Timer";
import { bindRoomEvents, getSocket } from "../lib/socket";
import { isSoundEnabled, playAccept, playBuzz, playStrike, setSoundEnabled } from "../lib/sound";
import type { RoomState, Team } from "../lib/types";

export default function PlayerPage() {
  const { code } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const socket = useMemo(() => getSocket(), []);
  const [room, setRoom] = useState<RoomState | null>((location.state as { room?: RoomState })?.room ?? null);
  const [name, setName] = useState<string>(((location.state as { name?: string })?.name || "").trim());
  const [pendingName, setPendingName] = useState("");
  const [myId, setMyId] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(isSoundEnabled());
  const [answerText, setAnswerText] = useState("");
  const [answerStatus, setAnswerStatus] = useState<string | null>(null);
  const lastScores = useRef<Record<string, number>>({});
  const lastAnswering = useRef<string | null>(null);

  useEffect(() => {
    bindRoomEvents(socket, {
      onStateUpdate: (updated) => setRoom(updated),
      onRoomJoined: (updated) => setRoom(updated)
    });
  }, [socket]);

  useEffect(() => {
    socket.on("answer:result", (payload: { status: string; playerId: string }) => {
      if (payload.playerId === myId) {
        setAnswerStatus(payload.status);
        if (payload.status === "wrong") playStrike();
        if (payload.status === "correct") playAccept();
      }
    });
  }, [socket, myId]);

  useEffect(() => {
    if (socket.id) setMyId(socket.id);
    socket.on("connect", () => setMyId(socket.id || null));
  }, [socket]);

  useEffect(() => {
    if (!name) {
      const stored = localStorage.getItem("office-feud-name");
      if (stored) setName(stored);
    }
  }, [name]);

  useEffect(() => {
    if (name) localStorage.setItem("office-feud-name", name);
  }, [name]);

  useEffect(() => {
    if (!room && code && name) {
      socket.emit("player:join", { roomCode: code, name });
    }
  }, [code, name, room, socket]);

  useEffect(() => {
    if (!room) return;
    room.teams.forEach((team) => {
      const previous = lastScores.current[team.id] ?? team.score;
      if (team.score > previous) {
        confetti({ particleCount: 70, spread: 70, origin: { y: 0.55 } });
      }
      lastScores.current[team.id] = team.score;
    });
  }, [room]);

  useEffect(() => {
    if (!room || !myId) return;
    if (room.game.currentPlayerId && room.game.currentPlayerId === myId && lastAnswering.current !== myId) {
      playAccept();
    }
    lastAnswering.current = room.game.currentPlayerId || null;
  }, [room, myId]);

  if (!name) {
    return (
      <div className="page">
        <div className="panel">Enter a nickname to join room {code}.</div>
        <div className="modal">
          <div className="modal-card">
            <h2>Pick a nickname</h2>
            <p>Jump into the game with a fun name.</p>
            <input
              value={pendingName}
              onChange={(event) => setPendingName(event.target.value)}
              placeholder="Snack Ninja"
            />
            <button
              className="cta"
              onClick={() => {
                const value = pendingName.trim();
                if (!value) return;
                setName(value);
                setPendingName("");
              }}
            >
              Join now
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="page">
        <div className="panel">Joining the party...</div>
      </div>
    );
  }

  const me = myId ? room.players.find((p) => p.id === myId) || null : room.players.find((p) => p.name === name) || null;
  const myTeam = room.teams.find((team) => team.id === me?.teamId) || null;
  const currentTeam = room.teams.find((t) => t.id === room.game.currentTeamId) || null;
  const currentPlayer = room.players.find((p) => p.id === room.game.currentPlayerId) || null;
  const queueIndex = myId ? room.game.buzzQueue.indexOf(myId) : -1;
  const canBuzz = room.game.phase === "playing" && room.game.question;
  const isMyTurn = myId && room.game.currentPlayerId === myId;

  const buzzIn = () => {
    playBuzz();
    socket.emit("player:buzz", { roomCode: room.code });
  };

  const submitAnswer = () => {
    const value = answerText.trim();
    if (!value) return;
    socket.emit("player:submit_answer", { roomCode: room.code, answer: value });
    setAnswerText("");
  };

  return (
    <div className="page player">
      <header className="top-bar">
        <div>
          <div className="room-code">Room {room.code}</div>
          <div className="subtitle">Welcome, {name}</div>
        </div>
        <div className="top-actions">
          <button
            className="ghost"
            onClick={() => {
              const next = !soundOn;
              setSoundOn(next);
              setSoundEnabled(next);
              if (next) playBuzz();
            }}
          >
            Sound: {soundOn ? "On" : "Off"}
          </button>
          <button className="ghost" onClick={() => navigate("/")}>Leave</button>
        </div>
      </header>

      <Scoreboard teams={room.teams} />

      <div className="layout-grid">
        <section className="panel">
          <h2>Your team</h2>
          <div className="tip">Tip: If you’re not assigned, wait for the host to drag you in.</div>
          {!myTeam ? (
            <div className="muted">Waiting for the host to assign you to a team.</div>
          ) : (
            <div>
              <div className="team-banner">{myTeam.name}</div>
              <div className="team-members">
                {myTeam.memberIds.map((id) => (
                  <span key={id} className="tag">
                    {room.players.find((p) => p.id === id)?.name || "Teammate"}
                  </span>
                ))}
              </div>
            </div>
          )}
          <div className="divider" />
          <h3>Now answering</h3>
          <div className="now-answering">
            <div className="answering-team">{currentTeam?.name || "TBD"}</div>
            <div className="answering-player">{currentPlayer?.name || ""}</div>
          </div>
          <div className="timer-stack">
            <div>
              <div className="muted">Round timer</div>
              <Timer remaining={room.game.timer.remaining} total={room.game.timer.total} />
            </div>
            <div>
              <div className="muted">Turn timer</div>
              <Timer remaining={room.game.turnTimer.remaining} total={room.game.turnTimer.total} />
            </div>
          </div>
          <div className="divider" />
          <div className="stack">
            <button className="cta" onClick={buzzIn} disabled={!canBuzz || queueIndex >= 0}>
              {queueIndex >= 0 ? `Buzzed! (#${queueIndex + 1})` : "Buzz in"}
            </button>
            {queueIndex >= 0 && <span className="muted">You're in the queue. Stay ready!</span>}
            {!room.game.question && <span className="muted">Tip: Use this time to hype your team.</span>}
            {isMyTurn && (
              <div className="answer-box">
                <input
                  value={answerText}
                  onChange={(event) => setAnswerText(event.target.value)}
                  placeholder="Type your answer..."
                  onKeyDown={(event) => {
                    if (event.key === "Enter") submitAnswer();
                  }}
                />
                <button className="cta" onClick={submitAnswer}>
                  Submit answer
                </button>
                <div className="muted">Auto-scoring is on. One answer per turn.</div>
              </div>
            )}
            {answerStatus === "correct" && <div className="toast">Correct! Points added.</div>}
            {answerStatus === "wrong" && <div className="toast">Wrong answer. Strike added.</div>}
          </div>
        </section>

        <section className="panel">
          <h2>Question</h2>
          <div className="question-block">
            <div className="question-text">{room.game.question?.question || "Waiting for host..."}</div>
            <div className="muted">{room.game.question?.category || ""}</div>
            <div className="meta-row">
              <span className="meta-chip">Round {room.game.round} / {room.game.totalRounds}</span>
              <span className="meta-chip">Multiplier x{room.game.scoreMultiplier || 1}</span>
            </div>
          </div>
          <div className="tip-row">
            <div className="tip">Tip: Listen for top answers before buzzing.</div>
            <div className="tip">Tip: Keep your phone awake to avoid missing turns.</div>
          </div>
          {room.game.question ? (
            <OptionGrid
              options={room.game.question.options}
              revealedOptionIds={room.game.revealedOptionIds}
              revealMode="view"
            />
          ) : (
            <div className="empty-state">Get ready for the next round!</div>
          )}
        </section>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import confetti from "canvas-confetti";
import OptionGrid from "../components/OptionGrid";
import Scoreboard from "../components/Scoreboard";
import TeamRoster from "../components/TeamRoster";
import Timer from "../components/Timer";
import { bindRoomEvents, getSocket } from "../lib/socket";
import { isSoundEnabled, playAccept, playBuzz, playStrike, playTone, setSoundEnabled } from "../lib/sound";
import type { Question, RoomState, Team } from "../lib/types";

function megaConfetti() {
  confetti({ particleCount: 160, spread: 80, origin: { y: 0.6 } });
}

export default function HostPage() {
  const { code } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const socket = useMemo(() => getSocket(), []);
  const [room, setRoom] = useState<RoomState | null>((location.state as { room?: RoomState })?.room ?? null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [teamName, setTeamName] = useState("");
  const [category, setCategory] = useState("");
  const [questionId, setQuestionId] = useState("");
  const [timerSeconds, setTimerSeconds] = useState(45);
  const [turnSeconds, setTurnSeconds] = useState(30);
  const [autoRotate, setAutoRotate] = useState(true);
  const [totalRounds, setTotalRounds] = useState(3);
  const [soundOn, setSoundOn] = useState(isSoundEnabled());
  const [answerToast, setAnswerToast] = useState<string | null>(null);
  const lastScores = useRef<Record<string, number>>({});

  useEffect(() => {
    bindRoomEvents(socket, {
      onStateUpdate: (updated) => setRoom(updated),
      onRoomCreated: (updated: RoomState & { hostKey?: string }) => {
        setRoom(updated);
        if (code && updated.hostKey) {
          localStorage.setItem(`office-feud-host-${code}`, updated.hostKey);
        }
        if (updated.hostKey) {
          const payload = {
            code: updated.code,
            hostKey: updated.hostKey,
            hostName: updated.hostName || "Host",
            updatedAt: Date.now()
          };
          const stored = JSON.parse(localStorage.getItem("office-feud-hosts") || "[]");
          const filtered = stored.filter((entry: any) => entry.code !== updated.code);
          filtered.push(payload);
          localStorage.setItem("office-feud-hosts", JSON.stringify(filtered));
        }
      },
      onRoomJoined: (updated) => setRoom(updated)
    });
    socket.on("room:reconnected", (updated: RoomState & { hostKey?: string }) => {
      setRoom(updated);
      if (code && updated.hostKey) {
        localStorage.setItem(`office-feud-host-${code}`, updated.hostKey);
      }
      if (updated.hostKey) {
        const payload = {
          code: updated.code,
          hostKey: updated.hostKey,
          hostName: updated.hostName || "Host",
          updatedAt: Date.now()
        };
        const stored = JSON.parse(localStorage.getItem("office-feud-hosts") || "[]");
        const filtered = stored.filter((entry: any) => entry.code !== updated.code);
        filtered.push(payload);
        localStorage.setItem("office-feud-hosts", JSON.stringify(filtered));
      }
    });
  }, [socket]);

  useEffect(() => {
    socket.on("answer:result", (payload: { status: string; playerId: string }) => {
      if (!room) return;
      const player = room.players.find((p) => p.id === payload.playerId);
      if (payload.status === "correct") {
        setAnswerToast(`${player?.name || "Player"} scored!`);
      } else {
        setAnswerToast(`${player?.name || "Player"} struck out.`);
      }
      setTimeout(() => setAnswerToast(null), 1800);
    });
  }, [socket, room]);

  useEffect(() => {
    fetch(`${import.meta.env.VITE_BACKEND_URL || "http://localhost:3001"}/questions`)
      .then((res) => res.json())
      .then((data) => setQuestions(data))
      .catch(() => setQuestions([]));
  }, []);

  useEffect(() => {
    if (!room && code) {
      const storedKey = localStorage.getItem(`office-feud-host-${code}`);
      if (storedKey) {
        socket.emit("host:reconnect", { roomCode: code, hostKey: storedKey, hostName: "Host" });
      } else {
        navigate("/host-login", { state: { roomCode: code } });
      }
    }
  }, [code, room, socket, navigate]);

  useEffect(() => {
    if (!room) return;
    room.teams.forEach((team) => {
      const previous = lastScores.current[team.id] ?? team.score;
      if (team.score > previous) {
        playTone(680);
        confetti({ particleCount: 90, spread: 70, origin: { y: 0.55 } });
      }
      lastScores.current[team.id] = team.score;
    });
  }, [room]);

  useEffect(() => {
    if (room?.game.totalRounds) setTotalRounds(room.game.totalRounds);
    if (room?.game.perTurnSeconds) setTurnSeconds(room.game.perTurnSeconds);
  }, [room]);

  if (!room) {
    return (
      <div className="page">
        <div className="panel">
          Connecting to room... If you don't see the room, return to the lobby and create one.
        </div>
      </div>
    );
  }

  const currentTeam = room.teams.find((t) => t.id === room.game.currentTeamId) || null;
  const currentPlayer = room.players.find((p) => p.id === room.game.currentPlayerId) || null;
  const unassignedPlayers = room.players.filter((p) => p.role !== "host" && !p.teamId);

  const createTeam = () => {
    socket.emit("host:create_team", { roomCode: room.code, name: teamName.trim() || undefined });
    setTeamName("");
  };

  const assignPlayer = (playerId: string, teamId: string) => {
    socket.emit("host:assign_player", { roomCode: room.code, playerId, teamId });
  };

  const startRound = () => {
    socket.emit("host:start_round", {
      roomCode: room.code,
      category: category || undefined,
      questionId: questionId || undefined,
      autoRotate
    });
  };

  const revealOption = (optionId: string) => {
    playTone(880);
    socket.emit("host:reveal_option", { roomCode: room.code, optionId });
  };

  const addStrike = (team: Team) => {
    playStrike();
    socket.emit("host:add_strike", { roomCode: room.code, teamId: team.id });
  };

  const setTimer = () => {
    socket.emit("host:set_timer", { roomCode: room.code, seconds: timerSeconds });
  };

  const setTurnTimer = () => {
    socket.emit("host:set_turn_timer", { roomCode: room.code, seconds: turnSeconds });
  };

  const acceptBuzz = (playerId?: string) => {
    playAccept();
    socket.emit("host:accept_buzz", { roomCode: room.code, playerId });
  };

  const clearBuzz = () => {
    socket.emit("host:clear_queue", { roomCode: room.code });
  };

  const stopTimer = () => {
    socket.emit("host:stop_timer", { roomCode: room.code });
  };

  const setTurn = (teamId: string, playerId: string) => {
    socket.emit("host:next_turn", { roomCode: room.code, teamId, playerId });
  };

  const resetRound = () => {
    socket.emit("host:reset_round", { roomCode: room.code });
  };

  return (
    <div className="page host">
      <header className="top-bar">
        <div>
          <div className="room-code">Room {room.code}</div>
          <div className="subtitle">Host control center</div>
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
          <button className="ghost" onClick={() => megaConfetti()}>
            Surprise confetti
          </button>
          <button className="ghost" onClick={() => navigate("/")}>Leave</button>
        </div>
      </header>

      <Scoreboard teams={room.teams} />

      <div className="layout-grid">
        <section className="panel">
          <h2>Lobby & teams</h2>
          <div className="stack">
            <div className="tip">Tip: Keep teams balanced and rename them for extra fun.</div>
            <div className="row">
              <input
                value={teamName}
                onChange={(event) => setTeamName(event.target.value)}
                placeholder="Team name"
              />
              <button className="cta" onClick={createTeam}>
                Add team
              </button>
            </div>
            <TeamRoster teams={room.teams} players={room.players} />
          </div>
          <div className="divider" />
          <h3>Unassigned players</h3>
          <div className="stack">
            {unassignedPlayers.length === 0 && <span className="muted">Everyone is on a team.</span>}
            {unassignedPlayers.map((player) => (
              <div key={player.id} className="row space">
                <span>{player.name}</span>
                <select
                  onChange={(event) => assignPlayer(player.id, event.target.value)}
                  defaultValue=""
                >
                  <option value="" disabled>
                    Assign team
                  </option>
                  {room.teams.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </section>

        <section className="panel">
          <h2>Round controls</h2>
          <div className="stack">
            <div className="tip">Tip: Auto-rotate categories for variety. Answers are auto-scored.</div>
            <label>
              Total rounds
              <input
                type="number"
                min={1}
                max={10}
                value={totalRounds}
                onChange={(event) => setTotalRounds(Number(event.target.value))}
              />
            </label>
            <div className="row">
              <button className="ghost" onClick={() => socket.emit("host:set_rounds", { roomCode: room.code, totalRounds })}>
                Set rounds
              </button>
              <button className="ghost" onClick={() => socket.emit("host:next_round", { roomCode: room.code })}>
                Advance round
              </button>
            </div>
            <div className="row checkbox-row">
              <input
                type="checkbox"
                checked={autoRotate}
                onChange={(event) => setAutoRotate(event.target.checked)}
              />
              <span>Auto-rotate categories</span>
            </div>
            <label>
              Category
              <select value={category} onChange={(event) => setCategory(event.target.value)}>
                <option value="">Any category</option>
                {Array.from(new Set(questions.map((q) => q.category))).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Specific question
              <select value={questionId} onChange={(event) => setQuestionId(event.target.value)}>
                <option value="">Auto-random</option>
                {questions
                  .filter((q) => (category ? q.category === category : true))
                  .map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.question}
                    </option>
                  ))}
              </select>
            </label>
            <button className="cta" onClick={startRound}>
              Start round
            </button>
          </div>
          <div className="divider" />
          <div className="stack">
            <h3>Timer</h3>
            <div className="row">
              <input
                type="number"
                min={5}
                max={120}
                value={timerSeconds}
                onChange={(event) => setTimerSeconds(Number(event.target.value))}
              />
              <button onClick={setTimer}>Start timer</button>
              <button className="ghost" onClick={stopTimer}>
                Stop
              </button>
            </div>
          </div>
          <div className="divider" />
          <div className="stack">
            <h3>Per-turn timer</h3>
            <div className="row">
              <input
                type="number"
                min={5}
                max={120}
                value={turnSeconds}
                onChange={(event) => setTurnSeconds(Number(event.target.value))}
              />
              <button onClick={setTurnTimer}>Set per-turn</button>
              <button className="ghost" onClick={() => socket.emit("host:stop_turn_timer", { roomCode: room.code })}>
                Stop
              </button>
            </div>
          </div>
          <div className="divider" />
          <div className="stack">
            <h3>Turn control</h3>
            <div className="row">
              <select
                value={room.game.currentTeamId || ""}
                onChange={(event) =>
                  setTurn(event.target.value, room.game.currentPlayerId || "")
                }
              >
                <option value="" disabled>
                  Team turn
                </option>
                {room.teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
              </select>
              <select
                value={room.game.currentPlayerId || ""}
                onChange={(event) =>
                  setTurn(room.game.currentTeamId || "", event.target.value)
                }
              >
                <option value="" disabled>
                  Player turn
                </option>
                {room.players
                  .filter((player) => player.teamId === room.game.currentTeamId)
                  .map((player) => (
                    <option key={player.id} value={player.id}>
                      {player.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>
          <div className="divider" />
          <button className="ghost" onClick={resetRound}>
            Reset round
          </button>
        </section>
      </div>

      <section className="panel game-panel">
        <div className="game-header">
          <div>
            <h2>{room.game.question?.question || "Waiting for a question"}</h2>
            <div className="muted">{room.game.question?.category || "Pick a category to start"}</div>
          </div>
          <div className="game-meta">
            <div className="meta-chip">Round {room.game.round} / {room.game.totalRounds}</div>
            <div className="meta-chip">Multiplier x{room.game.scoreMultiplier || 1}</div>
            <div className="meta-chip">
              Team turn: {currentTeam ? currentTeam.name : "TBD"}
            </div>
            <div className="meta-chip">
              Answering: {currentPlayer ? currentPlayer.name : "TBD"}
            </div>
          </div>
        </div>
        <div className="tip-row">
          <div className="tip">Tip: Accept a buzz and the player types the answer to score.</div>
          <div className="tip">Tip: Wrong answers auto-add a strike.</div>
        </div>
        {room.game.question ? (
          <OptionGrid
            options={room.game.question.options}
            revealedOptionIds={room.game.revealedOptionIds}
            onReveal={revealOption}
            revealMode="host"
          />
        ) : (
          <div className="empty-state">Choose a category or question to start the round.</div>
        )}
        <div className="game-footer">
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
          <div className="strike-controls">
            {room.teams.map((team) => (
              <button key={team.id} className="strike-button" onClick={() => addStrike(team)}>
                Strike {team.name}
              </button>
            ))}
          </div>
        </div>
        <div className="divider" />
        <div className="stack">
          <h3>Buzz queue</h3>
          <div className="row">
            <button className="cta" onClick={() => acceptBuzz()}>
              Accept next
            </button>
            <button className="ghost" onClick={clearBuzz}>
              Clear queue
            </button>
          </div>
          <div className="queue-list">
            {room.game.buzzQueue.length === 0 && <span className="muted">No buzzes yet.</span>}
            {room.game.buzzQueue.map((playerId, index) => {
              const player = room.players.find((p) => p.id === playerId);
              return (
                <div key={`${playerId}-${index}`} className="queue-chip">
                  {index + 1}. {player?.name || "Player"}
                  <button className="ghost" onClick={() => acceptBuzz(playerId)}>
                    Accept
                  </button>
                </div>
              );
            })}
          </div>
        </div>
        {answerToast && <div className="toast">{answerToast}</div>}
      </section>
    </div>
  );
}

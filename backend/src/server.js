const fs = require("fs");
const path = require("path");
const http = require("http");
const express = require("express");
const cors = require("cors");
const { Server } = require("socket.io");

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*"
  }
});

const QUESTIONS_PATH = path.join(__dirname, "..", "data", "questions.json");
const ROOMS_PATH = path.join(__dirname, "..", "data", "rooms.json");
const questionBank = JSON.parse(fs.readFileSync(QUESTIONS_PATH, "utf-8"));

const rooms = new Map();

function makeRoomCode() {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 5; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function makeKey() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeAnswer(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function matchesOption(answer, optionText) {
  const normalizedAnswer = normalizeAnswer(answer);
  const normalizedOption = normalizeAnswer(optionText);
  if (!normalizedAnswer || !normalizedOption) return false;
  if (normalizedAnswer === normalizedOption) return true;
  if (normalizedAnswer.length >= 3 && normalizedOption.includes(normalizedAnswer)) return true;
  if (normalizedOption.length >= 3 && normalizedAnswer.includes(normalizedOption)) return true;
  return false;
}

function pickQuestion({ category, excludeIds } = {}) {
  const pool = questionBank.filter((q) => {
    const okCategory = category ? q.category === category : true;
    const okExclude = excludeIds ? !excludeIds.includes(q.id) : true;
    return okCategory && okExclude;
  });
  if (pool.length === 0) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

function sanitizeRoom(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    hostName: room.hostName,
    players: Array.from(room.players.values()),
    teams: Array.from(room.teams.values()),
    game: room.game
  };
}

function serializeRooms() {
  return Array.from(rooms.values()).map((room) => ({
    code: room.code,
    hostId: null,
    hostName: room.hostName,
    hostKey: room.hostKey,
    players: [],
    teams: Array.from(room.teams.values()).map((team) => ({
      ...team,
      memberIds: []
    })),
    game: room.game
  }));
}

function saveRooms() {
  try {
    fs.writeFileSync(ROOMS_PATH, JSON.stringify(serializeRooms(), null, 2));
  } catch (error) {
    console.warn("Failed to persist rooms", error);
  }
}

function loadRooms() {
  if (!fs.existsSync(ROOMS_PATH)) return;
  try {
    const data = JSON.parse(fs.readFileSync(ROOMS_PATH, "utf-8"));
    data.forEach((roomData) => {
      const room = {
        code: roomData.code,
        hostId: null,
        hostName: roomData.hostName || "Host",
        hostKey: roomData.hostKey || makeKey(),
        players: new Map(),
        teams: new Map(),
        game: roomData.game || {
          round: 1,
          currentTeamId: null,
          currentPlayerId: null,
          question: null,
          revealedOptionIds: [],
          usedQuestionIds: [],
          strikes: {},
          timer: { total: 0, remaining: 0, running: false },
          turnTimer: { total: 0, remaining: 0, running: false },
          phase: "lobby",
          buzzQueue: [],
          categoryRotation: [],
          categoryIndex: 0,
          perTurnSeconds: 30,
          totalRounds: 3,
          scoreMultiplier: 1
        },
        timerInterval: null,
        turnTimerInterval: null
      };

      (roomData.teams || []).forEach((team) => {
        room.teams.set(team.id, { ...team, memberIds: [] });
      });

      rooms.set(room.code, room);
    });
  } catch (error) {
    console.warn("Failed to load persisted rooms", error);
  }
}

function broadcastRoom(roomCode) {
  const room = rooms.get(roomCode);
  if (!room) return;
  io.to(roomCode).emit("state:update", sanitizeRoom(room));
  saveRooms();
}

function startTimer(room, seconds) {
  if (room.timerInterval) clearInterval(room.timerInterval);
  room.game.timer = {
    total: seconds,
    remaining: seconds,
    running: true
  };
  room.timerInterval = setInterval(() => {
    room.game.timer.remaining -= 1;
    if (room.game.timer.remaining <= 0) {
      room.game.timer.remaining = 0;
      room.game.timer.running = false;
      clearInterval(room.timerInterval);
      room.timerInterval = null;
      io.to(room.code).emit("timer:ended", { roomCode: room.code });
    }
    broadcastRoom(room.code);
  }, 1000);
}

function startTurnTimer(room, seconds) {
  if (room.turnTimerInterval) clearInterval(room.turnTimerInterval);
  room.game.turnTimer = {
    total: seconds,
    remaining: seconds,
    running: true
  };
  room.turnTimerInterval = setInterval(() => {
    room.game.turnTimer.remaining -= 1;
    if (room.game.turnTimer.remaining <= 0) {
      room.game.turnTimer.remaining = 0;
      room.game.turnTimer.running = false;
      clearInterval(room.turnTimerInterval);
      room.turnTimerInterval = null;
      io.to(room.code).emit("turn_timer:ended", { roomCode: room.code });
      room.game.currentPlayerId = null;
    }
    broadcastRoom(room.code);
  }, 1000);
}

function stopTurnTimer(room) {
  if (room.turnTimerInterval) clearInterval(room.turnTimerInterval);
  room.turnTimerInterval = null;
  room.game.turnTimer.running = false;
}

loadRooms();

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/questions", (_req, res) => {
  res.json(questionBank);
});

io.on("connection", (socket) => {
  socket.on("host:create_room", ({ hostName }) => {
    let code = makeRoomCode();
    while (rooms.has(code)) code = makeRoomCode();

    const hostId = socket.id;
    const hostKey = makeKey();
    const room = {
      code,
      hostId,
      hostName: hostName || "Host",
      hostKey,
      players: new Map(),
      teams: new Map(),
      game: {
        round: 1,
        currentTeamId: null,
        currentPlayerId: null,
        question: null,
        revealedOptionIds: [],
        usedQuestionIds: [],
        strikes: {},
        timer: { total: 0, remaining: 0, running: false },
        turnTimer: { total: 0, remaining: 0, running: false },
        phase: "lobby",
        buzzQueue: [],
        categoryRotation: [],
        categoryIndex: 0,
        perTurnSeconds: 30,
        totalRounds: 3,
        scoreMultiplier: 1
      },
      timerInterval: null,
      turnTimerInterval: null
    };

    room.players.set(hostId, {
      id: hostId,
      name: hostName || "Host",
      teamId: null,
      role: "host"
    });

    rooms.set(code, room);
    socket.join(code);
    socket.emit("room:created", { ...sanitizeRoom(room), hostKey });
    saveRooms();
  });

  socket.on("host:reconnect", ({ roomCode, hostKey, hostName }) => {
    const room = rooms.get(roomCode);
    if (!room || room.hostKey !== hostKey) {
      socket.emit("room:error", { message: "Host key invalid." });
      return;
    }

    room.hostId = socket.id;
    room.hostName = hostName || room.hostName || "Host";

    for (const player of room.players.values()) {
      if (player.role === "host") room.players.delete(player.id);
    }

    room.players.set(socket.id, {
      id: socket.id,
      name: room.hostName,
      teamId: null,
      role: "host"
    });

    socket.join(roomCode);
    socket.emit("room:reconnected", { ...sanitizeRoom(room), hostKey });
    broadcastRoom(roomCode);
  });

  socket.on("player:join", ({ roomCode, name }) => {
    const room = rooms.get(roomCode);
    if (!room) {
      socket.emit("room:error", { message: "Room not found" });
      return;
    }

    const playerId = socket.id;
    room.players.set(playerId, {
      id: playerId,
      name: name || "Player",
      teamId: null,
      role: "player"
    });

    socket.join(roomCode);
    socket.emit("room:joined", sanitizeRoom(room));
    broadcastRoom(roomCode);
  });

  socket.on("player:buzz", ({ roomCode }) => {
    const room = rooms.get(roomCode);
    if (!room) return;
    if (!room.game.question || room.game.phase !== "playing") return;
    if (!room.game.buzzQueue.includes(socket.id)) {
      room.game.buzzQueue.push(socket.id);
      broadcastRoom(roomCode);
    }
  });

  socket.on("player:submit_answer", ({ roomCode, answer }) => {
    const room = rooms.get(roomCode);
    if (!room) return;
    if (room.game.currentPlayerId !== socket.id) return;
    if (!room.game.question || room.game.phase !== "playing") return;

    const question = room.game.question;
    const matched = question.options.find(
      (opt) => matchesOption(answer, opt.text) && !room.game.revealedOptionIds.includes(opt.id)
    );

    const team = room.teams.get(room.game.currentTeamId);
    if (matched) {
      room.game.revealedOptionIds.push(matched.id);
      if (team) {
        const multiplier = room.game.scoreMultiplier || 1;
        team.score += matched.points * multiplier;
      }
      io.to(roomCode).emit("answer:result", {
        status: "correct",
        playerId: socket.id,
        teamId: team?.id || null,
        optionId: matched.id,
        optionText: matched.text,
        points: matched.points
      });
    } else {
      if (team) team.strikes += 1;
      io.to(roomCode).emit("answer:result", {
        status: "wrong",
        playerId: socket.id,
        teamId: team?.id || null,
        optionId: null,
        optionText: null,
        points: 0
      });
    }

    room.game.currentPlayerId = null;
    stopTurnTimer(room);
    broadcastRoom(roomCode);
  });

  socket.on("host:accept_buzz", ({ roomCode, playerId }) => {
    const room = rooms.get(roomCode);
    if (!room || room.hostId !== socket.id) return;
    const nextPlayerId = playerId || room.game.buzzQueue.shift();
    if (!nextPlayerId) return;
    room.game.buzzQueue = room.game.buzzQueue.filter((id) => id !== nextPlayerId);
    room.game.currentPlayerId = nextPlayerId;
    const player = room.players.get(nextPlayerId);
    if (player?.teamId) room.game.currentTeamId = player.teamId;
    if (room.game.perTurnSeconds > 0) startTurnTimer(room, room.game.perTurnSeconds);
    broadcastRoom(roomCode);
  });

  socket.on("host:clear_queue", ({ roomCode }) => {
    const room = rooms.get(roomCode);
    if (!room || room.hostId !== socket.id) return;
    room.game.buzzQueue = [];
    broadcastRoom(roomCode);
  });

  socket.on("host:create_team", ({ roomCode, name }) => {
    const room = rooms.get(roomCode);
    if (!room || room.hostId !== socket.id) return;
    const id = `team-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    room.teams.set(id, {
      id,
      name: name || `Team ${room.teams.size + 1}`,
      memberIds: [],
      score: 0,
      strikes: 0
    });
    broadcastRoom(roomCode);
  });

  socket.on("host:assign_player", ({ roomCode, playerId, teamId }) => {
    const room = rooms.get(roomCode);
    if (!room || room.hostId !== socket.id) return;
    const player = room.players.get(playerId);
    const team = room.teams.get(teamId);
    if (!player || !team) return;

    for (const t of room.teams.values()) {
      t.memberIds = t.memberIds.filter((id) => id !== playerId);
    }

    team.memberIds.push(playerId);
    player.teamId = teamId;
    broadcastRoom(roomCode);
  });

  socket.on("host:start_round", ({ roomCode, category, questionId, autoRotate }) => {
    const room = rooms.get(roomCode);
    if (!room || room.hostId !== socket.id) return;

    let resolvedCategory = category;
    if (autoRotate) {
      if (!room.game.categoryRotation.length) {
        room.game.categoryRotation = Array.from(new Set(questionBank.map((q) => q.category)));
        room.game.categoryIndex = 0;
      }
      resolvedCategory = room.game.categoryRotation[room.game.categoryIndex % room.game.categoryRotation.length];
      room.game.categoryIndex += 1;
    }

    let question = null;
    if (questionId) {
      question = questionBank.find((q) => q.id === questionId) || null;
    } else {
      question = pickQuestion({
        category: resolvedCategory,
        excludeIds: room.game.usedQuestionIds
      });
    }

    if (!question) {
      socket.emit("room:error", { message: "No question available" });
      return;
    }

    const multiplier = room.game.round === 1 ? 1 : room.game.round === 2 ? 2 : 3;
    room.game.scoreMultiplier = multiplier;
    room.game.question = question;
    room.game.revealedOptionIds = [];
    room.game.phase = "playing";
    room.game.usedQuestionIds.push(question.id);
    room.game.buzzQueue = [];
    room.game.currentPlayerId = null;

    const teamIds = Array.from(room.teams.keys());
    room.game.currentTeamId = teamIds[0] || null;

    broadcastRoom(roomCode);
  });

  socket.on("host:reveal_option", ({ roomCode, optionId }) => {
    const room = rooms.get(roomCode);
    if (!room || room.hostId !== socket.id) return;
    const question = room.game.question;
    if (!question) return;
    if (room.game.revealedOptionIds.includes(optionId)) return;

    const option = question.options.find((opt) => opt.id === optionId);
    if (!option) return;

    room.game.revealedOptionIds.push(optionId);

    const team = room.teams.get(room.game.currentTeamId);
    if (team) {
      const multiplier = room.game.scoreMultiplier || 1;
      team.score += option.points * multiplier;
    }

    broadcastRoom(roomCode);
  });

  socket.on("host:add_strike", ({ roomCode, teamId }) => {
    const room = rooms.get(roomCode);
    if (!room || room.hostId !== socket.id) return;
    const team = room.teams.get(teamId);
    if (!team) return;
    team.strikes += 1;
    broadcastRoom(roomCode);
  });

  socket.on("host:reset_strikes", ({ roomCode, teamId }) => {
    const room = rooms.get(roomCode);
    if (!room || room.hostId !== socket.id) return;
    const team = room.teams.get(teamId);
    if (!team) return;
    team.strikes = 0;
    broadcastRoom(roomCode);
  });

  socket.on("host:next_turn", ({ roomCode, teamId, playerId }) => {
    const room = rooms.get(roomCode);
    if (!room || room.hostId !== socket.id) return;
    room.game.currentTeamId = teamId || room.game.currentTeamId;
    room.game.currentPlayerId = playerId || room.game.currentPlayerId;
    broadcastRoom(roomCode);
  });

  socket.on("host:adjust_score", ({ roomCode, teamId, delta, set }) => {
    const room = rooms.get(roomCode);
    if (!room || room.hostId !== socket.id) return;
    const team = room.teams.get(teamId);
    if (!team) return;
    if (typeof set === "number") team.score = set;
    if (typeof delta === "number") team.score += delta;
    broadcastRoom(roomCode);
  });

  socket.on("host:set_timer", ({ roomCode, seconds }) => {
    const room = rooms.get(roomCode);
    if (!room || room.hostId !== socket.id) return;
    const safeSeconds = Math.max(0, Math.min(300, Number(seconds) || 0));
    startTimer(room, safeSeconds);
    broadcastRoom(roomCode);
  });

  socket.on("host:stop_timer", ({ roomCode }) => {
    const room = rooms.get(roomCode);
    if (!room || room.hostId !== socket.id) return;
    if (room.timerInterval) clearInterval(room.timerInterval);
    room.timerInterval = null;
    room.game.timer.running = false;
    broadcastRoom(roomCode);
  });

  socket.on("host:set_turn_timer", ({ roomCode, seconds }) => {
    const room = rooms.get(roomCode);
    if (!room || room.hostId !== socket.id) return;
    const safeSeconds = Math.max(5, Math.min(120, Number(seconds) || 0));
    room.game.perTurnSeconds = safeSeconds;
    broadcastRoom(roomCode);
  });

  socket.on("host:stop_turn_timer", ({ roomCode }) => {
    const room = rooms.get(roomCode);
    if (!room || room.hostId !== socket.id) return;
    stopTurnTimer(room);
    broadcastRoom(roomCode);
  });

  socket.on("host:set_rounds", ({ roomCode, totalRounds }) => {
    const room = rooms.get(roomCode);
    if (!room || room.hostId !== socket.id) return;
    const safeRounds = Math.max(1, Math.min(10, Number(totalRounds) || 1));
    room.game.totalRounds = safeRounds;
    if (room.game.round > safeRounds) room.game.round = safeRounds;
    broadcastRoom(roomCode);
  });

  socket.on("host:next_round", ({ roomCode }) => {
    const room = rooms.get(roomCode);
    if (!room || room.hostId !== socket.id) return;
    if (room.game.round < room.game.totalRounds) {
      room.game.round += 1;
    }
    broadcastRoom(roomCode);
  });

  socket.on("host:reset_round", ({ roomCode }) => {
    const room = rooms.get(roomCode);
    if (!room || room.hostId !== socket.id) return;
    room.game.phase = "lobby";
    room.game.question = null;
    room.game.revealedOptionIds = [];
    room.game.currentTeamId = null;
    room.game.currentPlayerId = null;
    room.game.buzzQueue = [];
    room.game.scoreMultiplier = 1;
    room.game.timer = { total: 0, remaining: 0, running: false };
    room.game.turnTimer = { total: 0, remaining: 0, running: false };
    if (room.timerInterval) clearInterval(room.timerInterval);
    if (room.turnTimerInterval) clearInterval(room.turnTimerInterval);
    room.timerInterval = null;
    room.turnTimerInterval = null;
    broadcastRoom(roomCode);
  });

  socket.on("host:end_game", ({ roomCode }) => {
    const room = rooms.get(roomCode);
    if (!room || room.hostId !== socket.id) return;
    room.game.phase = "ended";
    if (room.timerInterval) clearInterval(room.timerInterval);
    if (room.turnTimerInterval) clearInterval(room.turnTimerInterval);
    room.timerInterval = null;
    room.turnTimerInterval = null;
    broadcastRoom(roomCode);
  });

  socket.on("disconnect", () => {
    for (const [code, room] of rooms.entries()) {
      if (room.players.has(socket.id)) {
        const leavingPlayer = room.players.get(socket.id);
        room.players.delete(socket.id);
        for (const team of room.teams.values()) {
          team.memberIds = team.memberIds.filter((id) => id !== socket.id);
        }
        if (room.hostId === socket.id) {
          room.hostId = null;
        }
        if (leavingPlayer?.role === "player") {
          room.game.buzzQueue = room.game.buzzQueue.filter((id) => id !== socket.id);
        }
        if (room.game.currentPlayerId === socket.id) {
          room.game.currentPlayerId = null;
          stopTurnTimer(room);
        }
        broadcastRoom(code);
        break;
      }
    }
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`Office Feud backend running on :${PORT}`);
});

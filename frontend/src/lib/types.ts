export type Player = {
  id: string;
  name: string;
  teamId: string | null;
  role: "host" | "player";
};

export type Team = {
  id: string;
  name: string;
  memberIds: string[];
  score: number;
  strikes: number;
};

export type Option = {
  id: string;
  text: string;
  points: number;
};

export type Question = {
  id: string;
  category: string;
  question: string;
  options: Option[];
};

export type GameState = {
  round: number;
  currentTeamId: string | null;
  currentPlayerId: string | null;
  question: Question | null;
  revealedOptionIds: string[];
  usedQuestionIds: string[];
  strikes: Record<string, number>;
  timer: { total: number; remaining: number; running: boolean };
  turnTimer: { total: number; remaining: number; running: boolean };
  buzzQueue: string[];
  perTurnSeconds: number;
  categoryRotation: string[];
  categoryIndex: number;
  totalRounds: number;
  scoreMultiplier: number;
  phase: "lobby" | "playing" | "ended";
};

export type RoomState = {
  code: string;
  hostId: string;
  hostName?: string;
  players: Player[];
  teams: Team[];
  game: GameState;
};

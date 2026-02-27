import type { Team } from "../lib/types";

const palette = ["#ff5f6d", "#36d1dc", "#f9d423", "#7bff6b", "#b388ff"];

export default function Scoreboard({ teams }: { teams: Team[] }) {
  return (
    <div className="scoreboard">
      {teams.map((team, index) => (
        <div
          key={team.id}
          className="score-card"
          style={{ background: palette[index % palette.length] }}
        >
          <div className="score-title">{team.name}</div>
          <div className="score-value">{team.score}</div>
          <div className="score-strikes">
            {Array.from({ length: 3 }).map((_, idx) => (
              <span
                key={idx}
                className={idx < team.strikes ? "strike strike-on" : "strike"}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

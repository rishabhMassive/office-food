import type { Player, Team } from "../lib/types";

export default function TeamRoster({ teams, players }: { teams: Team[]; players: Player[] }) {
  const playersById = new Map(players.map((p) => [p.id, p]));
  return (
    <div className="team-roster">
      {teams.map((team) => (
        <div key={team.id} className="team-card">
          <div className="team-name">{team.name}</div>
          <div className="team-members">
            {team.memberIds.length === 0 && <span className="tag">No members yet</span>}
            {team.memberIds.map((id) => (
              <span key={id} className="tag">
                {playersById.get(id)?.name || "Unknown"}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

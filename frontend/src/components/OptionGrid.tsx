import type { Option } from "../lib/types";

export default function OptionGrid({
  options,
  revealedOptionIds,
  onReveal,
  revealMode
}: {
  options: Option[];
  revealedOptionIds: string[];
  onReveal?: (optionId: string) => void;
  revealMode: "host" | "view";
}) {
  return (
    <div className="option-grid">
      {options.map((option, index) => {
        const revealed = revealedOptionIds.includes(option.id);
        return (
          <button
            key={option.id}
            className={`option-card ${revealed ? "revealed" : "hidden"}`}
            onClick={() => onReveal?.(option.id)}
            disabled={revealed || revealMode !== "host"}
          >
            <span className="option-rank">#{index + 1}</span>
            <span className="option-text">{revealed ? option.text : "???"}</span>
            <span className="option-score">{revealed ? option.points : ""}</span>
          </button>
        );
      })}
    </div>
  );
}

export default function Timer({ remaining, total }: { remaining: number; total: number }) {
  const pct = total > 0 ? Math.max(0, Math.min(1, remaining / total)) : 0;
  return (
    <div className="timer">
      <div className="timer-ring">
        <svg viewBox="0 0 100 100">
          <circle className="timer-bg" cx="50" cy="50" r="45" />
          <circle
            className="timer-fg"
            cx="50"
            cy="50"
            r="45"
            strokeDasharray={`${2 * Math.PI * 45}`}
            strokeDashoffset={`${2 * Math.PI * 45 * (1 - pct)}`}
          />
        </svg>
        <div className="timer-value">{remaining}s</div>
      </div>
    </div>
  );
}

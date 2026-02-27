import { useNavigate } from "react-router-dom";

export default function HowToPlayPage() {
  const navigate = useNavigate();

  return (
    <div className="page">
      <header className="top-bar">
        <div>
          <div className="room-code">How to Play</div>
          <div className="subtitle">Office Feud in 90 seconds</div>
        </div>
        <div className="top-actions">
          <button className="ghost" onClick={() => navigate("/")}>Back</button>
        </div>
      </header>

      <div className="panel-grid">
        <section className="panel">
          <h2>1) Host a room</h2>
          <p>Create a room and share the code. Keep the host screen open on a big display.</p>
          <div className="tip">Tip: Use the Host Login page if you refresh.</div>
        </section>

        <section className="panel">
          <h2>2) Players join</h2>
          <p>Players open the link on their phones, enter the room code, and pick a fun nickname.</p>
          <div className="tip">Tip: Short names show better on the scoreboard.</div>
        </section>

        <section className="panel">
          <h2>3) Build teams</h2>
          <p>The host creates teams and assigns players. You can move people anytime.</p>
          <div className="tip">Tip: Two or three teams works best for 40 players.</div>
        </section>

        <section className="panel">
          <h2>4) Start a round</h2>
          <p>Pick a category or go auto‑random. Set timers and round count.</p>
          <div className="tip">Tip: Later rounds have bigger multipliers.</div>
        </section>

        <section className="panel">
          <h2>5) Buzz in</h2>
          <p>Players tap “Buzz in.” The host accepts the next player from the queue.</p>
          <div className="tip">Tip: Accepted players type their answer for auto-scoring.</div>
        </section>

        <section className="panel">
          <h2>6) Reveal & score</h2>
          <p>Answers are auto-scored when the accepted player submits. Wrong answers add a strike.</p>
          <div className="tip">Tip: Use strikes for drama and reset between rounds.</div>
        </section>
      </div>

      <section className="panel">
        <h2>House rules (optional)</h2>
        <div className="tip-list">
          <div className="tip">Give bonus points for the funniest wrong answer.</div>
          <div className="tip">Let teams steal after 2 strikes.</div>
          <div className="tip">Play a “sudden death” final round with x3 scores.</div>
        </div>
      </section>
    </div>
  );
}

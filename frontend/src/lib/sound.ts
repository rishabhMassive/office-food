let audioCtx: AudioContext | null = null;

function getCtx() {
  if (!audioCtx && typeof window !== "undefined") {
    audioCtx = new AudioContext();
  }
  return audioCtx;
}

export function isSoundEnabled() {
  const stored = localStorage.getItem("office-feud-sound");
  if (stored === null) return true;
  return stored === "on";
}

export function setSoundEnabled(enabled: boolean) {
  localStorage.setItem("office-feud-sound", enabled ? "on" : "off");
}

export function playTone(
  frequency: number,
  duration = 0.18,
  type: OscillatorType = "sine",
  volume = 0.2
) {
  if (!isSoundEnabled()) return;
  const ctx = getCtx();
  if (!ctx) return;
  if (ctx.state === "suspended") ctx.resume();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = frequency;
  osc.connect(gain);
  gain.connect(ctx.destination);
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
  osc.start();
  osc.stop(ctx.currentTime + duration + 0.02);
}

export function playBuzz() {
  playTone(520, 0.12, "square", 0.18);
}

export function playAccept() {
  playTone(840, 0.2, "triangle", 0.22);
}

export function playStrike() {
  playTone(220, 0.26, "sawtooth", 0.2);
}

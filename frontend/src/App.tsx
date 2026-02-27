import { useEffect } from "react";
import { Route, Routes } from "react-router-dom";
import confetti from "canvas-confetti";
import LandingPage from "./pages/LandingPage";
import HostPage from "./pages/HostPage";
import HostLoginPage from "./pages/HostLoginPage";
import HowToPlayPage from "./pages/HowToPlayPage";
import PlayerPage from "./pages/PlayerPage";

const konami = [
  "ArrowUp",
  "ArrowUp",
  "ArrowDown",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ArrowLeft",
  "ArrowRight",
  "b",
  "a"
];

export default function App() {
  useEffect(() => {
    let index = 0;
    const handler = (event: KeyboardEvent) => {
      if (event.key === konami[index]) {
        index += 1;
        if (index === konami.length) {
          confetti({ particleCount: 200, spread: 120, origin: { y: 0.6 } });
          index = 0;
        }
      } else {
        index = 0;
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/how-to-play" element={<HowToPlayPage />} />
      <Route path="/host-login" element={<HostLoginPage />} />
      <Route path="/room/:code/host" element={<HostPage />} />
      <Route path="/room/:code/player" element={<PlayerPage />} />
    </Routes>
  );
}

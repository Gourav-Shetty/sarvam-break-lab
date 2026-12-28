import { lazy, Suspense, useEffect, useState } from "react";
import { Chaos } from "./pages/Chaos";
import { Board } from "./pages/Board";
import { Ecosystem } from "./pages/Ecosystem";
import { Method } from "./pages/Method";
import { Lab } from "./pages/Lab";
import { Showcase } from "./pages/Showcase";
import { Home } from "./pages/Home";
import { routeFromHash } from "./lib/route";

const Experience = lazy(() => import("./experience/Experience"));

function useHashRoute(): string {
  const [hash, setHash] = useState(() => window.location.hash || "#/");
  useEffect(() => {
    const onHash = () => setHash(window.location.hash || "#/");
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  return routeFromHash(hash);
}

const NAV = [
  { route: "chaos", label: "Chaos" },
  { route: "board", label: "Break Board" },
  { route: "ecosystem", label: "Ecosystem" },
  { route: "showcase", label: "Showcase" },
  { route: "lab", label: "Lab" },
  { route: "method", label: "Method" },
];
const LAB_ROUTES = NAV.map((n) => n.route);

export function App() {
  const route = useHashRoute();

  // Main page: the immersive experience at #/ (the old #/experience link maps here too).
  if (route === "") {
    return (
      <Suspense
        fallback={
          <div className="xp-loading" role="status">
            Loading the experience...
          </div>
        }
      >
        <Experience />
      </Suspense>
    );
  }

  // Consumer app at #/try — light, one job: paste it, hear it right.
  if (route === "try") return <Home />;

  if (!LAB_ROUTES.includes(route)) {
    return (
      <div className="app">
        <main className="main">
          <section className="panel">
            <h2>Not found</h2>
            <p>
              That page does not exist. <a href="#/">Back to ChaosVoice</a> or <a href="#/try">open the app</a>.
            </p>
          </section>
        </main>
      </div>
    );
  }

  // The lab / evidence pages stay as they were, under "For developers".
  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="#/">
          <img
            className="brand-mark"
            src={`${import.meta.env.BASE_URL}logo-chaos.png`}
            alt=""
            aria-hidden="true"
            draggable={false}
          />
          <span className="brand-text">ChaosVoice</span>
        </a>
        <nav className="nav" aria-label="Main">
          {NAV.map((n) => (
            <a key={n.route} href={`#/${n.route}`} className={route === n.route ? "nav-link active" : "nav-link"}>
              {n.label}
            </a>
          ))}
        </nav>
      </header>
      <main className="main">
        {route === "chaos" && <Chaos />}
        {route === "board" && <Board />}
        {route === "ecosystem" && <Ecosystem />}
        {route === "showcase" && <Showcase />}
        {route === "lab" && <Lab />}
        {route === "method" && <Method />}
      </main>
      <footer className="footer">
        <span>
          ChaosVoice · Sarvam Year-End Hackathon · Beta Testers track · <a href="#/try">← ChaosVoice app</a> ·{" "}
          <a href="https://youtu.be/ZlSAupb2uJo" target="_blank" rel="noreferrer">67 s film ↗</a> ·{" "}
          <a href="https://github.com/Gourav-Shetty/sarvam-break-lab" target="_blank" rel="noreferrer">GitHub ↗</a>
        </span>
        <span>
          Built with Sarvam's latest TTS model, Saaras, Sarvam 105B, Sarvam Prism, Mayura, Bulbul v4 Flash (baseline),
          Document AI, Dictate, Content Studio, Token Factory, Voice Agents (Samvaad) and Indus Cowork.
        </span>
      </footer>
    </div>
  );
}

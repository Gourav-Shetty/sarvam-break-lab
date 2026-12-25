import { useEffect, useState } from "react";
import { Chaos } from "./pages/Chaos";
import { Board } from "./pages/Board";
import { Ecosystem } from "./pages/Ecosystem";
import { Method } from "./pages/Method";
import { Lab } from "./pages/Lab";
import { Showcase } from "./pages/Showcase";

function useHashRoute(): string {
  const [hash, setHash] = useState(() => window.location.hash || "#/");
  useEffect(() => {
    const onHash = () => setHash(window.location.hash || "#/");
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  return hash.replace(/^#\/?/, "");
}

const NAV = [
  { route: "", label: "Chaos" },
  { route: "board", label: "Break Board" },
  { route: "ecosystem", label: "Ecosystem" },
  { route: "showcase", label: "Showcase" },
  { route: "lab", label: "Lab" },
  { route: "method", label: "Method" },
];

export function App() {
  const route = useHashRoute();
  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="#/">
          <span className="brand-mark">CV</span>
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
        {route === "" && <Chaos />}
        {route === "board" && <Board />}
        {route === "ecosystem" && <Ecosystem />}
        {route === "showcase" && <Showcase />}
        {route === "lab" && <Lab />}
        {route === "method" && <Method />}
        {!["", "board", "ecosystem", "showcase", "lab", "method"].includes(route) && (
          <section className="panel">
            <h2>Not found</h2>
            <p>That page does not exist. <a href="#/">Back to ChaosVoice</a>.</p>
          </section>
        )}
      </main>
      <footer className="footer">
        <span>ChaosVoice · Sarvam Year-End Hackathon · Beta Testers track</span>
        <span>Built with Sarvam's latest TTS model, Saaras, Sarvam 105B, Sarvam Prism, Mayura, Document AI, Dictate, Content Studio and Token Factory.</span>
      </footer>
    </div>
  );
}

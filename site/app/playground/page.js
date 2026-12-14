import Playground from "../Playground";

export const metadata = {
  title: "Cursira Playground — Be the race strategist",
  description:
    "Pick a driver, call the pit stops and pace, and race 58 laps against the Cursira strategist.",
};

export default function PlaygroundPage() {
  return (
    <div className="wrap">
      <header className="top">
        <div className="brand">
          <h1><a href="/" style={{ color: "inherit", textDecoration: "none" }}>CURSIRA</a></h1>
          <span className="desc">Playground · you are the race strategist.</span>
        </div>
        <div className="meta">
          <nav>
            <a href="/">← Home</a>
            <a href="https://github.com/KARTIKEYSINGH009/pitwall-ai">GitHub</a>
          </nav>
        </div>
      </header>
      <Playground />
    </div>
  );
}

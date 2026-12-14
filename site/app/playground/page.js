import Playground from "../Playground";

export const metadata = {
  title: "Cursira Playground — Be the race strategist",
  description:
    "Pick a driver, call the pit stops and pace, and race against the Cursira strategist on 40 real circuits.",
};

export default function PlaygroundPage() {
  return (
    <>
      <p className="kicker">03 · Playground</p>
      <h1 className="display page-title">You vs <em>the strategist.</em></h1>
      <p className="lede">
        Pick any of 40 real F1 circuits and a driver, build your pit
        strategy before lights out, then race it live against Cursira.
        Its plan is shown before the start and live on the pit wall.
      </p>
      <Playground />
    </>
  );
}

import Scrubber from "../Scrubber";
import replay from "../../public/data/abu_dhabi_2026.json";
import { Reveal } from "../Widgets";

export const metadata = { title: "Cursira — Abu Dhabi 2026 causal replay console" };

export default function ReplayPage() {
  return (
    <>
      <p className="kicker">02 · Replay console</p>
      <h1 className="display page-title">Abu Dhabi 2026, <em>called live.</em></h1>
      <p className="lede">
        Stepped checkpoint by checkpoint as if live. At every checkpoint the
        model has seen laps 1..L only. Toggle the arm to compare frozen v0.1
        tyre estimates against the seeded shrinkage Kalman filter, the
        locked default at 17/26 strategy calls against 15/26.
      </p>
      <Reveal><Scrubber data={replay} /></Reveal>
      <Reveal>
        <div className="note-grid">
          <div className="panel">
            <h3>How to read it</h3>
            <p>Hit means the recommended first stop landed within ±2 laps of
              the actual next stop, or both said no more stops. Calls are
              computed for the leader and Verstappen only. A dash means not
              computed, never invented.</p>
          </div>
          <div className="panel">
            <h3>Known limit, lap 55</h3>
            <p>Verstappen is priced at 12% win probability where roughly
              25–30% is calibrated. Late chaser odds are understated;
              strategy calls are stronger than late win odds. Documented on
              the Validation page, not tuned away.</p>
          </div>
        </div>
      </Reveal>
    </>
  );
}

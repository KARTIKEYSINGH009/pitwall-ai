import summary from "../../public/data/validation_summary.json";
import { Accordion, Reveal } from "../Widgets";

export const metadata = { title: "Cursira — Post-mortems" };

const SURVIVED = [
  {
    title: "1D empirical-Bayes Kalman tyre filter, survived",
    body: "Per-car [baseline, degradation] state plus field compound pooler, FP2/Sprint seeded. Soft RMSE gain +0.3065 s, Medium +0.2325 s, overall +0.1920 s at p=0.0005 across 5 dry races. Hard regresses 0.0157 s and coverage misses its bar; both kept in the ledger.",
    meta: "Locked default: seeded shrinkage, 17/26 Abu Dhabi strategy calls.",
  },
  {
    title: "Fitted overtake and defender physics, survived",
    body: "Overtake curve fitted on 344 real 2026 passes, leave-one-race-out validated. Defender cost 0.85 s replacing an assumed 0.25 s. Pressured mistake 4% per lap, 0.80 s loss.",
    meta: "Assumed constants replaced with measured ones wherever data allowed.",
  },
  {
    title: "Causal validation protocol, survived",
    body: "At checkpoint lap L the model sees laps 1..L only and predicts L+5..L+15 against an identical-baseline v0.1 arm. Bars are committed before each run; misses are published, not tuned away.",
    meta: "First-favourite lap is a diagnostic, not a gate.",
  },
];

export default function PostMortemsPage() {
  const killed = summary.killed_experiments.rows.map((r) => ({
    title: r.title, body: r.evidence,
  }));
  return (
    <>
      <p className="kicker">05 · Post-mortems</p>
      <h1 className="display page-title">Killed by the data, <em>kept on record.</em></h1>
      <p className="lede">
        Every idea below was tested against a bar committed before the run.
        The ones that failed stay published with their evidence. That is the
        difference between a model and a story.
      </p>
      <Reveal>
        <h2 className="page-h2">Killed</h2>
        <Accordion items={killed} />
      </Reveal>
      <Reveal>
        <h2 className="page-h2">Survived</h2>
        <Accordion items={SURVIVED} />
      </Reveal>
    </>
  );
}

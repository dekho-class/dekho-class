import { useEffect, useState } from "react";
import { chosen, type Moment } from "../shared/contract";
import { Ring, Tick } from "../drawing/Ring";
import { allResults } from "../store/db";
import { Log } from "../teacher/Teacher";

const OUTCOMES = [["fixed_first", "Fixed on the first try"], ["fixed_second", "Fixed on the second try"], ["teacher", "Handed to the teacher"]] as const;
const TAGS = ["rehearsal", "demo", "hearing_adult"] as const;
// The first log line names the model. Runs with the fake model are tests of the app, not results.
const isFake = (m: Moment) => !!m.log[0]?.result.startsWith("fake model");

// Counts confused moments by outcome and tag, straight from the logs saved on this laptop.
export function Impact() {
  const [all, setAll] = useState<Moment[] | null>(null);
  useEffect(() => { allResults().then(setAll); }, []);
  if (!all) return null;
  const real = all.filter(m => !isFake(m)).sort((a, b) => b.at.localeCompare(a.at));
  const count = (tag?: string, outcome?: string) => real.filter(m => (!tag || m.tag === tag) && (!outcome || m.outcome === outcome)).length;

  const mark = (o: Moment["outcome"], key?: string) => o === "teacher" ? <Ring key={key} className="dot" /> : <Tick key={key} className="dot" second={o === "fixed_second"} />;
  const cell = (o: Moment["outcome"], tag: string) => (
    <td key={o}><b>{count(tag, o)}</b>{real.filter(m => m.tag === tag && m.outcome === o).map(m => mark(o, m.id))}</td>
  );

  return (
    <div className="page impact">
      <h1>Confused moments</h1>
      <div className="cols">
        <div>
          {real.length === 0 ? <>
            <p className="reason">Not measured yet. No confused moment has been run with the AI on this laptop.</p>
            <p>Each confused moment will be one mark here.</p>
            <div className="legend">{OUTCOMES.map(([o, text]) => <div key={o}>{mark(o)}<span>{text}</span></div>)}</div>
          </> : (
            <table className="counts">
              <thead><tr><th>Who</th>{OUTCOMES.map(([o, text]) => <th key={o}>{text}</th>)}<th>All</th></tr></thead>
              <tbody>
                {TAGS.map(tag => <tr key={tag}><th>{tag}</th>{OUTCOMES.map(([o]) => cell(o, tag))}<td><b>{count(tag)}</b></td></tr>)}
                <tr className="sum"><th>All</th>{OUTCOMES.map(([o]) => <td key={o}><b>{count(undefined, o)}</b></td>)}<td><b>{real.length}</b></td></tr>
              </tbody>
            </table>
          )}
        </div>
        <ul className="facts">
          <li>"Fixed" means: after an explanation, the student picked the right pictures in two new questions. It does not show that they understood.</li>
          <li>With three pictures each and two tries, guessing alone would succeed about 21% of the time.</li>
          <li>rehearsal and demo are runs by the team. hearing_adult is the people test. None of these counts comes from a deaf student.</li>
          <li>These are counts from the logs saved on this laptop. "Load clean lesson" does not clear them.</li>
          {all.length > real.length && <li>{all.length - real.length} more runs used the fake model (a fixed script, no AI). They are not counted.</li>}
        </ul>
      </div>

      {real.length > 0 && <h2>Every moment, newest first</h2>}
      {real.map(m => (
        <details key={m.id} className="moment">
          <summary>
            {mark(m.outcome)}
            <span><b>{OUTCOMES.find(([o]) => o === m.outcome)![1]}</b><br />{m.tag}, step {m.stepId}, part {chosen(m.itemId).join(", ")}, {new Date(m.at).toLocaleString()}<br />{m.reason}</span>
            <span className="more">Show the log</span>
          </summary>
          <Log lines={m.log} />
        </details>
      ))}
    </div>
  );
}

import { useEffect, useState } from "react";
import { chosen, type Moment } from "../shared/contract";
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

  return (
    <div className="impact">
      <h1>Confused moments</h1>
      {real.length === 0 ? <p className="warn">Not measured yet. No confused moment has been run with the AI on this laptop.</p> : (
        <table className="counts">
          <thead><tr><th>Who</th>{OUTCOMES.map(([o, text]) => <th key={o}>{text}</th>)}<th>All</th></tr></thead>
          <tbody>
            {TAGS.map(tag => <tr key={tag}><th>{tag}</th>{OUTCOMES.map(([o]) => <td key={o}>{count(tag, o)}</td>)}<td>{count(tag)}</td></tr>)}
            <tr className="sum"><th>All</th>{OUTCOMES.map(([o]) => <td key={o}>{count(undefined, o)}</td>)}<td>{real.length}</td></tr>
          </tbody>
        </table>
      )}
      <ul>
        <li>"Fixed" means: after an explanation, the student picked the right pictures in two new questions. It does not show that they understood.</li>
        <li>With three pictures each and two tries, guessing alone would succeed about 21% of the time.</li>
        <li>rehearsal and demo are runs by the team. hearing_adult is the people test. None of these counts comes from a deaf student.</li>
        <li>These are counts from the logs saved on this laptop. "Load clean lesson" does not clear them.</li>
        {all.length > real.length && <li>{all.length - real.length} more runs used the fake model (a fixed script, no AI). They are not counted.</li>}
      </ul>

      {real.length > 0 && <h2>Every moment, newest first</h2>}
      {real.map(m => (
        <details key={m.id}>
          <summary>
            <b>{OUTCOMES.find(([o]) => o === m.outcome)![1]}</b> · {m.tag} · step {m.stepId}, part {chosen(m.itemId).join(", ")} · {new Date(m.at).toLocaleString()}
            <br />{m.reason}
          </summary>
          <Log lines={m.log} />
        </details>
      ))}
    </div>
  );
}

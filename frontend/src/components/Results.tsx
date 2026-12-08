import { RESULTS, resultText } from "../content/results";
import { SectionHeading } from "./SectionHeading";

// the numbers behind the project; anything not measured yet says so instead of guessing
export function Results() {
  return (
    <section>
      <SectionHeading id="results" number="03" title="Results" />
      <dl className="results">
        {RESULTS.map((result) => (
          <div className="result" key={result.label}>
            <dt>{result.label}</dt>
            <dd className={result.value === null ? "result-empty" : undefined}>{resultText(result)}</dd>
            <dd className="result-note">{result.note}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
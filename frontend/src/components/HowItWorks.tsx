import { SectionHeading } from "./SectionHeading";

// a small picture of the parts and what flows between them, then the same story in sentences
export function HowItWorks() {
  return (
    <section>
      <SectionHeading id="how-it-works" number="02" title="How it works" />
      <div className="how">
        <svg
          className="diagram"
          viewBox="0 0 360 240"
          role="img"
          aria-label="Simulated cars send positions to the fleet service. The fleet service asks the route engine for routes, saves to the database, and streams live updates to your browser. An ETA and an AI agent are coming next."
        >
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 0 L10 5 L0 10 z" className="diagram-arrow" />
            </marker>
          </defs>
          <g className="diagram-box">
            <rect x="10" y="10" width="170" height="40" />
            <rect x="10" y="100" width="170" height="40" />
            <rect x="10" y="190" width="170" height="40" />
            <rect x="215" y="70" width="135" height="36" />
            <rect x="215" y="124" width="135" height="36" />
          </g>
          <rect className="diagram-soon" x="215" y="190" width="135" height="40" />
          <g className="diagram-text">
            <text x="95" y="35" textAnchor="middle">Simulated cars</text>
            <text x="95" y="125" textAnchor="middle">Fleet service</text>
            <text x="95" y="215" textAnchor="middle">Your browser</text>
            <text x="282" y="93" textAnchor="middle">Route engine</text>
            <text x="282" y="147" textAnchor="middle">Database</text>
            <text x="282" y="209" textAnchor="middle">Coming next:</text>
            <text x="282" y="224" textAnchor="middle">ETA, AI agent</text>
          </g>
          <g className="diagram-line">
            <line x1="95" y1="50" x2="95" y2="98" markerEnd="url(#arrow)" />
            <line x1="95" y1="140" x2="95" y2="188" markerEnd="url(#arrow)" />
            <line x1="180" y1="115" x2="213" y2="93" markerStart="url(#arrow)" markerEnd="url(#arrow)" />
            <line x1="180" y1="125" x2="213" y2="142" markerEnd="url(#arrow)" />
          </g>
          <g className="diagram-label">
            <text x="103" y="78">positions</text>
            <text x="103" y="168">live stream</text>
          </g>
        </svg>
        <ol className="how-steps">
          <li>
            Five simulated cars drive on real New York streets, from Lower Manhattan up through Midtown. The map data
            comes from OpenStreetMap.
          </li>
          <li>
            You click a pickup and a drop-off. The route engine finds the road routes, and the fleet service sends the
            nearest idle car.
          </li>
          <li>
            The service streams every car position to your browser as it happens, so the map moves without you
            refreshing the page.
          </li>
          <li>
            <span className="soon">Coming next:</span> an arrival time for each delivery, and an AI agent that talks to
            the fleet.
          </li>
        </ol>
      </div>
    </section>
  );
}
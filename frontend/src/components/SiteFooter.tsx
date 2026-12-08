import { NAME } from "../site";

// the two things the page must always say: the fleet is simulated, and where the map comes from
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <p>The cars and deliveries on this page are simulated. Only the streets are real.</p>
      <p>
        Map data &copy;{" "}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
          OpenStreetMap
        </a>{" "}
        contributors. Built by {NAME}.
      </p>
    </footer>
  );
}
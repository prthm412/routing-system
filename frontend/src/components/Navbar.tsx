import { GITHUB_URL, NAME } from "../site";
import { ThemeToggle } from "./ThemeToggle";

// the sections of the page, in order; each id is set where the section is drawn
const LINKS = [
  { href: "#demo", number: "01", label: "Demo" },
  { href: "#how-it-works", number: "02", label: "How it works" },
  { href: "#results", number: "03", label: "Results" },
  { href: "#links", number: "04", label: "Links" },
];

export function Navbar() {
  return (
    <header className="navbar">
      <span className="navbar-name"><a href="https://prathmeshmathur.com">{NAME}</a></span>
      <nav className="navbar-links" aria-label="Sections">
        {LINKS.map((link) => (
          <a key={link.href} href={link.href}>
            <span className="navbar-number">{link.number}</span> {link.label}
          </a>
        ))}
      </nav>
      <div className="navbar-actions">
        <ThemeToggle />
        <a className="button" href={GITHUB_URL} target="_blank" rel="noopener noreferrer">
          GitHub
        </a>
      </div>
    </header>
  );
}
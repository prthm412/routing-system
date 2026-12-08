import { LINKS } from "../content/links";
import { SectionHeading } from "./SectionHeading";

export function Links() {
  return (
    <section>
      <SectionHeading id="links" number="04" title="Links" />
      <ul className="links">
        {LINKS.map((link) => (
          <li key={link.href}>
            <a href={link.href} target="_blank" rel="noopener noreferrer">
              {link.label}
            </a>
            <span className="row-detail"> {link.detail}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
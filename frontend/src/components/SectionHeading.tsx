// "01 Demo" then a dotted rule; the id is what the navbar links jump to
export function SectionHeading({ id, number, title }: { id: string; number: string; title: string }) {
  return (
    <div className="section-heading" id={id}>
      <span className="section-number">{number}</span>
      <h2>{title}</h2>
      <span className="section-rule" aria-hidden />
    </div>
  );
}
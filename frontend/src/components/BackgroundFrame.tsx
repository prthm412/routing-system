// the typed-onto-a-surface look: a dotted frame near the screen edge, with solid strips outside it
// that hide whatever scrolls past, and two dotted column guides on wide screens
export function BackgroundFrame() {
  return (
    <>
      <div aria-hidden className="frame-guides">
        <div className="frame-guide frame-guide-left" />
        <div className="frame-guide frame-guide-right" />
      </div>
      <div aria-hidden className="frame">
        <div className="frame-strip frame-strip-top" />
        <div className="frame-strip frame-strip-bottom" />
        <div className="frame-strip frame-strip-left" />
        <div className="frame-strip frame-strip-right" />
        <div className="frame-line" />
      </div>
    </>
  );
}
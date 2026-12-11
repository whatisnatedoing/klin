/** The small round arrow at the end of a main button. Decorative: the label says what the button does. */
export function ArrowDot() {
  return (
    <span aria-hidden="true" className="btn-dot">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="square" strokeLinejoin="miter"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
    </span>
  );
}

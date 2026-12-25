import { Component, type ReactNode } from "react";
import { useI18n } from "../i18n";

/** If a page breaks, says so and offers a way back, instead of leaving the screen blank. */
export class Crash extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError = () => ({ broken: true });
  render() {
    return this.state.broken ? <Sorry /> : this.props.children;
  }
}

function Sorry() {
  const { t } = useI18n();
  return (
    <section className="soon">
      <p className="error" role="alert">{t.errors.server}</p>
      <button className="primary" onClick={() => window.location.assign("/")}>{t.retry}</button>
    </section>
  );
}

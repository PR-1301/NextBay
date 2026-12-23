import { Component } from "react";
import { useApp } from "../context/useApp";

// A screen that fails to download usually means a newer version was deployed while this tab was open.
const STALE_BUILD = /dynamically imported module|Importing a module script failed|Unable to preload/i;

class Boundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    console.error(error);
  }

  render() {
    const { error } = this.state;
    const { f, children } = this.props;
    if (!error) return children;
    const stale = STALE_BUILD.test(String(error?.message));
    return (
      <div className="crash" role="alert">
        <div className="crash__card">
          <h2 className="font-display">{stale ? f.updateTitle : f.crashTitle}</h2>
          <p>{stale ? f.updateBody : f.crashBody}</p>
          <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
            {f.reload}
          </button>
        </div>
      </div>
    );
  }
}

/** Shows a message and a reload button instead of a blank page when a screen breaks. */
export function ErrorBoundary({ children }) {
  const { t } = useApp();
  return <Boundary f={t.flow}>{children}</Boundary>;
}

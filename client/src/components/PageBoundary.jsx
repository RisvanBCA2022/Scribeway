import T from 'prop-types';
import { Component } from 'react';
import { useLocation } from 'react-router-dom';

// Keeps the header, footer and a way forward on screen when a page cannot load or stops working.
class Boundary extends Component {
  state = { failed:false };
  static getDerivedStateFromError() { return { failed:true }; }
  componentDidUpdate(previous) {
    if (this.state.failed && previous.path !== this.props.path) this.setState({ failed:false });
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return <main id="main-content" tabIndex={-1} className="utility-page"><div role="alert"><h1>This page didn’t load</h1>
      <p>Check your connection, then try again.</p></div>
      <button type="button" className="solid-action" onClick={() => location.reload()}>Reload</button></main>;
  }
}

export default function PageBoundary({ children }) {
  return <Boundary path={useLocation().pathname}>{children}</Boundary>;
}

Boundary.propTypes = { path:T.string.isRequired, children:T.node };
PageBoundary.propTypes = { children:T.node };

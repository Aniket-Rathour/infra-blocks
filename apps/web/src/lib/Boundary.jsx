import { Component } from "react";

// Shows a fallback instead of crashing the page when a 3D scene cannot start
// (no WebGL, blocked GPU, and so on).
export default class Boundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.warn("3D scene unavailable:", error?.message || error);
  }

  render() {
    return this.state.failed ? this.props.fallback ?? null : this.props.children;
  }
}

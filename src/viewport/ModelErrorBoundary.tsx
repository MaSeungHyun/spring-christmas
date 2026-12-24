import { Component } from "react";
import type { ReactNode } from "react";

interface ModelErrorBoundaryProps {
  children: ReactNode;
}

/** 모델을 읽지 못해도 나머지 장면은 보이게 한다. 실패했다는 안내는 LoadingNotice가 띄운다. */
export default class ModelErrorBoundary extends Component<ModelErrorBoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

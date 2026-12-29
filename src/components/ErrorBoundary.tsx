import { Component, type ReactNode } from 'react'

interface Props {
  fallback: ReactNode
  onError?: (error: unknown) => void
  children: ReactNode
}

/** Catches render errors (for example a failed WebGL context) and shows a fallback. */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    console.warn('[portfolio] falling back after error:', error)
    this.props.onError?.(error)
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

import { Component, type ErrorInfo, type ReactNode } from 'react'
import { ErrorMessage } from './Feedback'

export class FavoritePlansBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Error al mostrar los planes favoritos:', error, info)
  }

  render() {
    if (this.state.failed) {
      return (
        <section className="data-section favorites-section" aria-label="Planes favoritos">
          <div className="list-heading"><h2>Planes favoritos</h2></div>
          <ErrorMessage message="No se pudieron mostrar los planes favoritos." />
          <button className="text-button" type="button" onClick={() => this.setState({ failed: false })}>
            Reintentar
          </button>
        </section>
      )
    }
    return this.props.children
  }
}

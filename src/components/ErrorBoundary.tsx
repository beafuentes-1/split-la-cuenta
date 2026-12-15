import { Component, type ErrorInfo, type ReactNode } from 'react'
import { CircleAlert, RotateCcw } from 'lucide-react'

type Props = { children: ReactNode }
type State = { hasError: boolean }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Uncaught UI error:', error, info.componentStack)
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="loading-screen error-boundary">
          <CircleAlert size={32} />
          <h1>Algo salió mal</h1>
          <p>Ocurrió un error inesperado al mostrar esta pantalla. Tus datos en la cuenta siguen seguros.</p>
          <button
            type="button"
            className="primary-button"
            onClick={() => {
              window.location.href = window.location.pathname
            }}
          >
            <RotateCcw size={16} />
            Recargar Split la Cuenta
          </button>
        </main>
      )
    }

    return this.props.children
  }
}

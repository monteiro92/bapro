import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Erro inesperado no aplicativo.',
    };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Saborô ErrorBoundary:', error, info);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-[#FFF6E3] flex items-center justify-center p-6">
          <div className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-xl border border-red-100 text-center space-y-3">
            <div className="text-3xl font-extrabold text-[#D92027]">
              Saborô<span className="text-[#FFB52E]">.</span>
            </div>
            <h1 className="text-base font-extrabold text-gray-900">
              Ops! Algo saiu do esperado
            </h1>
            <p className="text-xs text-gray-600 leading-relaxed">
              Não foi possível concluir a operação agora. Tente recarregar a página para continuar.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-2xl bg-[#D92027] text-white text-xs font-extrabold transition active:scale-95"
            >
              Recarregar Saborô
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

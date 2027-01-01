import React from "react";

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught an error:", error, errorInfo);

    // Auto-reload on dynamic import / chunk loading failure (e.g. after a new deployment)
    const errString = error?.toString() || "";
    if (
      errString.includes("Failed to fetch dynamically imported module") ||
      errString.includes("Importing a module script failed") ||
      errString.includes("Dynamically imported module")
    ) {
      const key = "chunk_reload_count";
      const count = parseInt(sessionStorage.getItem(key) || "0", 10);
      if (count < 2) {
        sessionStorage.setItem(key, String(count + 1));
        window.location.reload();
        return;
      }
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-lg border border-red-100 p-8 max-w-md w-full text-center space-y-4">
            <div className="w-12 h-12 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto text-xl font-bold">
              !
            </div>
            <h2 className="text-xl font-bold text-gray-900">Error al cargar la aplicación</h2>
            <p className="text-sm text-gray-500 text-left bg-gray-50 p-3 rounded-xl font-mono text-xs overflow-auto max-h-32 border">
              {this.state.error?.toString()}
            </p>
            <button
              onClick={() => {
                sessionStorage.clear();
                window.location.reload();
              }}
              className="w-full py-2.5 bg-purple-700 text-white rounded-xl text-sm font-bold hover:bg-purple-800 transition-colors shadow-sm"
            >
              Recargar Página
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;

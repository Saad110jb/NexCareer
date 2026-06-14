import React from "react";

class GlobalErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({ error, errorInfo });
    console.error("Uncaught error intercepted by GlobalErrorBoundary:", error, errorInfo);
  }

  handleReload = () => {
    window.location.href = "/";
  };

  render() {
    if (this.state.hasError) {
      return (
        <div style={styles.container}>
          <div style={styles.card}>
            <div style={styles.icon}>⚠️</div>
            <h1 style={styles.title}>Something went wrong</h1>
            <p style={styles.subtitle}>
              An unexpected error caused the application to crash. We've logged the issue.
            </p>
            {this.state.error && (
              <div style={styles.errorDetails}>
                <pre>{this.state.error.toString()}</pre>
              </div>
            )}
            <button style={styles.button} onClick={this.handleReload}>
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

const styles = {
  container: {
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f5f7fb",
    padding: "24px",
    fontFamily: "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif",
  },
  card: {
    backgroundColor: "#ffffff",
    border: "1px solid rgba(11, 18, 32, 0.1)",
    borderRadius: "24px",
    padding: "40px",
    maxWidth: "500px",
    width: "100%",
    boxShadow: "0 20px 40px rgba(11, 18, 32, 0.08)",
    textAlign: "center",
  },
  icon: {
    fontSize: "48px",
    marginBottom: "16px",
  },
  title: {
    margin: "0 0 12px",
    fontSize: "24px",
    fontWeight: "900",
    color: "#0b1220",
  },
  subtitle: {
    margin: "0 0 24px",
    color: "rgba(11, 18, 32, 0.6)",
    fontSize: "15px",
    lineHeight: "1.5",
  },
  errorDetails: {
    textAlign: "left",
    backgroundColor: "rgba(239, 68, 68, 0.08)",
    border: "1px solid rgba(239, 68, 68, 0.2)",
    borderRadius: "12px",
    padding: "16px",
    marginBottom: "24px",
    overflow: "auto",
    maxHeight: "150px",
    color: "#991b1b",
    fontSize: "12px",
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
  },
  button: {
    backgroundColor: "#2563eb",
    color: "#ffffff",
    border: "none",
    borderRadius: "12px",
    padding: "12px 24px",
    fontSize: "15px",
    fontWeight: "700",
    cursor: "pointer",
    transition: "transform 0.2s, box-shadow 0.2s",
    boxShadow: "0 10px 20px rgba(37, 99, 235, 0.2)",
  },
};

export default GlobalErrorBoundary;

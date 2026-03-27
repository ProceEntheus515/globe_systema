import React from 'react';

export default class GlobeErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, errorMessage: error?.message || 'Error desconocido' };
  }

  componentDidCatch(error, errorInfo) {
    console.error('GlobeErrorBoundary capturo un fallo del renderer 3D:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          color: '#ff6b6b',
          fontFamily: 'monospace',
          fontSize: '14px',
          textAlign: 'center',
          gap: '14px',
          padding: '20px'
        }}>
          <div style={{ color: '#ff0055', fontSize: '16px', fontWeight: 'bold' }}>
            RENDERER 3D NO DISPONIBLE
          </div>
          <div style={{ color: '#8bdacf', maxWidth: '420px' }}>
            El contexto WebGL no pudo inicializarse en este entorno.
            Prueba abriendo la app en Chrome o Firefox directamente.
          </div>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, errorMessage: '' })}
            style={{
              border: '1px solid rgba(0,255,200,0.35)',
              background: 'rgba(0,18,35,0.8)',
              color: '#9fffe9',
              fontFamily: 'monospace',
              fontSize: '12px',
              borderRadius: '4px',
              padding: '6px 14px',
              cursor: 'pointer'
            }}
          >
            Reintentar
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

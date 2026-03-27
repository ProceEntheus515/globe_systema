import React from 'react';

export default function ViewModeSwitch({ viewMode, onChange }) {
  const isMap2D = viewMode === 'map2d';

  return (
    <div className="view-mode-switch" role="radiogroup" aria-label="Modo de visualizacion">
      <button
        type="button"
        role="radio"
        aria-checked={!isMap2D}
        className={`view-mode-switch__option ${!isMap2D ? 'is-active' : ''}`}
        onClick={() => onChange('globe3d')}
      >
        3D
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={isMap2D}
        className={`view-mode-switch__option ${isMap2D ? 'is-active' : ''}`}
        onClick={() => onChange('map2d')}
      >
        2D
      </button>
    </div>
  );
}

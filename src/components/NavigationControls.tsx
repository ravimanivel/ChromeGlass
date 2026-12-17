import React from 'react';
import { ArrowLeft, ArrowRight, Home, RotateCw, X } from 'lucide-react';

interface NavigationControlsProps {
  canGoBack: boolean;
  canGoForward: boolean;
  isLoading: boolean;
  onBack: () => void;
  onForward: () => void;
  onReload: () => void;
  onStop: () => void;
  onHome: () => void;
}

export const NavigationControls: React.FC<NavigationControlsProps> = ({
  canGoBack,
  canGoForward,
  isLoading,
  onBack,
  onForward,
  onReload,
  onStop,
  onHome,
}) => {
  return (
    <div className="nav-controls">
      <button type="button" className="icon-btn" title="Back" disabled={!canGoBack} onClick={onBack}>
        <ArrowLeft size={15} />
      </button>
      <button type="button" className="icon-btn" title="Forward" disabled={!canGoForward} onClick={onForward}>
        <ArrowRight size={15} />
      </button>
      {isLoading ? (
        <button type="button" className="icon-btn" title="Stop loading" onClick={onStop}>
          <X size={15} />
        </button>
      ) : (
        <button type="button" className="icon-btn" title="Reload (Ctrl+R)" onClick={onReload}>
          <RotateCw size={14} />
        </button>
      )}
      <button type="button" className="icon-btn" title="Home" onClick={onHome}>
        <Home size={14} />
      </button>
    </div>
  );
};

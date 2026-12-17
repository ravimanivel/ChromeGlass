import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, X } from 'lucide-react';
import { PasswordPromptPayload } from '../../shared/types';

interface PasswordPromptProps {
  prompt: PasswordPromptPayload;
  onSave: (username: string, password: string) => void;
  onDismiss: () => void;
}

export const PasswordPrompt: React.FC<PasswordPromptProps> = ({
  prompt,
  onSave,
  onDismiss,
}) => {
  const [username, setUsername] = useState(prompt.username);
  const [password, setPassword] = useState(prompt.password);
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="drawer-backdrop" style={{ background: 'rgba(0,0,0,0.08)' }} onClick={onDismiss}>
      <div
        className="pwm-prompt-card glass-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="drawer-header">
          <div className="drawer-title" style={{ fontSize: 14 }}>
            <KeyRound size={15} style={{ color: 'var(--cg-accent)' }} />
            {prompt.isUpdate ? 'Update password?' : 'Save password?'}
          </div>
          <button type="button" className="icon-btn" onClick={onDismiss} title="Close">
            <X size={14} />
          </button>
        </div>

        <div style={{ fontSize: 12, color: 'var(--cg-text-secondary)' }}>
          {prompt.siteName}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <input
            type="text"
            className="cg-input"
            placeholder="Username or email"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              type={showPassword ? 'text' : 'password'}
              className="cg-input"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              className="icon-btn"
              title={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword((prev) => !prev)}
            >
              {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
          <button type="button" className="cg-btn" onClick={onDismiss}>
            Not now
          </button>
          <button
            type="button"
            className="cg-btn primary"
            disabled={!password}
            onClick={() => onSave(username, password)}
          >
            {prompt.isUpdate ? 'Update' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
};

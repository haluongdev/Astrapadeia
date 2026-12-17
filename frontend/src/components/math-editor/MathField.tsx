import React, { useEffect, useRef } from 'react';
import 'mathlive';
import { MathfieldElement } from 'mathlive';

let mathliveConfigured = false;

/**
 * Ensures MathLive uses the static bundled CSS fonts (`mathlive/static.css`)
 * rather than attempting runtime CDN font/sound fetches — guarantees offline &
 * cross-machine compatibility on fresh installs.
 */
function configureMathLiveOfflineSafe(): void {
  if (mathliveConfigured || typeof window === 'undefined') return;
  mathliveConfigured = true;
  try {
    const ctor = MathfieldElement as unknown as {
      fontsDirectory?: string | null;
      soundsDirectory?: string | null;
    };
    ctor.fontsDirectory = null;
    ctor.soundsDirectory = null;
  } catch {
    // Ignore if environment marks static accessors non-writable
  }
}

export interface MathFieldProps {
  value: string;
  onChange: (latex: string) => void;
  placeholder?: string;
  readOnly?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  onFocus?: () => void;
  onBlur?: () => void;
}

/**
 * Shared React 19 wrapper around MathLive `<math-field>` custom element.
 * - Uses refs for latest value & callback to prevent stale closures and duplicate listeners.
 * - Preserves focus and caret when React re-renders with identical LaTeX.
 */
export const MathField: React.FC<MathFieldProps> = ({
  value,
  onChange,
  placeholder,
  readOnly = false,
  disabled = false,
  ariaLabel = 'Trình nhập công thức trực quan',
  onFocus,
  onBlur,
}) => {
  const ref = useRef<MathfieldElement | null>(null);
  const latestValueRef = useRef(value);
  const latestOnChangeRef = useRef(onChange);
  const latestOnFocusRef = useRef(onFocus);
  const latestOnBlurRef = useRef(onBlur);

  latestValueRef.current = value;
  latestOnChangeRef.current = onChange;
  latestOnFocusRef.current = onFocus;
  latestOnBlurRef.current = onBlur;

  // One-time element configuration & event listener binding (cleaned up on unmount)
  useEffect(() => {
    configureMathLiveOfflineSafe();
    const field = ref.current;
    if (!field) return;

    field.smartFence = true;
    field.smartMode = true;

    const handleInput = () => {
      const next = field.value;
      if (next !== latestValueRef.current) {
        latestValueRef.current = next;
        latestOnChangeRef.current(next);
      }
    };
    const handleFocus = () => latestOnFocusRef.current?.();
    const handleBlur = () => latestOnBlurRef.current?.();

    field.addEventListener('input', handleInput);
    field.addEventListener('focus', handleFocus);
    field.addEventListener('blur', handleBlur);
    return () => {
      field.removeEventListener('input', handleInput);
      field.removeEventListener('focus', handleFocus);
      field.removeEventListener('blur', handleBlur);
    };
  }, []);

  // Synchronize controlled props without clobbering active typing
  useEffect(() => {
    const field = ref.current;
    if (!field) return;
    field.readOnly = readOnly || disabled;
    if (placeholder !== undefined) {
      field.setAttribute('placeholder', placeholder);
    }
    if (field.value !== value) {
      field.value = value;
    }
  }, [value, readOnly, disabled, placeholder]);

  return React.createElement('math-field', {
    ref,
    className: 'scholyx-math-field',
    'aria-label': ariaLabel,
    'aria-disabled': disabled ? 'true' : undefined,
  });
};

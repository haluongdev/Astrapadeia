import { useCallback, useRef, useState } from 'react';
import {
  captureTextSelection,
  detectFormulaAtSelection,
  insertLatexMarkdown,
  type MathMode,
  type TextEditableElement,
  type TextSelectionSnapshot,
} from '../../utils/math/mathInsertion';
import type { MathEditorConfirm } from './math-editor.types';

/**
 * Shared React hook connecting any `<textarea>` or `<input>` to the single `MathEditorDialog`.
 * Eliminates duplicated selection capture, formula detection, and caret restoration logic.
 */
export function useMathEditor() {
  const [open, setOpen] = useState(false);
  const [initialLatex, setInitialLatex] = useState('');
  const [initialMode, setInitialMode] = useState<MathMode>('inline');
  const [replaceRange, setReplaceRange] = useState<{ start: number; end: number } | undefined>();
  const snapshotRef = useRef<TextSelectionSnapshot | null>(null);
  const onApplyRef = useRef<((nextText: string) => void) | null>(null);

  const openForTextarea = useCallback(
    (textarea: TextEditableElement | null, onApply: (nextText: string) => void) => {
      if (!textarea) return;
      const snapshot = captureTextSelection(textarea);
      const detected = detectFormulaAtSelection(snapshot.text, snapshot.start, snapshot.end);
      snapshotRef.current = snapshot;
      onApplyRef.current = onApply;
      setInitialLatex(detected?.latex ?? '');
      setInitialMode(detected?.mode ?? 'inline');
      setReplaceRange(detected ? { start: detected.start, end: detected.end } : undefined);
      setOpen(true);
    },
    [],
  );

  const onCancel = useCallback(() => {
    setOpen(false);
  }, []);

  const onConfirm = useCallback(({ latex, mode, replaceRange: range }: MathEditorConfirm) => {
    const snapshot = snapshotRef.current;
    const apply = onApplyRef.current;
    if (!snapshot || !apply) {
      setOpen(false);
      return;
    }
    const start = range?.start ?? snapshot.start;
    const end = range?.end ?? snapshot.end;
    const result = insertLatexMarkdown(snapshot.text, start, end, latex, mode);
    apply(result.text);
    setOpen(false);
    window.requestAnimationFrame(() => {
      const el = snapshot.textarea;
      if (el.isConnected) {
        el.focus();
        el.setSelectionRange(result.selectionStart, result.selectionEnd);
      }
    });
  }, []);

  return {
    openForTextarea,
    dialogProps: {
      open,
      initialLatex,
      initialMode,
      replaceRange,
      onCancel,
      onConfirm,
    },
  };
}

import type { MathMode } from '../../utils/math/mathInsertion';

export type { MathMode };

export type MathEditorConfirm = {
  latex: string;
  mode: MathMode;
  replaceRange?: { start: number; end: number };
};

import type { MathfieldElement } from 'mathlive';

declare global {
  interface HTMLElementTagNameMap {
    'math-field': MathfieldElement;
  }
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOptionPermutation,
  getDisplayedOptionEntries,
  getDisplayLabelForOriginalIndex,
} from './examShuffleUtils';

test('buildOptionPermutation returns identity when shuffleEnabled is false', () => {
  assert.deepEqual(buildOptionPermutation(4, 'BL_1', 'Q_1', false), [0, 1, 2, 3]);
  assert.deepEqual(buildOptionPermutation(4, null, 'Q_1', true), [0, 1, 2, 3]);
});

test('buildOptionPermutation is deterministic per (attemptId, questionId) and is a valid bijection', () => {
  const p1 = buildOptionPermutation(4, 'BL_EXAM_01', 'Q_MATH_01', true);
  const p2 = buildOptionPermutation(4, 'BL_EXAM_01', 'Q_MATH_01', true);
  assert.deepEqual(p1, p2);
  assert.deepEqual([...p1].sort((a, b) => a - b), [0, 1, 2, 3]);

  // Across many attempts, permutation should actually shuffle (not always identity)
  let nonIdentityCount = 0;
  for (let i = 0; i < 20; i += 1) {
    const p = buildOptionPermutation(4, `BL_ATTEMPT_${i}`, 'Q_MATH_01', true);
    if (p.join(',') !== '0,1,2,3') nonIdentityCount += 1;
  }
  assert.ok(nonIdentityCount >= 10, 'Expected deterministic Fisher-Yates to shuffle across attempts');
});

test('getDisplayedOptionEntries and getDisplayLabelForOriginalIndex stay 100% consistent between taking and review', () => {
  const options = ['Nghiệm x = 1', 'Nghiệm x = 2', 'Nghiệm x = 3', 'Nghiệm x = 4'];
  const entries = getDisplayedOptionEntries(options, 'BL_EXAM_99', 'Q_100', true);

  assert.equal(entries.length, 4);
  for (const entry of entries) {
    // Displayed text always matches original option at originalIdx
    assert.equal(entry.text, options[entry.originalIdx]);
    // Reverse lookup from originalIdx returns the exact same display label shown to the student
    const label = getDisplayLabelForOriginalIndex(
      options.length,
      entry.originalIdx,
      'BL_EXAM_99',
      'Q_100',
      true,
    );
    assert.equal(label, entry.label);
  }
});

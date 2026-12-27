import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { isExamRelatedId } from './studentPhase3Helpers';

test('F-04 isExamRelatedId recognizes both DE_* and matrix-generated STRICT-* / STRICT_* exam codes', () => {
  assert.equal(isExamRelatedId('DE_TOAN_2026_01'), true);
  assert.equal(isExamRelatedId('STRICT-TOAN-2026-AB12'), true);
  assert.equal(isExamRelatedId('STRICT_VAT_LI_01'), true);
  assert.equal(isExamRelatedId('strict-hoa-99'), true);
  assert.equal(isExamRelatedId('CH_TOAN_01'), false);
  assert.equal(isExamRelatedId('BG_TOAN_01'), false);
  assert.equal(isExamRelatedId(''), false);
});

test('Batch 2 static regression guards: F-04 inbox, F-08 no CMT_LOCAL, F-11 question default, F-12 timestamp, F-14 5-way usedCount', () => {
  const feedbackModalSrc = readFileSync(resolve(process.cwd(), 'src/components/FeedbackModal.tsx'), 'utf8');
  assert.match(feedbackModalSrc, /feedbackApi\.list\(\)/, 'FeedbackModal must load full history from GET /api/feedback');
  assert.match(feedbackModalSrc, /Lịch sử &amp; Phản hồi/, 'FeedbackModal must expose student feedback history tab');

  const workspaceSrc = readFileSync(
    resolve(process.cwd(), 'src/components/learning/LessonStudyWorkspace.tsx'),
    'utf8',
  );
  assert.doesNotMatch(workspaceSrc, /CMT_LOCAL_/, 'LessonStudyWorkspace must never fabricate fake CMT_LOCAL_* comments');

  const gradingPanelSrc = readFileSync(
    resolve(process.cwd(), 'src/components/admin/QtndGradingPanel.tsx'),
    'utf8',
  );
  assert.match(
    gradingPanelSrc,
    /useState<'total' \| 'question'>\('question'\)/,
    'QtndGradingPanel must default to per-question regrading mode',
  );
  assert.match(gradingPanelSrc, /propositionBreakdown/, 'QtndGradingPanel must send propositionBreakdown for p2_tf4');
  assert.match(
    gradingPanelSrc,
    /getDisplayLabelForOriginalIndex/,
    'QtndGradingPanel inspector must show student shuffled option labels',
  );

  const kpPanelSrc = readFileSync(
    resolve(process.cwd(), 'src/components/admin/KeyPointsManagerPanel.tsx'),
    'utf8',
  );
  assert.doesNotMatch(
    kpPanelSrc,
    /videoTimestampSec:\s*0/,
    'KeyPointsManagerPanel must not initialize new key points with fake videoTimestampSec: 0',
  );

  const cmsPanelSrc = readFileSync(resolve(process.cwd(), 'src/components/LessonCmsPanel.tsx'), 'utf8');
  assert.match(cmsPanelSrc, /og_image_count/, 'LessonCmsPanel usedCount must include og_image_count');
  assert.match(cmsPanelSrc, /key_point_count/, 'LessonCmsPanel usedCount must include key_point_count');
  assert.match(cmsPanelSrc, /question_count/, 'LessonCmsPanel usedCount must include question_count');
});

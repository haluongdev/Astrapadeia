import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPersonalMilestones,
  filterItemsByTargetSubjects,
  getTargetSubjectIds,
} from './comprehensiveReview';

test('Ôn tập tổng hợp chỉ hiển thị môn nằm trong mục tiêu tự chọn', () => {
  const subjects = [
    { id: 'toan', name: 'Toán Học' },
    { id: 'ly', name: 'Vật Lí' },
  ];

  const targets = getTargetSubjectIds(subjects, ['toan', 'anh']);
  assert.deepEqual(targets.map((item) => item.id), ['toan']);
});

test('Chuyên đề, câu hỏi và đề thi đều được lọc theo mã môn chuẩn hóa', () => {
  const topics = [
    { topic: 'Khảo sát hàm số', ma_mon: 'TOAN' },
    { topic: 'Dao động điều hòa', ma_mon: 'VAT_LI' },
  ];
  const questions = [
    { id: 'q1', ma_mon: 'TOAN' },
    { id: 'q2', ma_mon: 'TIENG_ANH' },
  ];
  const exams = [
    { id: 'e1', ma_mon: 'TOAN' },
    { id: 'e2', ma_mon: 'VAT_LI' },
  ];

  assert.deepEqual(
    filterItemsByTargetSubjects(topics, ['toan'], (item) => item.ma_mon).map((item) => item.topic),
    ['Khảo sát hàm số']
  );
  assert.deepEqual(
    filterItemsByTargetSubjects(questions, ['toan'], (item) => item.ma_mon).map((item) => item.id),
    ['q1']
  );
  assert.deepEqual(
    filterItemsByTargetSubjects(exams, ['toan'], (item) => item.ma_mon).map((item) => item.id),
    ['e1']
  );
});

test('Mốc kỳ thi được xây dựng theo ngày thi mục tiêu cá nhân', () => {
  const milestones = buildPersonalMilestones('2027-06-25', new Date('2026-01-01T00:00:00'));
  assert.equal(milestones.length, 4);
  assert.equal(milestones.at(-1)?.isGoal, true);
  assert.equal(milestones.at(-1)?.dateKey, '2027-06-25');
  assert.ok(milestones.some((item) => item.badge === 'Thi thử'));
});

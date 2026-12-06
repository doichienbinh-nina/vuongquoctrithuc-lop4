import React from 'react';
import {
  Lock,
  Lightbulb,
  CheckCircle2,
  XCircle,
  ClipboardCheck,
  Keyboard,
} from 'lucide-react';
import { Question, QuestionGradeResult } from '../../types/curriculum';

interface HintAndRubricDeckProps {
  question: Question;
  canUnlockHint: boolean;
  unlockedHintLevel: number; // 0, 1, 2, 3
  isChecked: boolean;
  gradeResult?: QuestionGradeResult;
  onUnlockNextHint: () => void;
}

export const HintAndRubricDeck: React.FC<HintAndRubricDeckProps> = ({
  question,
  canUnlockHint,
  unlockedHintLevel,
  isChecked,
  gradeResult,
  onUnlockNextHint,
}) => {
  const hintItems = [
    { level: 1, title: 'Bước 1: Định hướng & nhận diện', text: question.hints.step1 },
    { level: 2, title: 'Bước 2: Phương pháp & công thức', text: question.hints.step2 },
    { level: 3, title: 'Bước 3: Lời giải chi tiết', text: question.hints.step3 },
  ];

  return (
    <div className="space-y-5">
      {/* 1. 3-Step Locked Hint Engine */}
      <div className="game-surface rounded-2xl p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2 mb-3.5">
          <div className="flex items-center gap-2.5">
            {canUnlockHint ? (
              <Lightbulb className="w-5 h-5 text-amber-600" />
            ) : (
              <Lock className="w-5 h-5 text-slate-600" />
            )}
            <h3 className="font-display font-bold text-slate-900 text-lg">
              Hướng dẫn giải 3 bước
            </h3>
          </div>
          <span className="text-sm font-mono font-bold text-slate-700 tabular-nums">
            {unlockedHintLevel}/3
          </span>
        </div>

        {!canUnlockHint ? (
          <div className="rounded-xl bg-slate-50 border border-slate-300 p-4 text-sm sm:text-base text-slate-700 leading-relaxed">
            <p className="font-bold text-slate-900 mb-1">
              Gợi ý đang tạm khóa
            </p>
            <p>
              Con hãy thử chọn hoặc nhập câu trả lời trước để rèn tư duy độc lập. Sau khi bắt đầu làm bài, hệ thống sẽ mở khóa từng bước gợi ý!
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {hintItems.map((h) => {
              const isRevealed = unlockedHintLevel >= h.level;
              if (!isRevealed) return null;
              return (
                <div
                  key={h.level}
                  className="rounded-xl bg-amber-50 border border-amber-300 p-4 text-sm sm:text-base text-slate-900 leading-relaxed"
                >
                  <p className="font-bold text-amber-950 mb-1">{h.title}</p>
                  <p>{h.text}</p>
                </div>
              );
            })}

            {unlockedHintLevel < 3 ? (
              <button
                type="button"
                onClick={onUnlockNextHint}
                className="w-full min-h-[46px] py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm sm:text-base font-bold game-btn-amber cursor-pointer"
              >
                {unlockedHintLevel === 0
                  ? 'Mở gợi ý Bước 1 (Định hướng)'
                  : unlockedHintLevel === 1
                    ? 'Mở gợi ý Bước 2 (Phương pháp)'
                    : 'Mở gợi ý Bước 3 (Lời giải chi tiết)'}
              </button>
            ) : (
              <p className="text-sm font-medium text-slate-600 text-center">
                Đã hiển thị đầy đủ cả 3 bước hướng dẫn giải.
              </p>
            )}
          </div>
        )}
      </div>

      {/* 2. Per-Item Rubric & Grading Breakdown — CHỈ HIỂN THỊ SAU KHI NHẤN KIỂM TRA */}
      {isChecked && gradeResult && (
        <div className="game-surface rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2.5">
              <ClipboardCheck className="w-5 h-5 text-sky-700" />
              <h3 className="font-display font-bold text-slate-900 text-lg">
                Hướng dẫn chấm điểm
              </h3>
            </div>
            <span className="font-mono text-sm font-bold text-sky-800 tabular-nums">
              {gradeResult.earnedPoints}/{gradeResult.maxPoints} đ
            </span>
          </div>

          <p className="text-sm sm:text-base text-slate-800 leading-relaxed mb-3.5">
            {question.rubricGuide}
          </p>

          <div className="space-y-3 pt-3 border-t border-slate-200">
            {gradeResult.items.map((item) => (
              <div
                key={item.id}
                className={`rounded-xl p-3.5 border-2 text-sm ${
                  item.isCorrect
                    ? 'bg-emerald-50/80 border-emerald-300 text-emerald-950'
                    : 'bg-rose-50/80 border-rose-300 text-rose-950'
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-1.5">
                  <span className="font-bold flex items-center gap-1.5">
                    {item.isCorrect ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-700 shrink-0" />
                    )}
                    <span>{item.label}</span>
                  </span>
                  <span className="font-mono font-bold tabular-nums shrink-0">
                    {item.earned}/{item.max}đ
                  </span>
                </div>
                <p className="text-slate-800">
                  Bài làm: <span className="font-semibold">{item.userDisplay}</span>
                </p>
                {!item.isCorrect && (
                  <p className="text-emerald-900 mt-1">
                    Đáp án đúng: <span className="font-bold">{item.expectedDisplay}</span>
                  </p>
                )}
                {item.note && (
                  <p className="text-slate-700 mt-1 italic">{item.note}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Keyboard Shortcuts */}
      <div className="rounded-2xl border-2 border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex items-center gap-2 mb-3 text-slate-900">
          <Keyboard className="w-4 h-4 text-sky-700" />
          <span className="text-sm font-bold">Phím tắt bàn phím</span>
        </div>
        <div className="grid grid-cols-2 gap-2.5 text-sm text-slate-700">
          <div className="flex items-center justify-between gap-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            <span>Chọn nhanh</span>
            <kbd className="font-mono font-bold text-slate-900">1–4</kbd>
          </div>
          <div className="flex items-center justify-between gap-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            <span>Kiểm tra</span>
            <kbd className="font-mono font-bold text-slate-900">Enter</kbd>
          </div>
          <div className="flex items-center justify-between gap-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            <span>Chuyển câu</span>
            <kbd className="font-mono font-bold text-slate-900">← / →</kbd>
          </div>
          <div className="flex items-center justify-between gap-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            <span>Mở gợi ý</span>
            <kbd className="font-mono font-bold text-slate-900">H</kbd>
          </div>
        </div>
      </div>
    </div>
  );
};

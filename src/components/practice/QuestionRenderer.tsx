import React, { useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  GripVertical,
  RotateCcw,
} from 'lucide-react';
import {
  ConvenientCalcAnswer,
  DragDropAnswer,
  EssayAnswer,
  MultiPartChoiceAnswer,
  MultipleChoiceAnswer,
  Question,
  QuestionGradeResult,
  UserAnswer,
  VerticalMathAnswer,
  WordProblemAnswer,
} from '../../types/curriculum';
import { isFreeFormConvenientCalc } from '../../utils/gradingEngine';

interface QuestionRendererProps {
  question: Question;
  answer?: UserAnswer;
  optionOrder?: string[];
  isChecked: boolean;
  gradeResult?: QuestionGradeResult;
  onChangeAnswer: (next: UserAnswer) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export const QuestionRenderer: React.FC<QuestionRendererProps> = ({
  question,
  answer,
  optionOrder,
  isChecked,
  gradeResult,
  onChangeAnswer,
}) => {
  const [selectedDragItemId, setSelectedDragItemId] = useState<string | null>(null);

  // =========================================================================
  // 1. Multiple Choice (with shuffled option order support)
  // =========================================================================
  if (question.type === 'multiple_choice') {
    const selectedId =
      answer?.kind === 'multiple_choice' ? answer.selectedOptionId : '';
    const orderedOptions = optionOrder
      ? optionOrder
          .map((id) => question.options.find((o) => o.id === id))
          .filter((o): o is NonNullable<typeof o> => Boolean(o))
      : question.options;

    return (
      <div className="space-y-3.5">
        {orderedOptions.map((opt, idx) => {
          const isSelected = selectedId === opt.id;
          const isCorrectOption = opt.id === question.correctOptionId;

          let containerStyle =
            'bg-white border-slate-300 hover:border-sky-500 hover:bg-sky-50/60 text-slate-900';
          if (isChecked) {
            if (isCorrectOption) {
              containerStyle =
                'bg-emerald-50 border-emerald-600 text-emerald-950';
            } else if (isSelected && !isCorrectOption) {
              containerStyle = 'bg-rose-50 border-rose-500 text-rose-950';
            } else {
              containerStyle = 'bg-slate-50 border-slate-200 text-slate-600';
            }
          } else if (isSelected) {
            containerStyle = 'bg-sky-50 border-sky-600 text-sky-950 shadow-sm';
          }

          return (
            <button
              key={opt.id}
              type="button"
              disabled={isChecked}
              onClick={() =>
                onChangeAnswer({
                  kind: 'multiple_choice',
                  selectedOptionId: opt.id,
                } as MultipleChoiceAnswer)
              }
              className={`w-full min-h-[60px] px-4 sm:px-5 py-4 rounded-2xl border-2 text-left flex items-center gap-4 transition-all cursor-pointer disabled:cursor-default ${containerStyle}`}
            >
              <span
                className={`w-10 h-10 rounded-xl font-mono text-base font-bold flex items-center justify-center shrink-0 ${
                  isChecked && isCorrectOption
                    ? 'bg-emerald-600 text-white'
                    : isChecked && isSelected && !isCorrectOption
                      ? 'bg-rose-600 text-white'
                      : isSelected
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-100 text-slate-800 border border-slate-200'
                }`}
              >
                {OPTION_LETTERS[idx] ?? idx + 1}
              </span>
              <span className="flex-1 text-base sm:text-lg font-medium leading-relaxed">
                {opt.text}
              </span>
              {isChecked && isCorrectOption && (
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700 shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                  <span>Đúng</span>
                </span>
              )}
              {isChecked && isSelected && !isCorrectOption && (
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-rose-700 shrink-0">
                  <XCircle className="w-5 h-5" />
                  <span>Chưa đúng</span>
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  // =========================================================================
  // 2. Multi-Part True/False Statements
  // =========================================================================
  if (question.type === 'multi_part_choice') {
    const selections =
      answer?.kind === 'multi_part_choice' ? answer.selections : {};

    const handlePick = (stmtId: string, val: boolean) => {
      onChangeAnswer({
        kind: 'multi_part_choice',
        selections: { ...selections, [stmtId]: val },
      } as MultiPartChoiceAnswer);
    };

    return (
      <div className="space-y-3.5">
        {question.statements.map((stmt) => {
          const picked = selections[stmt.id];
          const isCorrect = picked === stmt.isTrue;
          return (
            <div
              key={stmt.id}
              className={`rounded-2xl border-2 p-4 sm:p-5 transition-colors ${
                isChecked
                  ? isCorrect
                    ? 'bg-emerald-50/80 border-emerald-400'
                    : 'bg-rose-50/80 border-rose-400'
                  : 'bg-white border-slate-300'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <p className="text-base sm:text-lg text-slate-900 leading-relaxed flex-1 font-medium">
                  <span className="font-mono font-bold text-sky-800 mr-2">
                    {stmt.label})
                  </span>
                  {stmt.text}
                </p>

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    disabled={isChecked}
                    onClick={() => handlePick(stmt.id, true)}
                    className={`min-w-[88px] min-h-[44px] px-4 py-2.5 rounded-xl border-2 text-sm sm:text-base font-bold transition-colors cursor-pointer disabled:cursor-default ${
                      picked === true
                        ? 'bg-sky-600 border-sky-700 text-white'
                        : 'bg-slate-50 border-slate-300 text-slate-800 hover:border-sky-500'
                    }`}
                  >
                    Đúng
                  </button>
                  <button
                    type="button"
                    disabled={isChecked}
                    onClick={() => handlePick(stmt.id, false)}
                    className={`min-w-[88px] min-h-[44px] px-4 py-2.5 rounded-xl border-2 text-sm sm:text-base font-bold transition-colors cursor-pointer disabled:cursor-default ${
                      picked === false
                        ? 'bg-sky-600 border-sky-700 text-white'
                        : 'bg-slate-50 border-slate-300 text-slate-800 hover:border-sky-500'
                    }`}
                  >
                    Sai
                  </button>
                </div>
              </div>

              {isChecked && (
                <div className="mt-3.5 pt-3 border-t border-slate-200 flex items-start gap-2.5 text-sm sm:text-base">
                  {isCorrect ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <div className="text-slate-800 leading-relaxed">
                    <span className="font-bold">
                      Đáp án: {stmt.isTrue ? 'Đúng' : 'Sai'} ({isCorrect ? `+${stmt.points}` : '0'}/{stmt.points} điểm)
                    </span>{' '}
                    — {stmt.explanation}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  // =========================================================================
  // 3. Vertical Math (Đặt tính rồi tính — chỉ hiển thị ô nhập nhanh kết quả)
  // =========================================================================
  if (question.type === 'vertical_math') {
    const current: VerticalMathAnswer =
      answer?.kind === 'vertical_math'
        ? answer
        : { kind: 'vertical_math', alignmentIndex: null, resultText: '' };

    return (
      <div className="space-y-5">
        <div className="rounded-2xl bg-sky-50/70 border-2 border-sky-200 p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-center gap-6 sm:gap-8">
          <div className="bg-white border-2 border-slate-300 rounded-2xl px-8 py-5 font-mono text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums tracking-wider min-w-[230px] text-right shadow-xs">
            <div>{question.operandA}</div>
            <div className="flex items-center justify-between gap-4 border-b-2 border-slate-900 pb-2">
              <span className="text-sky-700 font-extrabold">{question.operator}</span>
              <span>{question.operandB}</span>
            </div>
            <div className="pt-2 text-sky-800 min-h-[40px]">
              {current.resultText.trim() || '?'}
            </div>
          </div>

          <div className="w-full sm:max-w-xs space-y-2.5">
            <label
              htmlFor={`vm_res_${question.id}`}
              className="block text-base sm:text-lg font-bold text-slate-900"
            >
              Nhập nhanh kết quả:
            </label>
            <input
              id={`vm_res_${question.id}`}
              type="text"
              inputMode="decimal"
              disabled={isChecked}
              value={current.resultText}
              onChange={(e) =>
                onChangeAnswer({
                  kind: 'vertical_math',
                  alignmentIndex: null,
                  resultText: e.target.value,
                })
              }
              placeholder="Nhập kết quả..."
              className="w-full px-4 py-3.5 rounded-2xl border-2 border-slate-400 bg-white font-mono text-xl sm:text-2xl font-bold text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none disabled:bg-slate-100"
            />
          </div>
        </div>

        {/* Verified Vertical Working Steps after checking */}
        {isChecked && (
          <div className="rounded-2xl bg-slate-900 text-slate-50 p-5 font-mono text-base sm:text-lg leading-relaxed overflow-x-auto">
            <p className="text-sm font-sans font-bold text-sky-300 mb-2">
              Bài đặt tính mẫu:
            </p>
            <pre className="whitespace-pre">{question.verticalStepsDisplay.join('\n')}</pre>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // 4. Convenient Calculation / Unit Conversion & Sort-Round
  // =========================================================================
  if (question.type === 'convenient_calc') {
    const current: ConvenientCalcAnswer =
      answer?.kind === 'convenient_calc'
        ? answer
        : { kind: 'convenient_calc', stepValues: {}, freeText: '' };

    const isFreeForm = isFreeFormConvenientCalc(question);

    if (isFreeForm) {
      return (
        <div className="space-y-4">
          <div className="rounded-2xl bg-sky-50 border-2 border-sky-300 px-5 py-5 text-center">
            <p className="text-sm font-bold text-sky-800 mb-1.5">Biểu thức cần tính</p>
            <p className="font-mono text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
              {question.expression}
            </p>
          </div>

          <div className="space-y-2">
            <label
              htmlFor={`cc_free_${question.id}`}
              className="block text-base font-bold text-slate-900"
            >
              Khung làm bài của con:
            </label>
            <textarea
              id={`cc_free_${question.id}`}
              rows={5}
              disabled={isChecked}
              value={current.freeText ?? ''}
              onChange={(e) =>
                onChangeAnswer({
                  kind: 'convenient_calc',
                  stepValues: current.stepValues,
                  freeText: e.target.value,
                })
              }
              placeholder="Trình bày cách làm và kết quả vào đây..."
              className="w-full rounded-2xl border-2 border-slate-400 bg-white px-4 py-3.5 font-mono text-base sm:text-lg leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none disabled:bg-slate-100 resize-y"
            />
          </div>

          {isChecked && (
            <div className="rounded-2xl bg-emerald-50 border-2 border-emerald-300 p-4 sm:p-5 space-y-2">
              <p className="text-sm sm:text-base font-bold text-emerald-900">
                Bài giải tham khảo:
              </p>
              <div className="font-mono text-base sm:text-lg font-semibold text-emerald-950 space-y-1">
                <div>{question.expression}</div>
                {question.steps.map((st) => (
                  <div key={st.id}>= {st.displayAnswer}</div>
                ))}
              </div>
            </div>
          )}
        </div>
      );
    }

    // Multi-part fill-in items (Ý a / Ý b: đổi đơn vị đo, sắp xếp & làm tròn)
    const updateStep = (stepId: string, val: string) => {
      onChangeAnswer({
        kind: 'convenient_calc',
        stepValues: { ...current.stepValues, [stepId]: val },
        freeText: current.freeText,
      });
    };

    return (
      <div className="space-y-4">
        <div className="rounded-2xl bg-sky-50 border-2 border-sky-300 px-5 py-4 text-center">
          <p className="font-mono text-lg sm:text-xl font-bold text-slate-900 tabular-nums leading-relaxed">
            {question.expression}
          </p>
        </div>

        <div className="space-y-3.5">
          {question.steps.map((step) => {
            const val = current.stepValues[step.id] ?? '';
            const gradedItem = gradeResult?.items.find((it) => it.id === step.id);
            return (
              <div
                key={step.id}
                className={`rounded-2xl border-2 p-4 sm:p-5 ${
                  isChecked
                    ? gradedItem?.isCorrect
                      ? 'bg-emerald-50/80 border-emerald-400'
                      : 'bg-rose-50/80 border-rose-400'
                    : 'bg-white border-slate-300'
                }`}
              >
                <label
                  htmlFor={`cc_${step.id}`}
                  className="block text-base font-bold text-slate-900 mb-2.5"
                >
                  {step.label}
                </label>
                <input
                  id={`cc_${step.id}`}
                  type="text"
                  disabled={isChecked}
                  value={val}
                  onChange={(e) => updateStep(step.id, e.target.value)}
                  placeholder={step.placeholder}
                  className="w-full px-4 py-3 rounded-xl border-2 border-slate-400 bg-white font-mono text-base sm:text-lg font-semibold text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none disabled:bg-slate-100"
                />
                {isChecked && gradedItem && (
                  <p className="mt-2.5 text-sm sm:text-base font-medium text-slate-800">
                    Đáp án chuẩn:{' '}
                    <span className="font-mono font-bold text-emerald-800">
                      {step.displayAnswer}
                    </span>
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 5. Drag & Drop (Desktop Drag + Mobile/Tablet Tap-to-Place)
  // =========================================================================
  if (question.type === 'drag_drop') {
    const current: DragDropAnswer =
      answer?.kind === 'drag_drop'
        ? answer
        : { kind: 'drag_drop', placements: {} };

    const placeItemInZone = (itemId: string, zoneId: string) => {
      if (isChecked) return;
      onChangeAnswer({
        kind: 'drag_drop',
        placements: { ...current.placements, [itemId]: zoneId },
      });
      setSelectedDragItemId(null);
    };

    const removeItemFromZone = (itemId: string) => {
      if (isChecked) return;
      const next = { ...current.placements };
      delete next[itemId];
      onChangeAnswer({ kind: 'drag_drop', placements: next });
    };

    const unplacedItems = question.items.filter(
      (item) => !current.placements[item.id],
    );

    return (
      <div className="space-y-5">
        <p className="text-base text-slate-700 font-medium">{question.instruction}</p>

        {/* Source Bank */}
        <div className="rounded-2xl bg-slate-50 border-2 border-dashed border-slate-400 p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-bold text-slate-800">
              Kho thẻ cần phân loại ({unplacedItems.length}/{question.items.length})
            </span>
            {!isChecked && Object.keys(current.placements).length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onChangeAnswer({ kind: 'drag_drop', placements: {} });
                  setSelectedDragItemId(null);
                }}
                className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-700 hover:text-slate-950 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Xếp lại</span>
              </button>
            )}
          </div>

          {unplacedItems.length === 0 ? (
            <p className="text-sm text-emerald-800 font-semibold py-2">
              Tất cả thẻ đã được xếp vào các nhóm bên dưới.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2.5">
              {unplacedItems.map((item) => {
                const isSelected = selectedDragItemId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    draggable={!isChecked}
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', item.id);
                      setSelectedDragItemId(item.id);
                    }}
                    onClick={() =>
                      setSelectedDragItemId(isSelected ? null : item.id)
                    }
                    className={`min-h-[46px] px-4 py-2.5 rounded-xl border-2 text-base font-semibold flex items-center gap-2 transition-all cursor-grab active:cursor-grabbing ${
                      isSelected
                        ? 'bg-sky-600 border-sky-700 text-white shadow-sm'
                        : 'bg-white border-slate-300 text-slate-900 hover:border-sky-500'
                    }`}
                  >
                    <GripVertical className="w-4 h-4 opacity-60 shrink-0" />
                    <span className="text-left">{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Target Drop Zones */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {question.zones.map((zone) => {
            const placedHere = question.items.filter(
              (it) => current.placements[it.id] === zone.id,
            );
            return (
              <div
                key={zone.id}
                onDragOver={(e) => {
                  if (!isChecked) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const itemId = e.dataTransfer.getData('text/plain');
                  if (itemId) placeItemInZone(itemId, zone.id);
                }}
                onClick={() => {
                  if (!isChecked && selectedDragItemId) {
                    placeItemInZone(selectedDragItemId, zone.id);
                  }
                }}
                className={`rounded-2xl border-2 p-4 sm:p-5 min-h-[164px] transition-colors ${
                  selectedDragItemId && !isChecked
                    ? 'border-sky-500 bg-sky-50/60 cursor-pointer'
                    : 'border-slate-300 bg-white'
                }`}
              >
                <div className="mb-3">
                  <h4 className="font-display font-bold text-slate-900 text-lg">
                    {zone.label}
                  </h4>
                  {zone.description && (
                    <p className="text-sm text-slate-600 mt-0.5">{zone.description}</p>
                  )}
                </div>

                {placedHere.length === 0 ? (
                  <div className="py-5 text-center text-sm text-slate-500 border border-dashed border-slate-300 rounded-xl">
                    {selectedDragItemId
                      ? 'Bấm vào đây để đặt thẻ đang chọn'
                      : 'Kéo thẻ thả vào đây hoặc bấm chọn thẻ phía trên'}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {placedHere.map((item) => {
                      const isCorrectHere = zone.acceptedItemIds.includes(item.id);
                      return (
                        <div
                          key={item.id}
                          className={`px-3.5 py-2.5 rounded-xl border-2 text-base font-medium flex items-center justify-between gap-2 ${
                            isChecked
                              ? isCorrectHere
                                ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                                : 'bg-rose-50 border-rose-500 text-rose-950'
                              : 'bg-sky-50 border-sky-300 text-sky-950'
                          }`}
                        >
                          <span>{item.label}</span>
                          {!isChecked ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                removeItemFromZone(item.id);
                              }}
                              className="text-sm font-bold text-slate-600 hover:text-rose-700 shrink-0 cursor-pointer"
                            >
                              Bỏ ra
                            </button>
                          ) : isCorrectHere ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                          ) : (
                            <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 6. Word Problem (Toán có lời văn — khung trống để học sinh tự làm bài)
  // =========================================================================
  if (question.type === 'word_problem') {
    const current: WordProblemAnswer =
      answer?.kind === 'word_problem'
        ? answer
        : { kind: 'word_problem', steps: {}, finalAnswerText: '', freeText: '' };

    return (
      <div className="space-y-5">
        <div className="rounded-2xl bg-amber-50 border-2 border-amber-300 p-5 text-base sm:text-lg text-slate-900 leading-relaxed font-medium">
          {question.problemText}
        </div>

        <div className="space-y-2">
          <label
            htmlFor={`wp_free_${question.id}`}
            className="block text-base font-bold text-slate-900"
          >
            Bài giải của con:
          </label>
          <textarea
            id={`wp_free_${question.id}`}
            rows={7}
            disabled={isChecked}
            value={current.freeText ?? ''}
            onChange={(e) =>
              onChangeAnswer({
                kind: 'word_problem',
                steps: current.steps,
                finalAnswerText: current.finalAnswerText,
                freeText: e.target.value,
              })
            }
            placeholder="Trình bày lời giải, phép tính và đáp số vào khung này..."
            className="w-full rounded-2xl border-2 border-slate-400 bg-white px-4 py-3.5 text-base sm:text-lg leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none disabled:bg-slate-100 resize-y"
          />
        </div>

        {isChecked && (
          <div className="rounded-2xl bg-emerald-50 border-2 border-emerald-300 p-5 space-y-2.5">
            <p className="text-base font-bold text-emerald-900">
              Bài giải tham khảo:
            </p>
            <div className="space-y-2 text-base text-emerald-950 leading-relaxed">
              {question.steps.map((step) => (
                <div key={step.id}>
                  <p className="font-semibold">
                    {step.statementOptions[step.correctStatementIndex]}:
                  </p>
                  <p className="font-mono font-bold pl-4">
                    {step.displayExpression} = {step.displayResult} ({step.unit})
                  </p>
                </div>
              ))}
              <p className="font-bold pt-1">
                Đáp số: {question.displayFinalAnswer} {question.finalAnswerUnit}.
              </p>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // 7. Essay (Khung tự luận trống — chỉ hiện đáp án/hướng dẫn chấm sau khi kiểm tra)
  // =========================================================================
  const essayAns: EssayAnswer =
    answer?.kind === 'essay' ? answer : { kind: 'essay', text: '' };
  const wordCount = essayAns.text.trim()
    ? essayAns.text.trim().split(/\s+/).length
    : 0;

  return (
    <div className="space-y-4">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-sm sm:text-base">
          <label htmlFor={`essay_${question.id}`} className="font-bold text-slate-900">
            Bài làm của con:
          </label>
          <span
            className={`tabular-nums text-sm font-semibold ${
              wordCount >= question.minWords ? 'text-emerald-700' : 'text-slate-600'
            }`}
          >
            {wordCount} từ
          </span>
        </div>
        <textarea
          id={`essay_${question.id}`}
          rows={6}
          disabled={isChecked}
          value={essayAns.text}
          onChange={(e) =>
            onChangeAnswer({ kind: 'essay', text: e.target.value })
          }
          placeholder={question.placeholder}
          className="w-full rounded-2xl border-2 border-slate-400 bg-white px-4 py-3.5 text-base sm:text-lg leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none disabled:bg-slate-100 resize-y"
        />
      </div>

      {isChecked && (
        <div className="rounded-2xl bg-emerald-50 border-2 border-emerald-300 p-5 space-y-2">
          <p className="text-base font-bold text-emerald-900">
            Câu trả lời / Bài tham khảo:
          </p>
          <p className="text-base text-emerald-950 leading-relaxed whitespace-pre-line">
            {question.modelAnswer}
          </p>
        </div>
      )}
    </div>
  );
};

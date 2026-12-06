import {
  ConvenientCalcQuestion,
  Question,
  QuestionGradeResult,
  GradedRubricItem,
  UserAnswer,
} from '../types/curriculum';

/**
 * Normalize Vietnamese math expressions and decimal numbers:
 * - Removes spaces
 * - Unifies decimal comma/dot (',' -> '.')
 * - Unifies multiplication/division operators ('x', 'X', '*' -> '×'; '/', '÷' -> ':')
 * - Lowercases text
 */
export function normalizeMathText(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/,/g, '.')
    .replace(/[x*·]/g, '×')
    .replace(/[÷/]/g, ':')
    .replace(/–|—/g, '-');
}

export function normalizeVietnameseText(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .normalize('NFC')
    .replace(/[.,!?;:"'()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ');
}

export function stripVietnameseTones(input: string): string {
  return normalizeVietnameseText(input)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

function roundPoints(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Determines whether a convenient_calc question should render as a single
 * free-form blank essay workspace (e.g., "Tính bằng cách thuận tiện nhất",
 * "Tính giá trị biểu thức") versus independent sub-items ("Ý a)", "Ý b)").
 */
export function isFreeFormConvenientCalc(question: ConvenientCalcQuestion): boolean {
  return (
    /thuận tiện|giá trị của biểu thức/i.test(question.prompt) ||
    question.steps.some((s) => /^Bước\s*\d+/i.test(s.label))
  );
}

/**
 * Fisher-Yates shuffle returning a new array of IDs
 */
export function shuffleIds(ids: string[]): string[] {
  const copy = [...ids];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Determines whether the learner has meaningfully attempted a question
 * (Used to unlock the 3-step hint mechanism!)
 */
export function hasAttemptedQuestion(question: Question, answer?: UserAnswer): boolean {
  if (!answer) return false;
  switch (question.type) {
    case 'multiple_choice':
      return answer.kind === 'multiple_choice' && answer.selectedOptionId.length > 0;
    case 'multi_part_choice':
      return (
        answer.kind === 'multi_part_choice' &&
        Object.keys(answer.selections).length > 0
      );
    case 'vertical_math':
      return answer.kind === 'vertical_math' && answer.resultText.trim().length > 0;
    case 'convenient_calc':
      return (
        answer.kind === 'convenient_calc' &&
        ((answer.freeText?.trim().length ?? 0) > 0 ||
          Object.values(answer.stepValues).some((v) => v.trim().length > 0))
      );
    case 'drag_drop':
      return (
        answer.kind === 'drag_drop' && Object.keys(answer.placements).length > 0
      );
    case 'word_problem':
      return (
        answer.kind === 'word_problem' &&
        ((answer.freeText?.trim().length ?? 0) > 0 ||
          answer.finalAnswerText.trim().length > 0 ||
          Object.values(answer.steps).some(
            (s) =>
              s.statementIndex !== null ||
              s.expressionText.trim().length > 0 ||
              s.resultText.trim().length > 0,
          ))
      );
    case 'essay':
      return answer.kind === 'essay' && answer.text.trim().length >= 8;
  }
}

function stripIntegerThousandsSeparators(input: string): string {
  const compact = input.trim().replace(/\s+/g, '');
  if (/^\d{1,3}([.,]\d{3})+$/.test(compact)) {
    return compact.replace(/[.,]/g, '');
  }
  return compact;
}

export function matchesMathAnswer(userValue: string, accepted: string[]): boolean {
  const normalizedUser = normalizeMathText(userValue);
  if (!normalizedUser) return false;
  const userIntCandidate = stripIntegerThousandsSeparators(userValue);
  return accepted.some((acc) => {
    const normAcc = normalizeMathText(acc);
    if (normAcc === normalizedUser) return true;
    // Also accept 387.789 or 387,789 when expected answer is pure integer 387789
    if (/^\d{4,}$/.test(normAcc) && userIntCandidate === normAcc) {
      return true;
    }
    return false;
  });
}

/**
 * Extracts normalized numeric strings from a free-form solution text
 * (supporting thousands separators like "1 250", "1.250", "1,250" as well as plain numbers).
 */
function extractNumbersFromFreeText(text: string): Set<string> {
  const found = new Set<string>();
  // Match formatted thousands integers like 1 250 or 378.881 or 1,250
  const groupedMatches = text.match(/\b\d{1,3}(?:[\s.,]\d{3})+\b/g) ?? [];
  for (const m of groupedMatches) {
    found.add(m.replace(/[\s.,]/g, ''));
  }
  // Match plain integers & decimals
  const plainMatches = text.match(/\b\d+(?:[.,]\d+)?\b/g) ?? [];
  for (const m of plainMatches) {
    found.add(m.replace(',', '.'));
  }
  return found;
}

/**
 * Checks whether a free-form math workspace text contains any of the accepted
 * expressions or numeric answers.
 */
function freeTextContainsMath(freeText: string, accepted: string[]): boolean {
  const trimmed = freeText.trim();
  if (!trimmed) return false;

  const compactText = normalizeMathText(trimmed);
  const compactNoThousands = compactText.replace(
    /(^|[^0-9])(\d{1,3}(?:\.\d{3})+)(?=[^0-9]|$)/g,
    (_full, prefix: string, num: string) => prefix + num.replace(/\./g, ''),
  );
  const numbersInText = extractNumbersFromFreeText(trimmed);

  // Also check each line / '=' segment individually
  const segments = trimmed
    .split(/[\n;=]+/)
    .map((seg) => seg.trim())
    .filter(Boolean);

  for (const acc of accepted) {
    const normAcc = normalizeMathText(acc);
    if (!normAcc) continue;

    // Pure number match: check standalone extracted number tokens so "4" doesn't match "24"
    if (/^\d+(?:\.\d+)?$/.test(normAcc)) {
      if (numbersInText.has(normAcc)) return true;
      continue;
    }

    // Expression match (e.g., "125×(7+3)", "6×4", "24-4")
    if (compactText.includes(normAcc) || compactNoThousands.includes(normAcc)) {
      return true;
    }

    // Segment exact match
    if (segments.some((seg) => matchesMathAnswer(seg, [acc]))) {
      return true;
    }
  }

  return false;
}

/**
 * Grade any interactive question with full per-item rubric breakdown
 */
export function gradeQuestion(
  question: Question,
  answer?: UserAnswer,
): QuestionGradeResult {
  const items: GradedRubricItem[] = [];

  switch (question.type) {
    case 'multiple_choice': {
      const selectedId =
        answer?.kind === 'multiple_choice' ? answer.selectedOptionId : '';
      const selectedOpt = question.options.find((o) => o.id === selectedId);
      const correctOpt = question.options.find(
        (o) => o.id === question.correctOptionId,
      );
      const isCorrect = selectedId === question.correctOptionId;
      items.push({
        id: 'mc_choice',
        label: 'Chọn đáp án đúng',
        earned: isCorrect ? question.points : 0,
        max: question.points,
        isCorrect,
        userDisplay: selectedOpt ? selectedOpt.text : 'Chưa chọn đáp án',
        expectedDisplay: correctOpt ? correctOpt.text : '',
        note: question.explanation,
      });
      break;
    }

    case 'multi_part_choice': {
      const selections =
        answer?.kind === 'multi_part_choice' ? answer.selections : {};
      for (const stmt of question.statements) {
        const picked = selections[stmt.id];
        const isCorrect = picked === stmt.isTrue;
        items.push({
          id: stmt.id,
          label: `Ý ${stmt.label}: ${stmt.text}`,
          earned: isCorrect ? stmt.points : 0,
          max: stmt.points,
          isCorrect,
          userDisplay:
            picked === undefined ? 'Chưa chọn' : picked ? 'Đúng' : 'Sai',
          expectedDisplay: stmt.isTrue ? 'Đúng' : 'Sai',
          note: stmt.explanation,
        });
      }
      break;
    }

    case 'vertical_math': {
      const ans = answer?.kind === 'vertical_math' ? answer : undefined;
      const resultCorrect = matchesMathAnswer(
        ans?.resultText ?? '',
        question.finalResult.acceptedAnswers,
      );
      items.push({
        id: 'result',
        label: `Kết quả phép tính ${question.operandA} ${question.operator} ${question.operandB}`,
        earned: resultCorrect ? question.points : 0,
        max: question.points,
        isCorrect: resultCorrect,
        userDisplay: ans?.resultText.trim()
          ? ans.resultText.trim()
          : 'Chưa nhập kết quả',
        expectedDisplay: question.finalResult.displayAnswer,
      });
      break;
    }

    case 'convenient_calc': {
      const ans = answer?.kind === 'convenient_calc' ? answer : undefined;
      const useFreeForm =
        isFreeFormConvenientCalc(question) &&
        (ans?.freeText !== undefined ||
          !ans ||
          Object.values(ans.stepValues).every((v) => !v.trim()));

      if (useFreeForm) {
        const rawText = ans?.freeText?.trim() ?? '';
        const stepMatches = question.steps.map((step) =>
          freeTextContainsMath(rawText, step.acceptedAnswers),
        );

        // Also accept valid equivalent intermediate grouping when final answer is right
        // e.g., "(7 + 3) × 125" or "125 × 10 = 1 250"
        const hasAnyEquation = /=/.test(rawText) && rawText.length >= 6;
        const finalStepIdx = question.steps.length - 1;
        const finalMatched = finalStepIdx >= 0 ? stepMatches[finalStepIdx] : false;

        question.steps.forEach((step, idx) => {
          const isMatched =
            stepMatches[idx] ||
            (idx < finalStepIdx && finalMatched && hasAnyEquation && /[×x*+()\-:]/.test(rawText));

          items.push({
            id: step.id,
            label: step.label,
            earned: isMatched ? step.points : 0,
            max: step.points,
            isCorrect: isMatched,
            userDisplay: rawText
              ? isMatched
                ? 'Đã trình bày đúng trong bài làm'
                : 'Chưa thấy bước / kết quả khớp đáp án chuẩn'
              : 'Chưa làm bài',
            expectedDisplay: step.displayAnswer,
          });
        });
      } else {
        const stepValues = ans?.stepValues ?? {};
        for (const step of question.steps) {
          const userVal = stepValues[step.id] ?? '';
          const isCorrect = matchesMathAnswer(userVal, step.acceptedAnswers);
          items.push({
            id: step.id,
            label: step.label,
            earned: isCorrect ? step.points : 0,
            max: step.points,
            isCorrect,
            userDisplay: userVal.trim() || 'Chưa điền ý này',
            expectedDisplay: step.displayAnswer,
          });
        }
      }
      break;
    }

    case 'drag_drop': {
      const placements =
        answer?.kind === 'drag_drop' ? answer.placements : {};
      for (const zone of question.zones) {
        for (const expectedItemId of zone.acceptedItemIds) {
          const itemObj = question.items.find((it) => it.id === expectedItemId);
          const placedZoneId = placements[expectedItemId];
          const placedZone = question.zones.find((z) => z.id === placedZoneId);
          const isCorrect = placedZoneId === zone.id;
          items.push({
            id: `${zone.id}_${expectedItemId}`,
            label: `Thẻ "${itemObj?.label ?? expectedItemId}"`,
            earned: isCorrect ? zone.pointsPerItem : 0,
            max: zone.pointsPerItem,
            isCorrect,
            userDisplay: placedZone ? placedZone.label : 'Chưa đặt vào nhóm',
            expectedDisplay: zone.label,
          });
        }
      }
      break;
    }

    case 'word_problem': {
      const ans = answer?.kind === 'word_problem' ? answer : undefined;
      const hasLegacyStructured =
        ans &&
        !ans.freeText?.trim() &&
        (ans.finalAnswerText.trim().length > 0 ||
          Object.values(ans.steps).some(
            (s) =>
              s.statementIndex !== null ||
              s.expressionText.trim().length > 0 ||
              s.resultText.trim().length > 0,
          ));

      if (!hasLegacyStructured) {
        const rawText = ans?.freeText?.trim() ?? '';
        for (const step of question.steps) {
          const stepMax = roundPoints(step.statementPoints + step.calculationPoints);
          const exprOk = freeTextContainsMath(rawText, step.acceptedExpressions);
          const resOk = freeTextContainsMath(rawText, step.acceptedResults);
          const bothOk = exprOk && resOk;
          const partialOk = !bothOk && (exprOk || resOk);
          const earned = bothOk
            ? stepMax
            : partialOk
              ? roundPoints(stepMax / 2)
              : 0;

          items.push({
            id: `${step.id}_free`,
            label: `${step.stepTitle}: ${step.statementOptions[step.correctStatementIndex]}`,
            earned,
            max: stepMax,
            isCorrect: bothOk,
            userDisplay: rawText
              ? bothOk
                ? 'Đã nêu đúng phép tính và kết quả'
                : partialOk
                  ? exprOk
                    ? 'Đúng phép tính, cần kiểm tra lại kết quả'
                    : 'Đúng kết quả, cần ghi rõ phép tính'
                  : 'Chưa có phép tính / kết quả của bước này'
              : 'Chưa làm bài',
            expectedDisplay: `${step.displayExpression} = ${step.displayResult} (${step.unit})`,
          });
        }

        const finalOk = freeTextContainsMath(rawText, question.acceptedFinalAnswers);
        items.push({
          id: 'final_answer',
          label: question.finalAnswerLabel,
          earned: finalOk ? question.finalAnswerPoints : 0,
          max: question.finalAnswerPoints,
          isCorrect: finalOk,
          userDisplay: rawText
            ? finalOk
              ? 'Đã ghi đúng đáp số'
              : 'Chưa thấy đáp số chính xác trong bài làm'
            : 'Chưa ghi đáp số',
          expectedDisplay: `${question.displayFinalAnswer} ${question.finalAnswerUnit}`,
        });
      } else {
        for (const step of question.steps) {
          const stepAns = ans?.steps[step.id];
          const stmtCorrect =
            stepAns?.statementIndex === step.correctStatementIndex;
          items.push({
            id: `${step.id}_stmt`,
            label: `${step.stepTitle} — Lời giải`,
            earned: stmtCorrect ? step.statementPoints : 0,
            max: step.statementPoints,
            isCorrect: stmtCorrect,
            userDisplay:
              stepAns && stepAns.statementIndex !== null
                ? step.statementOptions[stepAns.statementIndex] ?? 'Chưa chọn'
                : 'Chưa chọn lời giải',
            expectedDisplay: step.statementOptions[step.correctStatementIndex],
          });

          const exprOk = matchesMathAnswer(
            stepAns?.expressionText ?? '',
            step.acceptedExpressions,
          );
          const resOk = matchesMathAnswer(
            stepAns?.resultText ?? '',
            step.acceptedResults,
          );
          const bothOk = exprOk && resOk;
          const partialOk = !bothOk && (exprOk || resOk);
          const calcEarned = bothOk
            ? step.calculationPoints
            : partialOk
              ? roundPoints(step.calculationPoints / 2)
              : 0;

          items.push({
            id: `${step.id}_calc`,
            label: `${step.stepTitle} — Phép tính và kết quả`,
            earned: calcEarned,
            max: step.calculationPoints,
            isCorrect: bothOk,
            userDisplay:
              stepAns?.expressionText.trim() || stepAns?.resultText.trim()
                ? `${stepAns?.expressionText.trim() || '?'} = ${stepAns?.resultText.trim() || '?'} (${step.unit})`
                : 'Chưa nhập phép tính',
            expectedDisplay: `${step.displayExpression} = ${step.displayResult} (${step.unit})`,
          });
        }

        const finalOk = matchesMathAnswer(
          ans?.finalAnswerText ?? '',
          question.acceptedFinalAnswers,
        );
        items.push({
          id: 'final_answer',
          label: question.finalAnswerLabel,
          earned: finalOk ? question.finalAnswerPoints : 0,
          max: question.finalAnswerPoints,
          isCorrect: finalOk,
          userDisplay: ans?.finalAnswerText.trim()
            ? `${ans.finalAnswerText.trim()} ${question.finalAnswerUnit}`
            : 'Chưa ghi đáp số',
          expectedDisplay: `${question.displayFinalAnswer} ${question.finalAnswerUnit}`,
        });
      }
      break;
    }

    case 'essay': {
      const rawText = answer?.kind === 'essay' ? answer.text : '';
      const normWithTones = normalizeVietnameseText(rawText);
      const normNoTones = stripVietnameseTones(rawText);

      for (const crit of question.criteria) {
        let matchedCount = 0;
        for (const kw of crit.keywords) {
          const kwWithTones = normalizeVietnameseText(kw);
          const kwNoTones = stripVietnameseTones(kw);
          if (
            normWithTones.includes(kwWithTones) ||
            normNoTones.includes(kwNoTones)
          ) {
            matchedCount += 1;
          }
        }
        const isCorrect = matchedCount >= crit.minMatches;
        items.push({
          id: crit.id,
          label: crit.label,
          earned: isCorrect ? crit.points : 0,
          max: crit.points,
          isCorrect,
          userDisplay: rawText.trim()
            ? isCorrect
              ? 'Đã nêu đúng ý trọng tâm'
              : 'Chưa đủ từ khóa / ý chính của tiêu chí này'
            : 'Chưa viết câu trả lời',
          expectedDisplay: crit.sampleDetail,
        });
      }
      break;
    }
  }

  const earnedPoints = roundPoints(
    items.reduce((sum, item) => sum + item.earned, 0),
  );
  const maxPoints = roundPoints(
    items.reduce((sum, item) => sum + item.max, 0) || question.points,
  );

  let status: 'correct' | 'partial' | 'wrong' = 'wrong';
  if (earnedPoints >= maxPoints && maxPoints > 0) {
    status = 'correct';
  } else if (earnedPoints > 0) {
    status = 'partial';
  }

  const summaryFeedback =
    status === 'correct'
      ? 'Xuất sắc! Con đã đạt điểm tối đa cho câu hỏi này.'
      : status === 'partial'
        ? `Rất cố gắng! Con đạt ${earnedPoints}/${maxPoints} điểm. Hãy xem hướng dẫn chấm điểm chi tiết nhé.`
        : 'Chưa chính xác. Con hãy xem hướng dẫn chấm điểm và lời giải 3 bước nhé.';

  return {
    questionId: question.id,
    earnedPoints,
    maxPoints,
    status,
    items,
    summaryFeedback,
  };
}

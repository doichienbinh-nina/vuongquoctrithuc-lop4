import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import {
  EssayQuestion,
  ExamMeta,
  LessonMeta,
  MultiPartChoiceQuestion,
  MultipleChoiceQuestion,
  Question,
  SubjectId,
  SubjectMeta,
  TopicMeta,
} from '../types/curriculum';

// Configure local bundled PDF.js worker (zero external CDN dependency)
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export const TEMPLATE_START_MARKER = '=== BẮT ĐẦU DANH SÁCH CÂU HỎI ===';

export interface ParsedImportResult {
  questions: Question[];
  warnings: string[];
}

function normalizeSearchKey(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizePrompt(raw: string): string {
  return raw
    .replace(/^\s*(?:Câu|Bài)\s*\d+\s*[:.)\-–—]?\s*/i, '')
    .replace(/^\s*Hỏi\s*[:.\-–—]?\s*/i, '')
    .replace(/^\s*[:;.\-–—]+\s*/, '')
    .replace(/\s*\(Mã đề[^)]*\)/gi, '')
    .replace(/TH Võ Văn Tần|GDPT 2018|Ma trận 10 điểm|Đề chính thức HKI|Đề thi chính thức/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchByIdOrTitle<T extends { id: string; title: string }>(
  rawValue: string,
  list: T[],
): T | undefined {
  const trimmed = rawValue.trim();
  if (!trimmed) return undefined;
  const exactId = list.find((item) => item.id.toLowerCase() === trimmed.toLowerCase());
  if (exactId) return exactId;

  const norm = normalizeSearchKey(trimmed);
  if (!norm) return undefined;
  const exactTitle = list.find((item) => normalizeSearchKey(item.title) === norm);
  if (exactTitle) return exactTitle;

  return list.find((item) => {
    const tNorm = normalizeSearchKey(item.title);
    return tNorm.includes(norm) || norm.includes(tNorm);
  });
}

/**
 * Extracts readable plain text from .docx (Word), .pdf (PDF), or .txt/.md files in the browser.
 */
export async function extractTextFromUploadedFile(
  file: File,
): Promise<{ text: string; formatLabel: string }> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.docx')) {
    const arrayBuffer = await file.arrayBuffer();
    const res = await mammoth.extractRawText({ arrayBuffer });
    return {
      text: (res.value || '').replace(/\r\n/g, '\n').trim(),
      formatLabel: 'Word (.docx)',
    };
  }

  if (lower.endsWith('.doc')) {
    throw new Error(
      'Định dạng Word cũ (.doc) chưa hỗ trợ đọc trực tiếp trên trình duyệt. Vui lòng mở bằng Microsoft Word và chọn Lưu dưới dạng .docx hoặc .pdf, hoặc tải tệp mẫu .docx ở trên.',
    );
  }

  if (lower.endsWith('.pdf')) {
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
    const pdf = await loadingTask.promise;
    const pageTexts: string[] = [];

    for (let p = 1; p <= pdf.numPages; p += 1) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      const linesByY: { y: number; items: { x: number; str: string }[] }[] = [];

      for (const rawItem of content.items) {
        if (!('str' in rawItem) || typeof rawItem.str !== 'string') continue;
        const text = rawItem.str;
        if (!text.trim()) continue;
        const transform = Array.isArray(rawItem.transform) ? rawItem.transform : [1, 0, 0, 1, 0, 0];
        const x = Number(transform[4] ?? 0);
        const y = Number(transform[5] ?? 0);

        let targetLine = linesByY.find((line) => Math.abs(line.y - y) <= 4);
        if (!targetLine) {
          targetLine = { y, items: [] };
          linesByY.push(targetLine);
        }
        targetLine.items.push({ x, str: text });
      }

      linesByY.sort((a, b) => b.y - a.y);
      const pageLines = linesByY.map((line) =>
        line.items
          .sort((a, b) => a.x - b.x)
          .map((i) => i.str)
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim(),
      );
      pageTexts.push(pageLines.join('\n'));
    }

    return {
      text: pageTexts.join('\n\n').trim(),
      formatLabel: `PDF (${pdf.numPages} trang)`,
    };
  }

  const plain = await file.text();
  return {
    text: plain.replace(/\r\n/g, '\n').trim(),
    formatLabel: 'Văn bản (.txt)',
  };
}

/**
 * Splits a single line containing multiple options like "A. 10   B. 20   C. 30   D. 40"
 * into separate option lines so Word/PDF layouts parse reliably.
 */
function expandInlineOptions(line: string): string[] {
  const trimmed = line.trim();
  if (!/^\*?[A-D][.)]\s+/i.test(trimmed)) return [trimmed];
  const parts = trimmed.split(/(?=\s+\*?[B-D][.)]\s+)/i).map((p) => p.trim()).filter(Boolean);
  return parts.length > 1 ? parts : [trimmed];
}

/**
 * Parses structured Vietnamese Word/PDF/Text content into linked Questions
 * supporting Multiple Choice, True/False multi-part, and Essay questions.
 */
export function parseStructuredQuestions(
  rawText: string,
  ctx: {
    subjectId: SubjectId;
    defaultTopicId: string;
    defaultLessonId: string;
    defaultExamIds: string[];
    topics: TopicMeta[];
    lessons: LessonMeta[];
    exams: ExamMeta[];
  },
): ParsedImportResult {
  const warnings: string[] = [];
  if (!rawText.trim()) {
    return { questions: [], warnings };
  }

  // Strip template instructions above start marker if present
  let body = rawText.replace(/\r\n/g, '\n');
  const markerIdx = body.indexOf(TEMPLATE_START_MARKER);
  if (markerIdx !== -1) {
    body = body.slice(markerIdx + TEMPLATE_START_MARKER.length).trim();
  }

  // Remove comment lines starting with # or //
  const cleanedLines = body
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => !l.startsWith('#') && !l.startsWith('//'));

  // Group lines into question blocks: start new block on "Câu N:", "Câu N.", "Hỏi:", or blank line before a new header
  const blocks: string[][] = [];
  let current: string[] = [];

  const isQuestionStart = (line: string) =>
    /^(?:Câu\s*\d+\s*[:.)]|Bài\s*\d+\s*[:.)]|Hỏi\s*:)/i.test(line);

  for (const line of cleanedLines) {
    if (!line) {
      if (current.length > 0) {
        blocks.push(current);
        current = [];
      }
      continue;
    }
    if (isQuestionStart(line) && current.length > 0) {
      blocks.push(current);
      current = [line];
    } else {
      current.push(line);
    }
  }
  if (current.length > 0) {
    blocks.push(current);
  }

  const subjectTopics = ctx.topics.filter((t) => t.subjectId === ctx.subjectId);
  const subjectLessons = ctx.lessons.filter((l) => l.subjectId === ctx.subjectId);
  const subjectExams = ctx.exams.filter((e) => e.subjectId === ctx.subjectId);

  const questions: Question[] = [];
  const baseStamp = Date.now();

  blocks.forEach((rawLines, blockIdx) => {
    const lines = rawLines.flatMap(expandInlineOptions).filter(Boolean);
    if (lines.length === 0) return;

    let promptParts: string[] = [];
    let topicId = ctx.defaultTopicId || subjectTopics[0]?.id || `${ctx.subjectId}_topic_1`;
    let lessonId = ctx.defaultLessonId || subjectLessons[0]?.id || `${ctx.subjectId}_lesson_1`;
    let examIds: string[] = [...ctx.defaultExamIds];
    let explicitKind: 'multiple_choice' | 'essay' | 'multi_part_choice' | null = null;
    let points = 1;
    let answerLetter = '';
    let step1 = '';
    let step2 = '';
    let step3 = '';
    let modelAnswer = '';
    let rubricGuide = '';

    const rawOptions: { letter: string; text: string; starred: boolean }[] = [];
    const rawStatements: { label: string; text: string; isTrue: boolean }[] = [];

    for (const line of lines) {
      if (/^Chuyên\s*đề\s*:/i.test(line)) {
        const val = line.replace(/^Chuyên\s*đề\s*:\s*/i, '').trim();
        const found = matchByIdOrTitle(val, subjectTopics);
        if (found) {
          topicId = found.id;
          // Auto-align lesson if current default lesson isn't under matched topic
          const lessonsInTopic = subjectLessons.filter((l) => l.topicId === found.id);
          if (lessonsInTopic.length > 0 && !lessonsInTopic.some((l) => l.id === lessonId)) {
            lessonId = lessonsInTopic[0].id;
          }
        } else if (val) {
          warnings.push(`Khối ${blockIdx + 1}: Chưa khớp tên chuyên đề "${val}", dùng chuyên đề mặc định.`);
        }
        continue;
      }

      if (/^Bài\s*học\s*:/i.test(line)) {
        const val = line.replace(/^Bài\s*học\s*:\s*/i, '').trim();
        const found = matchByIdOrTitle(val, subjectLessons);
        if (found) {
          lessonId = found.id;
          topicId = found.topicId;
        } else if (val) {
          warnings.push(`Khối ${blockIdx + 1}: Chưa khớp tên bài học "${val}", dùng bài học mặc định.`);
        }
        continue;
      }

      if (/^Bộ\s*đề\s*:/i.test(line)) {
        const val = line.replace(/^Bộ\s*đề\s*:\s*/i, '').trim();
        const norm = normalizeSearchKey(val);
        if (!val || norm === 'khong' || norm === 'trong' || norm === 'none' || norm === 'khong gan') {
          examIds = [];
        } else {
          const tokens = val.split(/[,;]/).map((s) => s.trim()).filter(Boolean);
          const matchedIds: string[] = [];
          for (const tk of tokens) {
            const found = matchByIdOrTitle(tk, subjectExams);
            if (found) {
              matchedIds.push(found.id);
            } else {
              warnings.push(`Khối ${blockIdx + 1}: Không tìm thấy bộ đề "${tk}".`);
            }
          }
          examIds = Array.from(new Set(matchedIds));
        }
        continue;
      }

      if (/^(?:Loại|Dạng\s*bài|Dạng)\s*:/i.test(line)) {
        const val = normalizeSearchKey(line.replace(/^(?:Loại|Dạng\s*bài|Dạng)\s*:\s*/i, ''));
        if (val.includes('tu luan') || val.includes('essay')) explicitKind = 'essay';
        else if (val.includes('dung') && val.includes('sai')) explicitKind = 'multi_part_choice';
        else explicitKind = 'multiple_choice';
        continue;
      }

      if (/^Điểm\s*:/i.test(line)) {
        const num = Number(line.replace(/^Điểm\s*:\s*/i, '').replace(',', '.').replace(/[^0-9.]/g, ''));
        if (Number.isFinite(num) && num >= 0.25 && num <= 10) {
          points = num;
        }
        continue;
      }

      if (/^Đáp\s*án\s*mẫu\s*:/i.test(line)) {
        modelAnswer = line.replace(/^Đáp\s*án\s*mẫu\s*:\s*/i, '').trim();
        continue;
      }

      if (/^Đáp\s*án\s*:/i.test(line)) {
        const val = line.replace(/^Đáp\s*án\s*:\s*/i, '').trim();
        const letterMatch = val.match(/^([A-D])\b/i);
        if (letterMatch) {
          answerLetter = letterMatch[1].toLowerCase();
        } else if (val) {
          modelAnswer = val;
        }
        continue;
      }

      if (/^Hướng\s*dẫn\s*chấm\s*:/i.test(line)) {
        rubricGuide = line.replace(/^Hướng\s*dẫn\s*chấm\s*:\s*/i, '').trim();
        continue;
      }

      if (/^Gợi\s*ý\s*1\s*:/i.test(line)) {
        step1 = line.replace(/^Gợi\s*ý\s*1\s*:\s*/i, '').trim();
        continue;
      }

      if (/^Gợi\s*ý\s*2\s*:/i.test(line)) {
        step2 = line.replace(/^Gợi\s*ý\s*2\s*:\s*/i, '').trim();
        continue;
      }

      if (/^(?:Lời\s*giải|Giải|Gợi\s*ý\s*3)\s*:/i.test(line)) {
        step3 = line.replace(/^(?:Lời\s*giải|Giải|Gợi\s*ý\s*3)\s*:\s*/i, '').trim();
        continue;
      }

      // True/False statement pattern: "a) Nội dung [Đúng]" or "Ý a: Nội dung [Sai]"
      const tfMatch = line.match(/^(?:Ý\s*)?([a-d])[).:]\s*(.+?)\s*\[(Đúng|Dung|Đ|Sai|S)\]\s*$/i);
      if (tfMatch) {
        const label = tfMatch[1].toLowerCase();
        const text = tfMatch[2].trim();
        const flag = normalizeSearchKey(tfMatch[3]);
        const isTrue = flag === 'dung' || flag === 'd';
        rawStatements.push({ label, text, isTrue });
        continue;
      }

      // Multiple-choice option: "*A. ...", "A. ...*", "B) ..."
      const optMatch = line.match(/^(\*)?\s*([A-D])\s*[.)]\s*(.+)$/i);
      if (optMatch) {
        const leadStar = Boolean(optMatch[1]);
        const letter = optMatch[2].toLowerCase();
        let text = optMatch[3].trim();
        const trailStar = text.endsWith('*');
        if (trailStar) text = text.slice(0, -1).trim();
        rawOptions.push({ letter, text, starred: leadStar || trailStar });
        continue;
      }

      promptParts.push(line);
    }

    const prompt = sanitizePrompt(promptParts.join(' '));
    if (!prompt) {
      return;
    }

    const qId = `imp_${ctx.subjectId}_${baseStamp}_${blockIdx + 1}`;
    const resolvedKind =
      explicitKind ??
      (rawStatements.length >= 2
        ? 'multi_part_choice'
        : rawOptions.length >= 2
          ? 'multiple_choice'
          : modelAnswer || rubricGuide || step3
            ? 'essay'
            : null);

    if (!resolvedKind) {
      warnings.push(
        `Khối ${blockIdx + 1} ("${prompt.slice(0, 40)}..."): Không nhận diện được phương án A/B/C/D hoặc đáp án mẫu tự luận.`,
      );
      return;
    }

    if (resolvedKind === 'multiple_choice') {
      if (rawOptions.length < 2) {
        warnings.push(`Khối ${blockIdx + 1}: Câu trắc nghiệm cần tối thiểu 2 phương án A, B.`);
        return;
      }
      const options = rawOptions.map((o, idx) => ({
        id: o.letter || ['a', 'b', 'c', 'd'][idx] || `opt_${idx}`,
        text: o.text,
      }));
      const starredOpt = rawOptions.find((o) => o.starred);
      const correctOptionId =
        (answerLetter && options.some((o) => o.id === answerLetter) ? answerLetter : '') ||
        starredOpt?.letter ||
        options[0].id;

      if (!answerLetter && !starredOpt) {
        warnings.push(
          `Khối ${blockIdx + 1}: Chưa đánh dấu đáp án đúng (* hoặc dòng "Đáp án:"), tạm chọn phương án ${correctOptionId.toUpperCase()}.`,
        );
      }

      const mc: MultipleChoiceQuestion = {
        id: qId,
        subjectId: ctx.subjectId,
        topicId,
        lessonId,
        examIds,
        type: 'multiple_choice',
        difficulty: 'co_ban',
        points,
        prompt,
        options,
        correctOptionId,
        explanation: step3 || 'Đối chiếu với kiến thức bài học để chọn phương án chính xác.',
        rubricGuide: rubricGuide || `Chọn đúng đáp án được ${points} điểm.`,
        hints: {
          step1: step1 || 'Đọc kỹ câu hỏi và xác định từ khóa trọng tâm.',
          step2: step2 || 'So sánh từng phương án A, B, C, D với kiến thức trong bài học.',
          step3: step3 || `Đáp án đúng là phương án ${correctOptionId.toUpperCase()}.`,
        },
      };
      questions.push(mc);
      return;
    }

    if (resolvedKind === 'multi_part_choice') {
      if (rawStatements.length < 2) {
        warnings.push(`Khối ${blockIdx + 1}: Câu Đúng/Sai cần ít nhất 2 ý có đánh dấu [Đúng] hoặc [Sai].`);
        return;
      }
      const perPts = Math.round((points / rawStatements.length) * 100) / 100;
      const mp: MultiPartChoiceQuestion = {
        id: qId,
        subjectId: ctx.subjectId,
        topicId,
        lessonId,
        examIds,
        type: 'multi_part_choice',
        difficulty: 'co_ban',
        points,
        prompt,
        statements: rawStatements.map((s, sIdx) => ({
          id: `${qId}_st_${sIdx + 1}`,
          label: `${s.label})`,
          text: s.text,
          isTrue: s.isTrue,
          points: perPts,
          explanation: s.isTrue ? 'Phát biểu này đúng theo kiến thức bài học.' : 'Phát biểu này chưa chính xác.',
        })),
        rubricGuide: rubricGuide || `Mỗi ý xác định đúng được ${perPts} điểm.`,
        hints: {
          step1: step1 || 'Đọc cẩn thận từng phát biểu a, b, c, d.',
          step2: step2 || 'Kiểm tra tính chính xác của từng chi tiết so với nội dung bài học.',
          step3:
            step3 ||
            rawStatements
              .map((s) => `${s.label}) ${s.isTrue ? 'Đúng' : 'Sai'}`)
              .join('; '),
        },
      };
      questions.push(mp);
      return;
    }

    // Essay question
    const sample = modelAnswer || step3 || 'Học sinh trình bày đầy đủ ý chính rõ ràng, mạch lạc.';
    const essay: EssayQuestion = {
      id: qId,
      subjectId: ctx.subjectId,
      topicId,
      lessonId,
      examIds,
      type: 'essay',
      difficulty: 'van_dung',
      points,
      prompt,
      minWords: 8,
      placeholder: 'Nhập câu trả lời hoặc bài làm của em vào đây...',
      criteria: [
        {
          id: `${qId}_crit_1`,
          label: 'Trình bày đúng nội dung trọng tâm',
          keywords: sample
            .split(/\s+/)
            .map((w) => w.replace(/[.,;:!?()]/g, ''))
            .filter((w) => w.length >= 4)
            .slice(0, 6),
          minMatches: 2,
          points,
          sampleDetail: sample,
        },
      ],
      modelAnswer: sample,
      rubricGuide: rubricGuide || `Trình bày đầy đủ, chính xác đạt ${points} điểm.`,
      hints: {
        step1: step1 || 'Xác định yêu cầu chính của đề bài tự luận.',
        step2: step2 || 'Lập dàn ý ngắn gọn trước khi viết câu trả lời hoàn chỉnh.',
        step3: step3 || sample,
      },
    };
    questions.push(essay);
  });

  return { questions, warnings };
}

interface SubjectSampleSet {
  q1Prompt: string;
  q1Opts: [string, string, string, string];
  q1Ans: 'A' | 'B' | 'C' | 'D';
  q1Sol: string;
  q2Prompt: string;
  q2Opts: [string, string, string, string];
  q2Ans: 'A' | 'B' | 'C' | 'D';
  q2Sol: string;
  q3Prompt: string;
  q3Model: string;
}

function getSubjectSamples(subjectId: SubjectId): SubjectSampleSet {
  switch (subjectId) {
    case 'toan':
      return {
        q1Prompt: 'Giá trị của chữ số 7 trong số 572 418 là bao nhiêu?',
        q1Opts: ['7 000', '70 000', '700 000', '700'],
        q1Ans: 'B',
        q1Sol: 'Chữ số 7 nằm ở hàng chục nghìn nên có giá trị là 70 000.',
        q2Prompt: 'Góc tù là góc có số đo như thế nào so với góc vuông?',
        q2Opts: [
          'Bé hơn góc vuông',
          'Bằng góc vuông',
          'Lớn hơn góc vuông và bé hơn góc bẹt',
          'Bằng hai lần góc vuông',
        ],
        q2Ans: 'C',
        q2Sol: 'Góc tù lớn hơn góc vuông (90 độ) và bé hơn góc bẹt (180 độ).',
        q3Prompt:
          'Một thư viện có 245 quyển sách Toán và nhiều hơn sách Tiếng Việt 38 quyển. Hỏi thư viện có tất cả bao nhiêu quyển sách của cả hai môn?',
        q3Model:
          'Số quyển sách Tiếng Việt là: 245 - 38 = 207 (quyển). Tổng số quyển sách cả hai môn là: 245 + 207 = 452 (quyển). Đáp số: 452 quyển sách.',
      };
    case 'tieng_viet':
      return {
        q1Prompt: 'Từ nào sau đây là động từ chỉ hoạt động?',
        q1Opts: ['Xanh biếc', 'Chạy nhảy', 'Bàn ghế', 'Rực rỡ'],
        q1Ans: 'B',
        q1Sol: '"Chạy nhảy" chỉ hoạt động của người/vật nên là động từ.',
        q2Prompt: 'Biện pháp nghệ thuật nhân hóa trong câu "Chị gió dạo chơi trên cánh đồng" giúp sự vật trở nên như thế nào?',
        q2Opts: [
          'Gần gũi, sinh động như con người',
          'Khó hiểu hơn',
          'Không thay đổi ý nghĩa',
          'Chỉ dùng để đặt câu hỏi',
        ],
        q2Ans: 'A',
        q2Sol: 'Gọi gió là "chị" và tả hành động "dạo chơi" giúp hình ảnh thiên nhiên gần gũi, sinh động.',
        q3Prompt: 'Viết 3 đến 4 câu nêu cảm nghĩ của em về một người bạn thân ở lớp.',
        q3Model:
          'Ở lớp em có một người bạn rất thân tên là Minh. Bạn ấy luôn vui vẻ, chăm học và sẵn sàng giúp đỡ bạn bè mỗi khi gặp bài khó. Em rất quý mến Minh và mong hai đứa sẽ luôn là bạn tốt của nhau.',
      };
    case 'khoa_hoc':
      return {
        q1Prompt: 'Nước tồn tại ở những thể nào trong tự nhiên?',
        q1Opts: [
          'Chỉ có thể lỏng',
          'Thể lỏng và thể khí',
          'Thể rắn, thể lỏng và thể khí',
          'Chỉ có thể rắn và thể lỏng',
        ],
        q1Ans: 'C',
        q1Sol: 'Nước có thể tồn tại ở cả 3 thể: rắn (nước đá), lỏng (nước thường), khí (hơi nước).',
        q2Prompt: 'Vật nào sau đây cho ánh sáng truyền qua hoàn toàn?',
        q2Opts: ['Tấm gỗ dày', 'Tấm kính trong suốt', 'Quyển vở bìa cứng', 'Bức tường gạch'],
        q2Ans: 'B',
        q2Sol: 'Tấm kính trong suốt là vật cho ánh sáng truyền qua gần như hoàn toàn.',
        q3Prompt: 'Hãy nêu 3 việc làm cụ thể em có thể thực hiện để tiết kiệm nước sạch hằng ngày.',
        q3Model:
          'Khóa vòi nước ngay khi đang đánh răng hoặc xà phòng tay; kiểm tra và báo người lớn sửa ngay vòi nước bị rò rỉ; tận dụng nước vo gạo để tưới cây cảnh.',
      };
    case 'lich_su_dia_li':
      return {
        q1Prompt: 'Lễ giỗ Tổ Hùng Vương hằng năm được tổ chức vào ngày nào theo Âm lịch?',
        q1Opts: ['Ngày mùng 1 tháng 1', 'Ngày mùng 10 tháng 3', 'Ngày 15 tháng 8', 'Ngày mùng 5 tháng 5'],
        q1Ans: 'B',
        q1Sol: 'Lễ giỗ Tổ Hùng Vương diễn ra vào ngày mùng 10 tháng 3 Âm lịch hằng năm tại Đền Hùng (Phú Thọ).',
        q2Prompt: 'Văn Miếu – Quốc Tử Giám ở Hà Nội gắn liền với truyền thống quý báu nào của dân tộc ta?',
        q2Opts: ['Truyền thống đánh bắt xa bờ', 'Truyền thống hiếu học và tôn sư trọng đạo', 'Nghề dệt lụa cổ truyền', 'Nghề làm muối ven biển'],
        q2Ans: 'B',
        q2Sol: 'Văn Miếu – Quốc Tử Giám là trường đại học đầu tiên của nước ta, biểu tượng cho truyền thống hiếu học.',
        q3Prompt: 'Kể tên hai nét văn hóa hoặc địa danh tiêu biểu ở vùng Đồng bằng Bắc Bộ mà em đã học.',
        q3Model:
          'Hai nét tiêu biểu ở vùng Đồng bằng Bắc Bộ là Thăng Long – Hà Nội với Văn Miếu – Quốc Tử Giám và loại hình dân ca Quan họ Bắc Ninh.',
      };
    case 'cong_nghe':
      return {
        q1Prompt: 'Hoa và cây cảnh mang lại lợi ích nào sau đây cho đời sống con người?',
        q1Opts: [
          'Làm đẹp không gian sống và giúp không khí trong lành hơn',
          'Làm tăng tiếng ồn trong nhà',
          'Chỉ dùng để nấu ăn',
          'Làm giảm ánh sáng mặt trời hoàn toàn',
        ],
        q1Ans: 'A',
        q1Sol: 'Hoa và cây cảnh giúp trang trí không gian, tạo cảm giác thư giãn và làm sạch không khí.',
        q2Prompt: 'Khi trồng hoa, cây cảnh trong chậu, vì sao đáy chậu thường có lỗ thoát nước?',
        q2Opts: [
          'Để chậu nhẹ hơn khi di chuyển',
          'Để tránh úng nước gây thối rễ cây',
          'Để trang trí cho đẹp mắt',
          'Để đất rơi hết ra ngoài',
        ],
        q2Ans: 'B',
        q2Sol: 'Lỗ thoát nước ở đáy chậu giúp nước thừa chảy ra ngoài, bảo vệ rễ cây không bị ngập úng.',
        q3Prompt: 'Nêu các bước cơ bản để chăm sóc một chậu cây cảnh ở gia đình em.',
        q3Model:
          'Cần đặt chậu cây ở nơi có ánh sáng phù hợp, tưới nước vừa đủ ẩm hằng ngày, tỉa bỏ lá vàng úa và định kỳ bón thêm phân hữu cơ cho cây phát triển tốt.',
      };
    default:
      return {
        q1Prompt: 'Câu hỏi trắc nghiệm mẫu số 1 thuộc môn học này là gì?',
        q1Opts: ['Phương án A', 'Phương án B (đúng)', 'Phương án C', 'Phương án D'],
        q1Ans: 'B',
        q1Sol: 'Giải thích ngắn gọn lý do chọn phương án B.',
        q2Prompt: 'Câu hỏi trắc nghiệm mẫu số 2 (chỉ gắn Chuyên đề & Bài học, không gắn Bộ đề)?',
        q2Opts: ['Lựa chọn 1', 'Lựa chọn 2', 'Lựa chọn 3 (đúng)', 'Lựa chọn 4'],
        q2Ans: 'C',
        q2Sol: 'Giải thích ngắn gọn lý do chọn phương án C.',
        q3Prompt: 'Hãy trình bày ngắn gọn nội dung trọng tâm của bài học này.',
        q3Model: 'Học sinh nêu được đầy đủ các ý cốt lõi của bài học.',
      };
  }
}

export function buildSubjectTemplateText(
  subject: SubjectMeta,
  topics: TopicMeta[],
  lessons: LessonMeta[],
  exams: ExamMeta[],
): string {
  const sTopics = topics.filter((t) => t.subjectId === subject.id);
  const sLessons = lessons.filter((l) => l.subjectId === subject.id);
  const sExams = exams.filter((e) => e.subjectId === subject.id);

  const topic1 = sTopics[0]?.title ?? 'Chuyên đề 1';
  const topic2 = sTopics[1]?.title ?? topic1;
  const lesson1 = sLessons.find((l) => l.topicId === sTopics[0]?.id)?.title ?? sLessons[0]?.title ?? 'Bài 1';
  const lesson2 = sLessons.find((l) => l.topicId === sTopics[1]?.id)?.title ?? sLessons[1]?.title ?? lesson1;
  const exam1 = sExams[0]?.title ?? 'Không';
  const samples = getSubjectSamples(subject.id);

  return [
    `# MẪU NHẬP NGÂN HÀNG CÂU HỎI — MÔN ${subject.name.toUpperCase()}`,
    `# HƯỚNG DẪN NHANH (để tải lên không bị lỗi):`,
    `# 1. Mỗi câu bắt đầu bằng "Câu 1:", "Câu 2:", ... và cách nhau 1 dòng trống.`,
    `# 2. Ghi rõ "Chuyên đề:" và "Bài học:" đúng theo danh sách bên dưới để tự động liên kết.`,
    `# 3. Dòng "Bộ đề:" KHÔNG BẮT BUỘC — ghi "Không" hoặc bỏ trống nếu chỉ muốn lưu vào ngân hàng theo Chuyên đề/Bài học.`,
    `# 4. Với trắc nghiệm: ghi A. B. C. D. và ghi dòng "Đáp án: B" (hoặc thêm dấu * vào cuối đáp án đúng).`,
    `# 5. Với tự luận: ghi "Loại: Tự luận" và dòng "Đáp án mẫu: ...".`,
    `#`,
    `# DANH SÁCH CHUYÊN ĐỀ HIỆN CÓ (${subject.name}):`,
    ...sTopics.map((t) => `#   - ${t.title}`),
    `#`,
    `# DANH SÁCH BÀI HỌC HIỆN CÓ (${subject.name}):`,
    ...sLessons.slice(0, 12).map((l) => `#   - ${l.title}`),
    sLessons.length > 12 ? `#   ... (và ${sLessons.length - 12} bài học khác trong hệ thống)` : `#`,
    `#`,
    TEMPLATE_START_MARKER,
    ``,
    `Câu 1: ${samples.q1Prompt}`,
    `Chuyên đề: ${topic1}`,
    `Bài học: ${lesson1}`,
    `Bộ đề: ${exam1}`,
    `Loại: Trắc nghiệm`,
    `Điểm: 1`,
    `A. ${samples.q1Opts[0]}`,
    `B. ${samples.q1Opts[1]}`,
    `C. ${samples.q1Opts[2]}`,
    `D. ${samples.q1Opts[3]}`,
    `Đáp án: ${samples.q1Ans}`,
    `Lời giải: ${samples.q1Sol}`,
    ``,
    `Câu 2: ${samples.q2Prompt}`,
    `Chuyên đề: ${topic2}`,
    `Bài học: ${lesson2}`,
    `Bộ đề: Không`,
    `Loại: Trắc nghiệm`,
    `Điểm: 1`,
    `A. ${samples.q2Opts[0]}`,
    `B. ${samples.q2Opts[1]}`,
    `C. ${samples.q2Opts[2]}`,
    `D. ${samples.q2Opts[3]}`,
    `Đáp án: ${samples.q2Ans}`,
    `Lời giải: ${samples.q2Sol}`,
    ``,
    `Câu 3: ${samples.q3Prompt}`,
    `Chuyên đề: ${topic1}`,
    `Bài học: ${lesson1}`,
    `Bộ đề: Không`,
    `Loại: Tự luận`,
    `Điểm: 2`,
    `Đáp án mẫu: ${samples.q3Model}`,
    `Lời giải: ${samples.q3Model}`,
  ].join('\n');
}

function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Generates and downloads a real Microsoft Word (.docx) structured template
 * customized with the selected subject's real Topics, Lessons, and Sample Questions.
 */
export async function downloadSubjectWordTemplate(
  subject: SubjectMeta,
  topics: TopicMeta[],
  lessons: LessonMeta[],
  exams: ExamMeta[],
): Promise<void> {
  const sTopics = topics.filter((t) => t.subjectId === subject.id);
  const sLessons = lessons.filter((l) => l.subjectId === subject.id);
  const sExams = exams.filter((e) => e.subjectId === subject.id);

  const topic1 = sTopics[0]?.title ?? 'Chuyên đề 1';
  const topic2 = sTopics[1]?.title ?? topic1;
  const lesson1 = sLessons.find((l) => l.topicId === sTopics[0]?.id)?.title ?? sLessons[0]?.title ?? 'Bài 1';
  const lesson2 = sLessons.find((l) => l.topicId === sTopics[1]?.id)?.title ?? sLessons[1]?.title ?? lesson1;
  const exam1 = sExams[0]?.title ?? 'Không';
  const samples = getSubjectSamples(subject.id);

  const makeLine = (text: string, bold = false) =>
    new Paragraph({
      spacing: { after: 80 },
      children: [new TextRun({ text, bold, font: 'Arial', size: 22 })],
    });

  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            alignment: AlignmentType.CENTER,
            spacing: { after: 160 },
            children: [
              new TextRun({
                text: `FILE CẤU TRÚC MẪU NHẬP CÂU HỎI — MÔN ${subject.name.toUpperCase()}`,
                bold: true,
                font: 'Arial',
                size: 28,
              }),
            ],
          }),
          makeLine('HƯỚNG DẪN SỬ DỤNG (giữ nguyên dòng đánh dấu BẮT ĐẦU bên dưới khi nhập):', true),
          makeLine('1. Mỗi câu hỏi bắt đầu bằng "Câu 1:", "Câu 2:", ... và cách nhau một dòng trống.'),
          makeLine('2. Ghi "Chuyên đề:" và "Bài học:" theo danh sách tham chiếu bên dưới để hệ thống tự liên kết chính xác.'),
          makeLine('3. Dòng "Bộ đề:" KHÔNG BẮT BUỘC — để "Không" nếu câu hỏi chỉ gắn theo Chuyên đề và Bài học.'),
          makeLine('4. Hỗ trợ 3 dạng: "Loại: Trắc nghiệm" (A/B/C/D + Đáp án:), "Loại: Tự luận" (Đáp án mẫu:), "Loại: Đúng/Sai" (a) ... [Đúng]).'),
          makeLine('5. Sau khi soạn xong trong Word, lưu file .docx (hoặc xuất ra .pdf) rồi tải trực tiếp vào mục Nhập tài liệu.'),
          new Paragraph({ text: '' }),
          makeLine(`DANH SÁCH CHUYÊN ĐỀ MÔN ${subject.name.toUpperCase()}:`, true),
          ...sTopics.map((t) => makeLine(`• ${t.title}`)),
          new Paragraph({ text: '' }),
          makeLine(`DANH SÁCH BÀI HỌC TIÊU BIỂU MÔN ${subject.name.toUpperCase()}:`, true),
          ...sLessons.slice(0, 15).map((l) => makeLine(`• ${l.title}`)),
          new Paragraph({ text: '' }),
          makeLine(TEMPLATE_START_MARKER, true),
          new Paragraph({ text: '' }),

          // Sample 1: Multiple choice linked to exam
          makeLine(`Câu 1: ${samples.q1Prompt}`, true),
          makeLine(`Chuyên đề: ${topic1}`),
          makeLine(`Bài học: ${lesson1}`),
          makeLine(`Bộ đề: ${exam1}`),
          makeLine('Loại: Trắc nghiệm'),
          makeLine('Điểm: 1'),
          makeLine(`A. ${samples.q1Opts[0]}`),
          makeLine(`B. ${samples.q1Opts[1]}`),
          makeLine(`C. ${samples.q1Opts[2]}`),
          makeLine(`D. ${samples.q1Opts[3]}`),
          makeLine(`Đáp án: ${samples.q1Ans}`),
          makeLine(`Lời giải: ${samples.q1Sol}`),
          new Paragraph({ text: '' }),

          // Sample 2: Multiple choice standalone (no exam required)
          makeLine(`Câu 2: ${samples.q2Prompt}`, true),
          makeLine(`Chuyên đề: ${topic2}`),
          makeLine(`Bài học: ${lesson2}`),
          makeLine('Bộ đề: Không'),
          makeLine('Loại: Trắc nghiệm'),
          makeLine('Điểm: 1'),
          makeLine(`A. ${samples.q2Opts[0]}`),
          makeLine(`B. ${samples.q2Opts[1]}`),
          makeLine(`C. ${samples.q2Opts[2]}`),
          makeLine(`D. ${samples.q2Opts[3]}`),
          makeLine(`Đáp án: ${samples.q2Ans}`),
          makeLine(`Lời giải: ${samples.q2Sol}`),
          new Paragraph({ text: '' }),

          // Sample 3: Essay linked to topic & lesson
          makeLine(`Câu 3: ${samples.q3Prompt}`, true),
          makeLine(`Chuyên đề: ${topic1}`),
          makeLine(`Bài học: ${lesson1}`),
          makeLine('Bộ đề: Không'),
          makeLine('Loại: Tự luận'),
          makeLine('Điểm: 2'),
          makeLine(`Đáp án mẫu: ${samples.q3Model}`),
          makeLine(`Lời giải: ${samples.q3Model}`),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const safeSlug = subject.id.replace(/[^a-z0-9_]/gi, '_');
  triggerBlobDownload(blob, `Mau_Cau_Hoi_${safeSlug}.docx`);
}

export function downloadSubjectTextTemplate(
  subject: SubjectMeta,
  topics: TopicMeta[],
  lessons: LessonMeta[],
  exams: ExamMeta[],
): void {
  const content = buildSubjectTemplateText(subject, topics, lessons, exams);
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const safeSlug = subject.id.replace(/[^a-z0-9_]/gi, '_');
  triggerBlobDownload(blob, `Mau_Cau_Hoi_${safeSlug}.txt`);
}

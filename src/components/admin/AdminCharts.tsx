import React from 'react';
import { getQuestionTypeLabel } from '../../data/questionBank';
import { Question } from '../../types/curriculum';
import { AdminEffectiveData } from '../../admin/adminTypes';

interface AdminChartsProps {
  data: AdminEffectiveData;
}

const QUESTION_TYPES: Question['type'][] = [
  'multiple_choice',
  'multi_part_choice',
  'vertical_math',
  'convenient_calc',
  'drag_drop',
  'word_problem',
  'essay',
];

const TYPE_COLORS: Record<Question['type'], string> = {
  multiple_choice: '#0284c7',
  multi_part_choice: '#0d9488',
  vertical_math: '#4f46e5',
  convenient_calc: '#d97706',
  drag_drop: '#059669',
  word_problem: '#ea580c',
  essay: '#7c3aed',
};

export const AdminCharts: React.FC<AdminChartsProps> = ({ data }) => {
  const subjectStats = data.subjects.map((s) => ({
    id: s.id,
    name: s.name,
    shortName: s.name.replace('Lịch sử & Địa lí', 'LS & ĐL'),
    color: s.accentHex,
    questions: data.questions.filter((q) => q.subjectId === s.id).length,
    exams: data.exams.filter((e) => e.subjectId === s.id).length,
  }));

  const maxSubjectQuestions = Math.max(1, ...subjectStats.map((s) => s.questions));

  const typeStats = QUESTION_TYPES.map((t) => ({
    type: t,
    label: getQuestionTypeLabel(t),
    color: TYPE_COLORS[t],
    count: data.questions.filter((q) => q.type === t).length,
  })).filter((row) => row.count > 0);

  const totalQuestions = Math.max(1, data.questions.length);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Chart 1: Vertical Bar Chart — Questions & Exams by Subject */}
      <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Phân bố câu hỏi theo môn học
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tổng cộng {data.questions.length} câu hỏi trên {data.subjects.length} môn học
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            Đơn vị: câu hỏi
          </span>
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox="0 0 560 230"
            className="w-full min-w-[420px] h-auto"
            role="img"
            aria-label="Biểu đồ số lượng câu hỏi theo từng môn học"
          >
            {/* Horizontal gridlines */}
            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const y = 180 - ratio * 145;
              const val = Math.round(maxSubjectQuestions * ratio);
              return (
                <g key={ratio}>
                  <line
                    x1={44}
                    y1={y}
                    x2={548}
                    y2={y}
                    stroke="#e2e8f0"
                    strokeWidth="1"
                    strokeDasharray={ratio === 0 ? undefined : '3 3'}
                  />
                  <text
                    x={36}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-slate-400 font-mono text-[11px]"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {/* Bars */}
            {subjectStats.map((item, idx) => {
              const slotW = (548 - 54) / Math.max(1, subjectStats.length);
              const barW = Math.min(54, slotW * 0.56);
              const x = 54 + idx * slotW + (slotW - barW) / 2;
              const barH = Math.max(4, (item.questions / maxSubjectQuestions) * 145);
              const y = 180 - barH;
              return (
                <g key={item.id}>
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={barH}
                    rx={6}
                    fill={item.color}
                  />
                  <text
                    x={x + barW / 2}
                    y={y - 7}
                    textAnchor="middle"
                    className="fill-slate-900 font-mono font-bold text-[12px]"
                  >
                    {item.questions}
                  </text>
                  <text
                    x={x + barW / 2}
                    y={200}
                    textAnchor="middle"
                    className="fill-slate-700 font-semibold text-[11px]"
                  >
                    {item.shortName}
                  </text>
                  <text
                    x={x + barW / 2}
                    y={216}
                    textAnchor="middle"
                    className="fill-slate-400 font-mono text-[10px]"
                  >
                    {item.exams} đề
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Chart 2: Horizontal Breakdown — Question Types */}
      <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900">
            Cơ cấu theo dạng câu hỏi
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Tỉ lệ các dạng bài tương tác trong ngân hàng hiện tại
          </p>
        </div>

        <div className="space-y-3.5">
          {typeStats.map((row) => {
            const pct = Math.round((row.count / totalQuestions) * 100);
            return (
              <div key={row.type} className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-800">{row.label}</span>
                  <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                    {row.count} câu ({pct}%)
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(3, pct)}%`,
                      backgroundColor: row.color,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import { useSharedCurriculum } from '../firebase/sharedCurriculumContext';

interface FooterProps {
  onNavigate: (route: 'map' | 'catalog' | 'progress' | 'admin') => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  const { subjects } = useSharedCurriculum();
  return (
    <footer className="mt-16 border-t-2 border-slate-200 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm sm:text-base text-slate-700">
        <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-4 text-center sm:text-left">
          <span className="font-display font-extrabold text-slate-950">
            Vương Quốc Tri Thức
          </span>
          <span aria-hidden="true" className="hidden sm:inline text-slate-400">
            ·
          </span>
          <span className="font-bold text-slate-800">
            Created by Fb Sương Bạch
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-6 text-sm font-semibold text-slate-700">
          <button
            type="button"
            onClick={() => onNavigate('map')}
            className="hover:text-sky-700 transition-colors cursor-pointer"
          >
            Bản đồ {subjects.length} môn
          </button>
          <button
            type="button"
            onClick={() => onNavigate('catalog')}
            className="hover:text-sky-700 transition-colors cursor-pointer"
          >
            Mục lục bài học
          </button>
          <button
            type="button"
            onClick={() => onNavigate('progress')}
            className="hover:text-sky-700 transition-colors cursor-pointer"
          >
            Tiến độ đã lưu
          </button>
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className="text-xs font-medium text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
            title="Chỉ dành riêng cho tài khoản Chủ sở hữu"
          >
            Chủ sở hữu
          </button>
        </div>
      </div>
    </footer>
  );
};

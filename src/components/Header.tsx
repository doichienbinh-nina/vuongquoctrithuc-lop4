import React, { useState } from 'react';
import { LogIn, LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../firebase/authContext';

export type AppRoute = 'map' | 'catalog' | 'progress' | 'admin' | 'practice' | 'summary';

interface HeaderProps {
  activeRoute: AppRoute;
  onNavigate: (route: 'map' | 'catalog' | 'progress' | 'admin') => void;
}

export const Header: React.FC<HeaderProps> = ({ activeRoute, onNavigate }) => {
  const { user, isOwner, signInWithGoogle, signOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: { id: 'map' | 'catalog' | 'progress' | 'admin'; label: string }[] = [
    { id: 'map', label: 'Bản đồ' },
    { id: 'catalog', label: 'Mục lục' },
    { id: 'progress', label: 'Tiến độ' },
    ...(user && isOwner ? [{ id: 'admin' as const, label: 'Quản trị' }] : []),
  ];

  const handleNavClick = (id: 'map' | 'catalog' | 'progress' | 'admin') => {
    setMobileMenuOpen(false);
    onNavigate(id);
  };

  return (
    <header className="sticky top-0 z-40 bg-white border-b-2 border-slate-200 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-18 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNavClick('map')}
          className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950 hover:text-sky-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600 rounded"
        >
          Vương Quốc Tri Thức
        </button>

        {/* Zone 2: 4 Clean Single-Line Nav Links */}
        <nav
          aria-label="Điều hướng chính"
          className="hidden md:flex items-center gap-8 text-base font-bold text-slate-700"
        >
          {navItems.map((item) => {
            const isActive =
              activeRoute === item.id ||
              (item.id === 'catalog' && (activeRoute === 'practice' || activeRoute === 'summary'));
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600 rounded ${
                  isActive
                    ? 'text-sky-700'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute left-0 right-0 -bottom-[22px] h-1 bg-sky-600 rounded-full" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary Action (Desktop) + Mobile Menu Trigger */}
        <div className="flex items-center gap-2 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={() => void signOut()}
              className="hidden md:inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer border border-slate-300"
              title={user.displayName || 'Đăng xuất tài khoản'}
            >
              <LogOut className="w-4 h-4" />
              <span className="max-w-[140px] truncate">
                {user.displayName?.split(' ').slice(-1)[0] || 'Đăng xuất'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="hidden md:inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold game-btn-primary whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>Đăng nhập</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Đóng thực đơn' : 'Mở thực đơn'}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-xl border-2 border-slate-300 text-slate-800 hover:bg-slate-100 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t-2 border-slate-200 bg-white px-4 py-3.5 space-y-1.5">
          {navItems.map((item) => {
            const isActive = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full text-left px-4 py-3 rounded-xl text-base font-bold transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-sky-50 text-sky-800'
                    : 'text-slate-800 hover:bg-slate-50'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <div className="pt-2.5 border-t border-slate-200">
            {user ? (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  void signOut();
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-100 text-slate-900 text-base font-bold cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Đăng xuất ({user.displayName || 'Học sinh'})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  void signInWithGoogle();
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-sky-600 text-white text-base font-bold game-btn-primary cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Đăng nhập Google để đồng bộ</span>
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

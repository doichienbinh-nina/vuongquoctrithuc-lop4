import React from 'react';
import {
  ShieldCheck,
  Lock,
  LogIn,
  LogOut,
  ArrowLeft,
  AlertCircle,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../firebase/authContext';
import { OWNER_EMAIL } from '../../firebase/config';

interface AdminLoginGateProps {
  onBackToStudentApp: () => void;
}

export const AdminLoginGate: React.FC<AdminLoginGateProps> = ({
  onBackToStudentApp,
}) => {
  const {
    user,
    authReady,
    isSigningIn,
    authError,
    authErrorCode,
    signInWithGoogle,
    signInWithGoogleRedirect,
    signOut,
  } = useAuth();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 max-w-md w-full text-center space-y-3">
          <RefreshCw className="w-7 h-7 text-sky-600 animate-spin mx-auto" />
          <p className="text-base font-semibold text-slate-800">
            Đang kiểm tra phiên đăng nhập quản trị...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      <header className="bg-white border-b border-slate-200 px-6 h-16 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-sky-700 shrink-0" />
          <span className="font-display text-lg font-bold text-slate-900 whitespace-nowrap">
            Vương Quốc Tri Thức — Quản trị
          </span>
        </div>
        <button
          type="button"
          onClick={onBackToStudentApp}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-slate-950 whitespace-nowrap cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Về trang học sinh</span>
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 max-w-lg w-full space-y-6">
          <div className="space-y-2">
            <div className="w-12 h-12 rounded-xl bg-slate-900 text-white flex items-center justify-center">
              <Lock className="w-6 h-6" />
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-950">
              {user
                ? 'Tài khoản không có quyền đăng nhập'
                : 'Đăng nhập dành riêng cho Chủ sở hữu'}
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              {user
                ? `Tài khoản ${user.email} không được phép đăng nhập. Chỉ duy nhất Chủ sở hữu (${OWNER_EMAIL}) mới có quyền đăng nhập vào hệ thống.`
                : 'Chỉ duy nhất tài khoản Chủ sở hữu mới được phép đăng nhập. Tất cả các tài khoản khác đều bị chặn đăng nhập tự động. Học sinh làm bài trực tiếp mà không cần đăng nhập.'}
            </p>
          </div>

          {authError && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-900 space-y-2"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold">
                    {authErrorCode === 'auth/owner-only'
                      ? 'Truy cập bị từ chối — Chỉ Chủ sở hữu được phép đăng nhập'
                      : 'Không thể hoàn tất đăng nhập'}
                  </p>
                  <p className="leading-relaxed">{authError}</p>
                </div>
              </div>
              {authErrorCode === 'auth/popup-blocked' && (
                <p className="text-xs text-rose-800 pl-7">
                  Mẹo: Nếu đang xem trong khung nhúng, bạn có thể nhấn nút &ldquo;Đăng nhập chuyển hướng&rdquo; bên dưới hoặc mở trang trực tiếp trong tab trình duyệt mới.
                </p>
              )}
            </div>
          )}

          {!user ? (
            <div className="space-y-3">
              <button
                type="button"
                disabled={isSigningIn}
                onClick={() => void signInWithGoogle()}
                className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm sm:text-base font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                <LogIn className="w-4 h-4" />
                <span>
                  {isSigningIn
                    ? 'Đang xác thực tài khoản Chủ sở hữu...'
                    : 'Đăng nhập Google (Chỉ Chủ sở hữu)'}
                </span>
              </button>

              {authErrorCode !== 'auth/owner-only' && (
                <button
                  type="button"
                  disabled={isSigningIn}
                  onClick={() => void signInWithGoogleRedirect()}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  <ExternalLink className="w-4 h-4 text-slate-600" />
                  <span>Đăng nhập chuyển hướng (khi trình duyệt chặn popup)</span>
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void signOut()}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Đăng xuất để đổi tài khoản</span>
              </button>
              <button
                type="button"
                onClick={onBackToStudentApp}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-semibold cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Quay về giao diện học sinh</span>
              </button>
            </div>
          )}

          <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
            <span>Đường dẫn quản trị: /admin</span>
            <span>Created by Fb Sương Bạch</span>
          </div>
        </div>
      </main>
    </div>
  );
};

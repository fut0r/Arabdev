import { SiteFooter } from '@/layouts/SiteFooter';
import { Logo } from '@/components/Logo';
import { LanguageToggle } from '@/features/preferences/AppearanceControls';

export function AuthLayout({ children }) {
  return (
    <div className="auth-layout">
      <header className="shell-width auth-header">
        <Logo size={32} to="/" />
        <LanguageToggle />
      </header>
      <main id="main" className="auth-form">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

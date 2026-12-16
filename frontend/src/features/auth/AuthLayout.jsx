import { DocLinks } from '@/components/DocLinks';
import { Logo } from '@/components/Logo';
import { LanguageToggle } from '@/features/preferences/AppearanceControls';
import { CURRENT_YEAR } from '@/site';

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
      <footer className="shell-footer">
        <div className="shell-width">
          <span dir="ltr">© {CURRENT_YEAR} ArabDev</span>
          <DocLinks />
        </div>
      </footer>
    </div>
  );
}

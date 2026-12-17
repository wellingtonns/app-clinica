import { LogOut, LucideIcon, Menu, X } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import { ReactNode, useEffect, useState } from "react";

export type NavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
};

type Props = {
  children: ReactNode;
  onLogout: () => void;
  navItems: NavItem[];
  sectionLabel: string;
  accountTitle: string;
  accountSubtitle: string;
  footerLink?: { to: string; label: string; icon: LucideIcon };
};

function navClassName({ isActive }: { isActive: boolean }) {
  return `nav-link ${isActive ? "nav-link-active" : ""}`.trim();
}

export function Layout({ children, onLogout, navItems, sectionLabel, accountTitle, accountSubtitle, footerLink }: Props) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const location = useLocation();

  // Fecha o menu do celular ao trocar de página.
  useEffect(() => {
    setIsMenuOpen(false);
  }, [location.pathname]);

  const FooterIcon = footerLink?.icon;

  return (
    <main className="app-shell">
      <aside className={`sidebar ${isMenuOpen ? "sidebar-open" : ""}`.trim()}>
        <div className="sidebar-top">
          <div className="brand">
            <img className="brand-logo" src="/stetic-soft-logo.png" alt="SteticSoft - Gestão para clínicas" />
          </div>
          <button
            className="ui-icon-button sidebar-toggle"
            type="button"
            onClick={() => setIsMenuOpen((open) => !open)}
            aria-expanded={isMenuOpen}
            aria-controls="main-navigation"
            aria-label={isMenuOpen ? "Fechar menu" : "Abrir menu"}
          >
            {isMenuOpen ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
          </button>
        </div>

        <div className="sidebar-collapsible" id="main-navigation">
          <div className="sidebar-account">
            <strong title={accountTitle}>{accountTitle}</strong>
            <span>{accountSubtitle}</span>
          </div>

          <nav className="nav-card" aria-label={sectionLabel}>
            <span>{sectionLabel}</span>
            {navItems.map((item) => {
              const Icon = item.icon;

              return (
                <NavLink to={item.to} end={item.end} className={navClassName} key={item.to}>
                  <span className="nav-icon">
                    <Icon aria-hidden="true" size={20} strokeWidth={2} />
                  </span>
                  {item.label}
                </NavLink>
              );
            })}
          </nav>

          {footerLink && FooterIcon ? (
            <NavLink to={footerLink.to} className="nav-link nav-switch-link">
              <span className="nav-icon">
                <FooterIcon aria-hidden="true" size={20} strokeWidth={2} />
              </span>
              {footerLink.label}
            </NavLink>
          ) : null}

          <button className="nav-link nav-logout-button" type="button" onClick={onLogout}>
            <span className="nav-icon">
              <LogOut aria-hidden="true" size={20} strokeWidth={2} />
            </span>
            Sair
          </button>
        </div>
      </aside>

      <div className="content">{children}</div>
    </main>
  );
}

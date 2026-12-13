import { useEffect, useRef } from 'react';
import { Icon, type IconName } from '../shared/ui/Icon';
import { ThemeToggle } from '../shared/ui/ThemeToggle';
import { activeStorage } from '../shared/vault/session';
import { navigationGroups, type NavigationItem, type Screen } from './workspaceScreens';

interface SidebarProps {
  navigation: NavigationItem[];
  workspaceScreen: Screen;
  activeScreen: Screen | 'issuer';
  menuOpen: boolean;
  onMenuOpenChange: (open: boolean) => void;
  onNavigate: (screen: Screen) => void;
  onCreateInvoice: () => void;
  onOpenCommand: () => void;
  onOpenHelp: () => void;
  onAccount: () => void;
}

const screenIcons: Record<Screen, IconName> = {
  overview: 'overview',
  issued: 'issued',
  received: 'received',
  receipts: 'receipt',
  payments: 'payments',
  contacts: 'contacts',
  vat: 'vat',
  incomeTax: 'incomeTax',
  activity: 'activity',
  data: 'data',
  profile: 'profile',
};

function Brand() {
  return (
    <a className="brand workspace-brand" href="/" aria-label="Tvůj Doklad">
      <span className="brand-symbol" aria-hidden="true">
        td
      </span>
      <b>Tvůj Doklad</b>
    </a>
  );
}

/** The navigation itself; the desktop rail and the compact drawer show the same content. */
function SidebarContent({
  navigation,
  activeScreen,
  onNavigate,
  onCreateInvoice,
  onOpenCommand,
  onOpenHelp,
  onAccount,
  onLeave,
}: Omit<SidebarProps, 'menuOpen' | 'onMenuOpenChange' | 'workspaceScreen'> & {
  /** Runs before an action that leaves the navigation, so the drawer can close first. */
  onLeave?: () => void;
}) {
  const accountId = activeStorage.accountId;
  const handleClose = () => {
    onLeave?.();
    window.dispatchEvent(new Event(accountId ? 'dock:signout' : 'dock:lock'));
  };
  const handlePrivacy = () => {
    onLeave?.();
    window.dispatchEvent(new Event('dock:privacy'));
  };

  return (
    <>
      <div className="sidebar-actions">
        <button type="button" className="btn btn-primary sidebar-create" onClick={onCreateInvoice}>
          <Icon name="plus" size={16} />
          Nová faktura
        </button>
        <button type="button" className="command-trigger" onClick={onOpenCommand}>
          <Icon name="search" size={16} />
          <span>Přejít na…</span>
          <kbd>Ctrl K</kbd>
        </button>
      </div>

      <nav className="nav" aria-label="Hlavní menu">
        {navigationGroups(navigation).map((group) => (
          <div
            key={group.label ?? 'main'}
            className="nav-group"
            role="group"
            aria-label={group.label ?? undefined}
          >
            {group.label && <span className="nav-group-label">{group.label}</span>}
            {group.items.map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={activeScreen === value ? 'active' : undefined}
                aria-current={activeScreen === value ? 'page' : undefined}
                onClick={() => onNavigate(value)}
              >
                <Icon name={screenIcons[value]} />
                {label}
              </button>
            ))}
          </div>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <button type="button" onClick={onOpenHelp}>
          <Icon name="help" />
          Nápověda
        </button>
        {accountId && (
          <button type="button" onClick={onAccount}>
            <Icon name="cloud" />
            Účet
          </button>
        )}
        <button type="button" onClick={handlePrivacy}>
          <Icon name="shield" />
          Nastavení soukromí
        </button>
        <button type="button" onClick={handleClose}>
          <Icon name={accountId ? 'logout' : 'lock'} />
          {accountId ? 'Odhlásit se' : 'Zavřít evidenci'}
        </button>
        <div className="sidebar-meta">
          <ThemeToggle />
          <span>Verze 0.3.0</span>
        </div>
      </div>
    </>
  );
}

/** Desktop shows the rail; narrower screens a top bar whose menu button opens the same rail. */
export function Sidebar(props: SidebarProps) {
  const { navigation, workspaceScreen, menuOpen, onMenuOpenChange, ...content } = props;
  const drawer = useRef<HTMLDialogElement>(null);
  const title = navigation.find(([key]) => key === workspaceScreen)?.[1] ?? 'Tvůj Doklad';

  useEffect(() => {
    const element = drawer.current;
    if (!element) return;
    if (menuOpen && !element.open) element.showModal();
    if (!menuOpen && element.open) element.close();
  }, [menuOpen]);

  const closeThen =
    <Arguments extends unknown[]>(action: (...values: Arguments) => void) =>
    (...values: Arguments) => {
      onMenuOpenChange(false);
      action(...values);
    };

  return (
    <>
      <header className="topbar">
        <button
          type="button"
          className="btn btn-icon topbar-menu"
          aria-label="Otevřít menu"
          aria-expanded={menuOpen}
          onClick={() => onMenuOpenChange(true)}
        >
          <Icon name="menu" size={20} />
        </button>
        <span className="topbar-title">{title}</span>
        <button
          type="button"
          className="btn btn-icon"
          aria-label="Nová faktura"
          onClick={content.onCreateInvoice}
        >
          <Icon name="plus" size={20} />
        </button>
      </header>

      <aside className="sidebar">
        <Brand />
        <SidebarContent navigation={navigation} {...content} />
      </aside>

      <dialog
        ref={drawer}
        className="drawer drawer-left sidebar-drawer"
        aria-label="Menu"
        onClose={() => onMenuOpenChange(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) onMenuOpenChange(false);
        }}
      >
        {menuOpen && (
          <div className="sidebar sidebar-in-drawer">
            <div className="sidebar-drawer-head">
              <Brand />
              <button
                type="button"
                className="btn btn-icon"
                aria-label="Zavřít menu"
                onClick={() => onMenuOpenChange(false)}
              >
                <Icon name="close" />
              </button>
            </div>
            <SidebarContent
              navigation={navigation}
              activeScreen={content.activeScreen}
              onNavigate={closeThen(content.onNavigate)}
              onCreateInvoice={closeThen(content.onCreateInvoice)}
              onOpenCommand={closeThen(content.onOpenCommand)}
              onOpenHelp={closeThen(content.onOpenHelp)}
              onAccount={closeThen(content.onAccount)}
              onLeave={() => onMenuOpenChange(false)}
            />
          </div>
        )}
      </dialog>
    </>
  );
}

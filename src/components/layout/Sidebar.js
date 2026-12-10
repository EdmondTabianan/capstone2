import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { BarChart3, Boxes, LayoutDashboard, LogOut, Package, Settings, Truck } from 'lucide-react';
import "../../assets/css/Sidebar.css";

const links = [
  { to: '/dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { to: '/product', label: 'Product', Icon: Package },
  { to: '/Bales', label: 'Bales', Icon: Boxes },
  { to: '/supplier', label: 'Supplier', Icon: Truck },
  { to: '/income-report', label: 'Income Report', Icon: BarChart3 },
  { to: '/settings', label: 'Settings', Icon: Settings },
];

function Sidebar({ user, onLogout, isLoggingOut }) {
  const [isOpen, setIsOpen] = useState(false);
  const visibleLinks = user?.role === 'Admin'
    ? links
    : links.filter(({ to }) => !['/income-report', '/settings'].includes(to));

  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, []);

  return (
    <>
      <header className="mobile-header">
        <button
          type="button"
          className={`sidebar-toggle ${isOpen ? 'open' : ''}`}
          aria-label={isOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={isOpen}
          aria-controls="sidebar-navigation"
          onClick={() => setIsOpen((open) => !open)}
        >
          <span />
          <span />
          <span />
        </button>
        <span className="mobile-header-title">INVENTORY SYSTEM</span>
      </header>

      {isOpen && (
        <button
          type="button"
          className="sidebar-overlay"
          aria-label="Close navigation menu"
          onClick={() => setIsOpen(false)}
        />
      )}

      <aside
        id="sidebar-navigation"
        className={`sidebar ${isOpen ? 'open' : ''}`}
      >
        <div className="sidebar-brand">
          <span className="brand-title">INVENTORY</span>
          <span className="brand-title">SYSTEM</span>
        </div>

        <nav className="sidebar-nav">
          {visibleLinks.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setIsOpen(false)}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <span className="nav-icon" aria-hidden="true">
                <Icon size={18} strokeWidth={2} />
              </span>
              {label}
            </NavLink>
          ))}
          {user?.role === 'Staff' && (
            <button
              type="button"
              className="nav-item nav-action"
              onClick={() => {
                setIsOpen(false);
                onLogout();
              }}
              disabled={isLoggingOut}
            >
              <span className="nav-icon" aria-hidden="true">
                <LogOut size={18} strokeWidth={2} />
              </span>
              {isLoggingOut ? 'Logging out...' : 'Log out'}
            </button>
          )}
        </nav>
      </aside>
    </>
  );
}

export default Sidebar;

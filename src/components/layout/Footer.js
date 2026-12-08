import { Link } from 'react-router-dom';
import '../../assets/css/Footer.css';

function Footer({ user, onLogout, isLoggingOut }) {
  return (
    <footer className="app-footer">
      <div className="footer-main">
        <div className="footer-brand">
          <p className="footer-eyebrow">Powered by: Project Z</p>
          <p className="footer-title">Lesly's RTW &amp; Ukay Boutique</p>
          <p className="footer-description">
            Inventory and profit monitoring for everyday boutique operations.
          </p>
        </div>

        <div className="footer-system">
          <p className="footer-heading">Inventory &amp; Reports</p>
          <p className="footer-description">
            Keep stock organized and review business performance in one place.
          </p>
        </div>

        {user?.role === 'Staff' && (
          <div className="footer-account">
            <p className="footer-heading">Staff account</p>
            <Link to="/settings">Settings</Link>
            <button type="button" onClick={onLogout} disabled={isLoggingOut}>
              {isLoggingOut ? 'Logging out...' : 'Log out'}
            </button>
          </div>
        )}
      </div>

      <div className="footer-bottom">
        <p>&copy; {new Date().getFullYear()} Lesly's RTW &amp; Ukay Boutique.</p>
        <p>Inventory and Profit Monitoring System</p>
      </div>
    </footer>
  );
}

export default Footer;
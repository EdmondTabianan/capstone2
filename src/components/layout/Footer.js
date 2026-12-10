import '../../assets/css/Footer.css';

function Footer() {
  return (
    <footer className="app-footer">
      <p className="footer-credit">Powered by: Project Z</p>
      <p className="footer-title">Lesly's RTW &amp; Ukay Boutique</p>
      <p className="footer-copyright">&copy; {new Date().getFullYear()} Project Z</p>
    </footer>
  );
}

export default Footer;
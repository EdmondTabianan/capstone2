import { useEffect, useState } from 'react';
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';
import { apiRequest } from '../services.js/Api';
import Sidebar from './layout/Sidebar';
import Loading from './layout/Loading';
import Dashboard from './pages/Dashboard';
import Products from './pages/Products';
import Bales from './pages/Bales';
import Supplier from './pages/Supplier';
import IncomeReport from './pages/IncomeReport';
import Settings from './pages/Settings';
import LogIn from './pages/LogIn';
import pageRoutes from '../data/pages.json';

const componentMap = {
  Dashboard,
  Products,
  Bales,
  Supplier,
  IncomeReport,
  Settings,
};

const pages = pageRoutes.reduce((acc, { slug, component }) => {
  acc[slug] = component;
  return acc;
}, {});

function PageBySlug({ user }) {
  const { slug = 'dashboard' } = useParams();
  const normalizedSlug = String(slug).toLowerCase();
  const pageName = pages[normalizedSlug] || 'Dashboard';
  const PageComponent = componentMap[pageName] || Dashboard;

  if (user?.role !== 'Admin' && ['IncomeReport', 'Settings'].includes(pageName)) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <main className="page-shell">
      <PageComponent />
    </main>
  );
}

function RequireAuth({ user, isCheckingSession }) {
  const location = useLocation();
  if (isCheckingSession) return <Loading message="Checking your session..." />;
  return user ? <Outlet /> : <Navigate to="/login" state={{ from: location }} replace />;
}

function RequireAdmin({ user, children }) {
  return user?.role === 'Admin' ? children : <Navigate to="/dashboard" replace />;
}

function ProtectedLayout({ user, onLogout, isLoggingOut }) {
  return (
    <div className="app-layout">
      <Sidebar user={user} onLogout={onLogout} />
      <div className="main-content">
        <Outlet context={{ user, onLogout, isLoggingOut }} />
      </div>
      {isLoggingOut && <Loading message="Logging out..." />}
    </div>
  );
}

function LoginRoute({ user, onLogin, isCheckingSession }) {
  if (isCheckingSession) return <Loading message="Checking your session..." />;
  return user ? <Navigate to="/dashboard" replace /> : <LogIn onLogin={onLogin} />;
}

function SlugResolver() {
  const [user, setUser] = useState(null);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [sessionError, setSessionError] = useState('');
  const [sessionCheckAttempt, setSessionCheckAttempt] = useState(0);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;

    apiRequest('API/session')
      .then((response) => {
        if (!response?.user) {
          throw new Error('Session response did not include a user profile.');
        }
        if (active) setUser(response.user);
      })
      .catch((error) => {
        if (!active) return;
        if (error.status === 401) {
          setUser(null);
          return;
        }
        setSessionError(error.message || 'Unable to verify your session.');
      })
      .finally(() => {
        if (active) setIsCheckingSession(false);
      });

    return () => {
      active = false;
    };
  }, [sessionCheckAttempt]);

  async function handleLogout() {
    setIsLoggingOut(true);
    try {
      await apiRequest('API/logout', { method: 'POST' });
    } catch (error) {
      console.error('Unable to close the backend session:', error);
    } finally {
      setUser(null);
      setIsLoggingOut(false);
      navigate('/login', { replace: true });
    }
  }

  if (sessionError) {
    return (
      <main className="login-screen">
        <section className="login-card" aria-labelledby="session-error-title">
          <h1 id="session-error-title">Unable to verify your session</h1>
          <p className="login-subtitle">{sessionError}</p>
          <button
            className="login-submit"
            type="button"
            onClick={() => {
              setSessionError('');
              setIsCheckingSession(true);
              setSessionCheckAttempt((attempt) => attempt + 1);
            }}
          >
            Try again
          </button>
        </section>
      </main>
    );
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={
          <LoginRoute
            user={user}
            onLogin={setUser}
            isCheckingSession={isCheckingSession}
          />
        }
      />
      <Route element={<RequireAuth user={user} isCheckingSession={isCheckingSession} />}>
        <Route element={<ProtectedLayout user={user} onLogout={handleLogout} isLoggingOut={isLoggingOut} />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/home" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/product" element={<Products />} />
          <Route path="/Bales" element={<Bales />} />
          <Route path="/supplier" element={<Supplier />} />
          <Route
            path="/income-report"
            element={
              <RequireAdmin user={user}>
                <IncomeReport />
              </RequireAdmin>
            }
          />
          <Route
            path="/settings"
            element={
              <RequireAdmin user={user}>
                <Settings />
              </RequireAdmin>
            }
          />
          <Route path="/:slug" element={<PageBySlug user={user} />} />
        </Route>
      </Route>
      <Route
        path="*"
        element={
          isCheckingSession ? (
            <Loading message="Checking your session..." />
          ) : (
            <Navigate to={user ? '/dashboard' : '/login'} replace />
          )
        }
      />
    </Routes>
  );
}

function RoutedSlugResolver() {
  return (
    <BrowserRouter>
      <SlugResolver />
    </BrowserRouter>
  );
}

export default RoutedSlugResolver;

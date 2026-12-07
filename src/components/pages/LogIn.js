import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { apiRequest } from "../../services.js/Api";
import Loading from "../layout/Loading";
import "../../assets/css/LogIn.css";

function LogIn({ onLogin }) {
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const response = await apiRequest("API/login", {
        method: "POST",
        body: { login: login.trim(), password },
      });

      if (!response?.user) {
        throw new Error("Login response did not include a user profile.");
      }

      onLogin(response.user);
      const requestedPath = location.state?.from?.pathname;
      navigate(requestedPath && requestedPath !== "/login" ? requestedPath : "/dashboard", {
        replace: true,
      });
    } catch (requestError) {
      setError(requestError.message || "Unable to log in. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="login-screen">
      {isSubmitting && <Loading message="Signing in..." />}
      <section className="login-card" aria-labelledby="login-title">
        <div className="login-brand-mark" aria-hidden="true">L</div>
        <p className="login-eyebrow">LESLY'S RTW & UKAY BOUTIQUE</p>
        <h1 id="login-title">Welcome back</h1>
        <p className="login-subtitle">Sign in to manage your inventory and reports.</p>

        <form className="login-form" onSubmit={handleSubmit}>
          <div className="login-field">
            <label htmlFor="login-identifier">Username or email</label>
            <input
              id="login-identifier"
              name="login"
              type="text"
              autoComplete="username"
              value={login}
              onChange={(event) => setLogin(event.target.value)}
              placeholder="Enter your username or email"
              required
              disabled={isSubmitting}
            />
          </div>

          <div className="login-field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              required
              disabled={isSubmitting}
            />
          </div>

          {error && (
            <p className="login-error" role="alert">
              {error}
            </p>
          )}

          <button className="login-submit" type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <p className="login-footnote">Use the account credentials provided by your administrator.</p>
      </section>
    </main>
  );
}

export default LogIn;
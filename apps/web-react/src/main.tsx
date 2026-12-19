import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

type User = { id: string; email: string; role: string; createdAt?: string };
type ApiResult = { data?: { accessToken?: string; user?: User }; error?: { message: string } };

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function callApi(path: string, init: RequestInit = {}): Promise<ApiResult> {
    const response = await fetch(`/api/v1${path}`, { ...init, credentials: "include", headers: { "Content-Type": "application/json", ...(init.headers ?? {}) } });
    const result = await response.json() as ApiResult;
    if (!response.ok) throw new Error(result.error?.message ?? "Request failed");
    return result;
  }

  async function loadProfile(accessToken: string) {
    const response = await fetch("/api/v1/me", { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!response.ok) throw new Error("Session expired");
    const result = await response.json() as { data: User };
    setUser(result.data);
  }

  useEffect(() => {
    void callApi("/auth/refresh", { method: "POST" }).then(async (result) => {
      const freshToken = result.data?.accessToken;
      if (freshToken) { setToken(freshToken); await loadProfile(freshToken); }
    }).catch(() => undefined);
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const result = await callApi(`/auth/${register ? "register" : "login"}`, { method: "POST", body: JSON.stringify({ email, password }) });
      const accessToken = result.data?.accessToken ?? "";
      setToken(accessToken);
      if (result.data?.user) setUser(result.data.user);
      else await loadProfile(accessToken);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to sign in"); }
    finally { setBusy(false); }
  }

  async function logout() {
    await callApi("/auth/logout", { method: "POST" }).catch(() => undefined);
    setToken(""); setUser(null);
  }

  return <main>
    <header><a className="brand" href="/">✳ <span>AURORA</span></a><span className="status"><i/> PLATFORM ONLINE</span></header>
    {!user ? <div className="layout"><div className="hero"><p className="eyebrow">YOUR WORKSPACE, IN FOCUS</p><h1>Build with<br/><span>clarity.</span></h1><p className="intro">A secure home for your projects, teams, and platform activity.</p><div className="hero-meta"><b>01</b><span>ONE WORKSPACE<br/>A clear view of everything that matters.</span></div></div>
      <section className="card"><p className="eyebrow">WELCOME TO AURORA</p><h2>{register ? "Create your account" : "Sign in to continue"}</h2><p className="muted">{register ? "Start your workspace with a secure account." : "Your workspace is ready when you are."}</p><form onSubmit={submit}><label>Email address<input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com"/></label><label>Password<input required minLength={10} type="password" autoComplete={register ? "new-password" : "current-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 10 characters"/></label>{error && <p className="error" role="alert">{error}</p>}<button disabled={busy}>{busy ? "Please wait…" : register ? "Create account →" : "Sign in →"}</button></form><p className="switch">{register ? "Already have an account?" : "New to Aurora?"} <button className="link" onClick={() => { setRegister(!register); setError(""); }}>{register ? "Sign in" : "Create an account"}</button></p><p className="secure">⌑ &nbsp; Protected with encrypted session tokens</p></section></div>
      : <section className="dashboard"><div><p className="eyebrow">YOUR WORKSPACE</p><h1>Good to see you,<br/><span>{user.email.split("@")[0]}.</span></h1><p className="intro">You’re signed in and your API session is active.</p></div><article><p className="eyebrow">ACCOUNT</p><h2>{user.email}</h2><p className="muted">Role <strong>{user.role}</strong></p><p className="muted">Access token held in memory · refresh session stored securely</p><button onClick={logout}>Sign out</button></article><div className="feature"><span>✳</span><div><b>Your portal is connected</b><p>This view loaded from the protected <code>/api/v1/me</code> endpoint.</p></div><i>LIVE</i></div></section>}
    <footer><span>© 2025 AURORA PLATFORM</span><span>BUILT FOR WHAT’S NEXT</span></footer>
  </main>;
}

createRoot(document.getElementById("root")!).render(<React.StrictMode><App /></React.StrictMode>);

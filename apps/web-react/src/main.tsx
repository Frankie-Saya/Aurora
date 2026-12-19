import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

type User = { id: string; email: string; role: string; createdAt?: string };
type ApiResult = { data?: { accessToken?: string; user?: User }; error?: { message: string } };
type Project = { id: string; name: string; description: string; status: string; updatedAt: string };

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState("");
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectName, setProjectName] = useState("");
  const [projectError, setProjectError] = useState("");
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
    const projectResponse = await fetch("/api/v1/projects", { headers: { Authorization: `Bearer ${accessToken}` } });
    if (projectResponse.ok) setProjects((await projectResponse.json() as { data: Project[] }).data);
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
    setToken(""); setUser(null); setProjects([]);
  }

  async function createProject(event: React.FormEvent) {
    event.preventDefault(); setProjectError("");
    try {
      const response = await fetch("/api/v1/projects", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ name: projectName }) });
      const result = await response.json() as { data?: Project; error?: { message: string } };
      if (!response.ok || !result.data) throw new Error(result.error?.message ?? "Could not create project");
      setProjects(current => [result.data!, ...current]); setProjectName("");
    } catch (cause) { setProjectError(cause instanceof Error ? cause.message : "Could not create project"); }
  }

  return <main>
    <header><a className="brand" href="/">✳ <span>AURORA</span></a><span className="status"><i/> PLATFORM ONLINE</span></header>
    {!user ? <div className="layout"><div className="hero"><p className="eyebrow">YOUR WORKSPACE, IN FOCUS</p><h1>Build with<br/><span>clarity.</span></h1><p className="intro">A secure home for your projects, teams, and platform activity.</p><div className="hero-meta"><b>01</b><span>ONE WORKSPACE<br/>A clear view of everything that matters.</span></div></div>
      <section className="card"><p className="eyebrow">WELCOME TO AURORA</p><h2>{register ? "Create your account" : "Sign in to continue"}</h2><p className="muted">{register ? "Start your workspace with a secure account." : "Your workspace is ready when you are."}</p><form onSubmit={submit}><label>Email address<input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com"/></label><label>Password<input required minLength={10} type="password" autoComplete={register ? "new-password" : "current-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 10 characters"/></label>{error && <p className="error" role="alert">{error}</p>}<button disabled={busy}>{busy ? "Please wait…" : register ? "Create account →" : "Sign in →"}</button></form><p className="switch">{register ? "Already have an account?" : "New to Aurora?"} <button className="link" onClick={() => { setRegister(!register); setError(""); }}>{register ? "Sign in" : "Create an account"}</button></p><p className="secure">⌑ &nbsp; Protected with encrypted session tokens</p></section></div>
      : <section className="dashboard"><div><p className="eyebrow">YOUR WORKSPACE</p><h1>Good to see you,<br/><span>{user.email.split("@")[0]}.</span></h1><p className="intro">You’re signed in and your API session is active.</p></div><article><p className="eyebrow">ACCOUNT</p><h2>{user.email}</h2><p className="muted">Role <strong>{user.role}</strong></p><p className="muted">Access token held in memory · refresh session stored securely</p><button onClick={logout}>Sign out</button></article><div className="projects"><div className="projects-heading"><div><p className="eyebrow">YOUR PROJECTS</p><h2>Make room for what’s next.</h2></div><span>{projects.length.toString().padStart(2, "0")} ACTIVE</span></div><form className="project-create" onSubmit={createProject}><input aria-label="Project name" required minLength={2} maxLength={80} value={projectName} onChange={e => setProjectName(e.target.value)} placeholder="Name a project…"/><button>Create project <span>→</span></button></form>{projectError && <p className="error" role="alert">{projectError}</p>}<div className="project-list">{projects.length ? projects.map(project => <article className="project" key={project.id}><div className="project-icon">✳</div><div><b>{project.name}</b><p>{project.description || "Your next idea starts here."}</p></div><span className={`project-status ${project.status}`}>{project.status}</span></article>) : <p className="empty">Your project space is ready. Create a project to get started.</p>}</div></div><div className="feature"><span>✳</span><div><b>Your portal is connected</b><p>Your projects are stored in PostgreSQL and scoped to your account.</p></div><i>LIVE</i></div></section>}
    <footer><span>© 2025 AURORA PLATFORM</span><span>BUILT FOR WHAT’S NEXT</span></footer>
  </main>;
}

createRoot(document.getElementById("root")!).render(<React.StrictMode><App /></React.StrictMode>);

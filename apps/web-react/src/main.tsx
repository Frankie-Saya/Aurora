import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

type User = { id: string; email: string; role: string; createdAt?: string; displayName?: string; phoneNumber?: string | null; avatarUrl?: string | null; mfaEnabled?: boolean };
type ApiResult = { data?: { accessToken?: string; user?: User; [key: string]: any }; error?: { code?: string; message: string } };
type Project = { id: string; name: string; description: string; status: "planned" | "active" | "complete" | "archived"; updatedAt: string };
type ProjectStatus = Project["status"];

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState("");
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectName, setProjectName] = useState("");
  const [projectDescription, setProjectDescription] = useState("");
  const [projectQuery, setProjectQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | ProjectStatus>("all");
  const [projectBusy, setProjectBusy] = useState(false);
  const [projectError, setProjectError] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [mfaChallenge, setMfaChallenge] = useState(false);
  const [mfaCode, setMfaCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [accountMessage, setAccountMessage] = useState("");
  const [accountError, setAccountError] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [mfaSetupPassword, setMfaSetupPassword] = useState("");
  const [mfaSetup, setMfaSetup] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [mfaSetupCode, setMfaSetupCode] = useState("");
  const [mfaRecoveryCodes, setMfaRecoveryCodes] = useState<string[]>([]);
  const [mfaDisablePassword, setMfaDisablePassword] = useState("");
  const [mfaDisableCode, setMfaDisableCode] = useState("");

  async function callApi(path: string, init: RequestInit = {}): Promise<ApiResult> {
    const response = await fetch(`/api/v1${path}`, { ...init, credentials: "include", headers: { "Content-Type": "application/json", ...(init.headers ?? {}) } });
    const result = await response.json() as ApiResult;
    if (!response.ok) {
      const cause = new Error(result.error?.message ?? "Request failed") as Error & { code?: string };
      cause.code = result.error?.code;
      throw cause;
    }
    return result;
  }

  async function loadProfile(accessToken: string) {
    const response = await fetch("/api/v1/me", { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!response.ok) throw new Error("Session expired");
    const result = await response.json() as { data: User };
    setUser(result.data);
    setDisplayName(result.data.displayName ?? ""); setPhoneNumber(result.data.phoneNumber ?? ""); setAvatarUrl(result.data.avatarUrl ?? "");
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
      const result = await callApi(`/auth/${register ? "register" : "login"}`, { method: "POST", body: JSON.stringify({ email, password, ...(!register && mfaChallenge ? { totpCode: mfaCode } : {}) }) });
      const accessToken = result.data?.accessToken ?? "";
      setToken(accessToken);
      setMfaChallenge(false); setMfaCode(""); await loadProfile(accessToken);
    } catch (cause) {
      if (cause instanceof Error && "code" in cause && cause.code === "MFA_REQUIRED") setMfaChallenge(true);
      setError(cause instanceof Error ? cause.message : "Unable to sign in");
    }
    finally { setBusy(false); }
  }

  async function logout() {
    await callApi("/auth/logout", { method: "POST" }).catch(() => undefined);
    setToken(""); setUser(null); setProjects([]);
  }

  async function createProject(event: React.FormEvent) {
    event.preventDefault(); setProjectError("");
    try {
      setProjectBusy(true);
      const response = await fetch("/api/v1/projects", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ name: projectName, description: projectDescription }) });
      const result = await response.json() as { data?: Project; error?: { message: string } };
      if (!response.ok || !result.data) throw new Error(result.error?.message ?? "Could not create project");
      setProjects(current => [result.data!, ...current]); setProjectName(""); setProjectDescription("");
    } catch (cause) { setProjectError(cause instanceof Error ? cause.message : "Could not create project"); }
    finally { setProjectBusy(false); }
  }

  async function saveProfile(event: React.FormEvent) {
    event.preventDefault(); setAccountError(""); setAccountMessage("");
    try {
      const result = await callApi("/me", { method: "PATCH", body: JSON.stringify({ displayName, phoneNumber, avatarUrl }) });
      setUser(current => current ? { ...current, ...(result.data as Partial<User>) } : current); setAccountMessage("Profile saved.");
    } catch (cause) { setAccountError(cause instanceof Error ? cause.message : "Could not save profile"); }
  }

  async function updatePassword(event: React.FormEvent) {
    event.preventDefault(); setAccountError(""); setAccountMessage("");
    try {
      await callApi("/me/password", { method: "POST", body: JSON.stringify({ currentPassword, newPassword }) });
      setToken(""); setUser(null); setProjects([]); setCurrentPassword(""); setNewPassword(""); setError("Password changed. Sign in with your new password.");
    } catch (cause) { setAccountError(cause instanceof Error ? cause.message : "Could not change password"); }
  }

  async function beginMfaSetup(event: React.FormEvent) {
    event.preventDefault(); setAccountError(""); setAccountMessage("");
    try {
      const result = await callApi("/me/mfa/setup", { method: "POST", body: JSON.stringify({ currentPassword: mfaSetupPassword }) });
      setMfaSetup(result.data as { secret: string; otpauthUri: string }); setMfaSetupPassword("");
    } catch (cause) { setAccountError(cause instanceof Error ? cause.message : "Could not start two-factor setup"); }
  }

  async function enableMfa(event: React.FormEvent) {
    event.preventDefault(); setAccountError("");
    try {
      const result = await callApi("/me/mfa/enable", { method: "POST", body: JSON.stringify({ code: mfaSetupCode }) });
      setMfaRecoveryCodes((result.data?.recoveryCodes as string[]) ?? []); setMfaSetup(null); setMfaSetupCode("");
      if (user) setUser({ ...user, mfaEnabled: true }); setAccountMessage("Two-factor authentication is enabled. Save these recovery codes now.");
    } catch (cause) { setAccountError(cause instanceof Error ? cause.message : "Could not enable two-factor authentication"); }
  }

  async function disableMfa(event: React.FormEvent) {
    event.preventDefault(); setAccountError(""); setAccountMessage("");
    try {
      await callApi("/me/mfa/disable", { method: "POST", body: JSON.stringify({ currentPassword: mfaDisablePassword, code: mfaDisableCode }) });
      if (user) setUser({ ...user, mfaEnabled: false }); setMfaDisablePassword(""); setMfaDisableCode(""); setMfaRecoveryCodes([]); setAccountMessage("Two-factor authentication is disabled.");
    } catch (cause) { setAccountError(cause instanceof Error ? cause.message : "Could not disable two-factor authentication"); }
  }

  async function changeProjectStatus(projectId: string, status: ProjectStatus) {
    setProjectError("");
    try {
      const response = await fetch(`/api/v1/projects/${projectId}`, { method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ status }) });
      const result = await response.json() as { data?: Project; error?: { message: string } };
      if (!response.ok || !result.data) throw new Error(result.error?.message ?? "Could not update project");
      setProjects(current => current.map(project => project.id === projectId ? result.data! : project));
    } catch (cause) { setProjectError(cause instanceof Error ? cause.message : "Could not update project"); }
  }

  async function deleteProject(project: Project) {
    if (!window.confirm(`Delete “${project.name}”? This action cannot be undone.`)) return;
    setProjectError("");
    try {
      const response = await fetch(`/api/v1/projects/${project.id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) {
        const result = await response.json() as { error?: { message: string } };
        throw new Error(result.error?.message ?? "Could not delete project");
      }
      setProjects(current => current.filter(item => item.id !== project.id));
    } catch (cause) { setProjectError(cause instanceof Error ? cause.message : "Could not delete project"); }
  }

  const visibleProjects = projects.filter(project =>
    (statusFilter === "all" || project.status === statusFilter)
    && `${project.name} ${project.description}`.toLowerCase().includes(projectQuery.trim().toLowerCase())
  );

  return <main>
    <header><a className="brand" href="/">✳ <span>AURORA</span></a><span className="status"><i/> PLATFORM ONLINE</span></header>
    {!user ? <div className="layout"><div className="hero"><p className="eyebrow">YOUR WORKSPACE, IN FOCUS</p><h1>Build with<br/><span>clarity.</span></h1><p className="intro">A secure home for your projects, teams, and platform activity.</p><div className="hero-meta"><b>01</b><span>ONE WORKSPACE<br/>A clear view of everything that matters.</span></div></div>
      <section className="card"><p className="eyebrow">WELCOME TO AURORA</p><h2>{register ? "Create your account" : "Sign in to continue"}</h2><p className="muted">{register ? "Start your workspace with a secure account." : "Your workspace is ready when you are."}</p><form onSubmit={submit}><label>Email address<input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com"/></label><label>Password<input required minLength={10} type="password" autoComplete={register ? "new-password" : "current-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 10 characters"/></label>{mfaChallenge && !register && <label>Authenticator or recovery code<input required autoComplete="one-time-code" value={mfaCode} onChange={e => setMfaCode(e.target.value)} placeholder="6 digit code"/></label>}{error && <p className="error" role="alert">{error}</p>}<button disabled={busy}>{busy ? "Please wait…" : register ? "Create account →" : "Sign in →"}</button></form><p className="switch">{register ? "Already have an account?" : "New to Aurora?"} <button className="link" onClick={() => { setRegister(!register); setMfaChallenge(false); setError(""); }}>{register ? "Sign in" : "Create an account"}</button></p><p className="secure">⌑ &nbsp; Protected with encrypted session tokens</p></section></div>
      : <section className="dashboard"><div><p className="eyebrow">YOUR WORKSPACE</p><h1>Good to see you,<br/><span>{user.displayName || user.email.split("@")[0]}.</span></h1><p className="intro">You’re signed in and your API session is active.</p></div><article><p className="eyebrow">ACCOUNT</p>{user.avatarUrl ? <img className="account-avatar" src={user.avatarUrl} alt="Profile"/> : <div className="account-avatar account-avatar-empty">{(user.displayName || user.email).slice(0, 1).toUpperCase()}</div>}<h2>{user.email}</h2><p className="muted">Role <strong>{user.role}</strong></p><p className="muted">Two-factor authentication <strong>{user.mfaEnabled ? "On" : "Off"}</strong></p><button onClick={logout}>Sign out</button></article>
        <div className="account-settings"><article className="settings-card"><p className="eyebrow">PROFILE</p><h2>Account details</h2><form onSubmit={saveProfile}><label>Display name<input maxLength={80} value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="How should we greet you?"/></label><label>Phone number<input type="tel" maxLength={32} value={phoneNumber} onChange={e => setPhoneNumber(e.target.value)} placeholder="+1 555 123 4567"/></label><label>Profile image URL<input type="url" value={avatarUrl} onChange={e => setAvatarUrl(e.target.value)} placeholder="https://example.com/photo.jpg"/></label><button>Save profile</button></form></article>
          <article className="settings-card"><p className="eyebrow">SECURITY</p><h2>Two-factor authentication</h2><p className="muted">Use an authenticator app for a one-time code at sign-in.</p>{mfaRecoveryCodes.length > 0 && <div className="recovery-codes"><b>Save these recovery codes now</b><p>Each code can be used once. They will not be shown again.</p><code>{mfaRecoveryCodes.join("\n")}</code><button className="secondary-button" onClick={() => setMfaRecoveryCodes([])}>I saved these codes</button></div>}{!user.mfaEnabled && !mfaSetup && <form onSubmit={beginMfaSetup}><label>Current password<input required type="password" value={mfaSetupPassword} onChange={e => setMfaSetupPassword(e.target.value)}/></label><button>Set up authenticator</button></form>}{mfaSetup && <form onSubmit={enableMfa}><p className="muted">Add this key to your authenticator app, then enter its six-digit code.</p><code className="totp-secret">{mfaSetup.secret}</code><label>Verification code<input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={mfaSetupCode} onChange={e => setMfaSetupCode(e.target.value)}/></label><button>Enable two-factor authentication</button></form>}{user.mfaEnabled && <form onSubmit={disableMfa}><label>Current password<input required type="password" value={mfaDisablePassword} onChange={e => setMfaDisablePassword(e.target.value)}/></label><label>Authenticator code<input required inputMode="numeric" autoComplete="one-time-code" value={mfaDisableCode} onChange={e => setMfaDisableCode(e.target.value)} placeholder="6 digit code"/></label><button className="danger-button">Disable two-factor authentication</button></form>}</article>
          <article className="settings-card"><p className="eyebrow">PASSWORD</p><h2>Change password</h2><form onSubmit={updatePassword}><label>Current password<input required type="password" autoComplete="current-password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)}/></label><label>New password<input required minLength={10} maxLength={128} type="password" autoComplete="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="At least 10 characters"/></label><button>Change password</button></form></article>
          {(accountMessage || accountError) && <p className={accountError ? "error account-feedback" : "success account-feedback"} role="status">{accountError || accountMessage}</p>}
        </div>
        <div className="projects"><div className="projects-heading"><div><p className="eyebrow">YOUR PROJECTS</p><h2>Make room for what’s next.</h2></div><span>{projects.length.toString().padStart(2, "0")} TOTAL</span></div><form className="project-create" onSubmit={createProject}><input aria-label="Project name" required minLength={2} maxLength={80} value={projectName} onChange={e => setProjectName(e.target.value)} placeholder="Name a project…"/><input aria-label="Project description" maxLength={500} value={projectDescription} onChange={e => setProjectDescription(e.target.value)} placeholder="Add a short description (optional)"/><button disabled={projectBusy}>{projectBusy ? "Creating…" : "Create project →"}</button></form><div className="project-tools"><input aria-label="Search projects" type="search" value={projectQuery} onChange={e => setProjectQuery(e.target.value)} placeholder="Search projects…"/><label>Status<select value={statusFilter} onChange={e => setStatusFilter(e.target.value as "all" | ProjectStatus)}><option value="all">All statuses</option><option value="planned">Planned</option><option value="active">Active</option><option value="complete">Complete</option><option value="archived">Archived</option></select></label></div>{projectError && <p className="error" role="alert">{projectError}</p>}<div className="project-list">{visibleProjects.length ? visibleProjects.map(project => <article className="project" key={project.id}><div className="project-icon">✳</div><div className="project-copy"><b>{project.name}</b><p>{project.description || "Your next idea starts here."}</p></div><select className={`project-status ${project.status}`} aria-label={`Status for ${project.name}`} value={project.status} onChange={e => void changeProjectStatus(project.id, e.target.value as ProjectStatus)}><option value="planned">Planned</option><option value="active">Active</option><option value="complete">Complete</option><option value="archived">Archived</option></select><button className="delete-project" aria-label={`Delete ${project.name}`} onClick={() => void deleteProject(project)}>Delete</button></article>) : <p className="empty">{projects.length ? "No projects match these filters." : "Your project space is ready. Create a project to get started."}</p>}</div></div><div className="feature"><span>✳</span><div><b>Your portal is connected</b><p>Your projects are stored in PostgreSQL and scoped to your account.</p></div><i>LIVE</i></div></section>}
    <footer><span>© 2025 AURORA PLATFORM</span><span>BUILT FOR WHAT’S NEXT</span></footer>
  </main>;
}

createRoot(document.getElementById("root")!).render(<React.StrictMode><App /></React.StrictMode>);

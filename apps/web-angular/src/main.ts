import { Component, inject, signal } from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";
import { HttpClient, provideHttpClient } from "@angular/common/http";
import { FormsModule } from "@angular/forms";
import { firstValueFrom } from "rxjs";

type User = { id: string; email: string; role: string };
type Project = { id: string; name: string; description: string; status: string; updatedAt: string };
type ApiResult<T> = { data?: T; error?: { message: string } };
type AuthData = { accessToken: string; user?: User };

@Component({
  selector: "aurora-root",
  standalone: true,
  imports: [FormsModule],
  template: `
    <main>
      <header><a class="brand" href="/">✳ AURORA</a><span>ANGULAR PORTAL</span></header>
      @if (user()) {
        <section class="dashboard">
          <div><p class="eyebrow">YOUR WORKSPACE</p><h1>Good to see you,<br><span>{{ username() }}.</span></h1><p class="intro">Your authenticated Angular portal is connected to the Aurora API.</p></div>
          <article class="account"><p class="eyebrow">ACCOUNT</p><h2>{{ user()?.email }}</h2><p class="muted">Role <strong>{{ user()?.role }}</strong></p><p class="muted">Access token held in memory · refresh session stored in an HTTP-only cookie.</p><button class="secondary" (click)="logout()">Sign out</button></article>
          <div class="projects"><div class="projects-heading"><div><p class="eyebrow">YOUR PROJECTS</p><h2>Make room for what’s next.</h2></div><span>{{ projects().length }} PROJECTS</span></div>
            <form class="project-create" (ngSubmit)="createProject()"><input name="projectName" aria-label="Project name" required minlength="2" maxlength="80" [(ngModel)]="projectName" placeholder="Name a project…"><button [disabled]="busy()">Create project →</button></form>
            @if (projectError()) { <p class="error" role="alert">{{ projectError() }}</p> }
            <div class="project-list">@for (project of projects(); track project.id) { <article class="project"><div class="project-icon">✳</div><div><b>{{ project.name }}</b><p>{{ project.description || 'Your next idea starts here.' }}</p></div><span class="project-status" [class]="'project-status ' + project.status">{{ project.status }}</span></article> } @empty { <p class="empty">Your project space is ready. Create a project to get started.</p> }</div>
          </div>
        </section>
      } @else {
        <div class="layout"><div class="hero"><p class="eyebrow">YOUR WORKSPACE, IN FOCUS</p><h1>Build with<br><span>clarity.</span></h1><p class="intro">A secure home for your projects, teams, and platform activity.</p></div>
          <section class="card"><p class="eyebrow">WELCOME TO AURORA</p><h2>{{ registering() ? 'Create your account' : 'Sign in to continue' }}</h2><p class="muted">{{ registering() ? 'Start your workspace with a secure account.' : 'Your workspace is ready when you are.' }}</p>
            <form (ngSubmit)="submit()"><label>Email address<input name="email" required type="email" autocomplete="email" [(ngModel)]="email" placeholder="you@example.com"></label><label>Password<input name="password" required minlength="10" type="password" [attr.autocomplete]="registering() ? 'new-password' : 'current-password'" [(ngModel)]="password" placeholder="At least 10 characters"></label>@if (error()) { <p class="error" role="alert">{{ error() }}</p> }<button [disabled]="busy()">{{ busy() ? 'Please wait…' : registering() ? 'Create account →' : 'Sign in →' }}</button></form>
            <p class="switch">{{ registering() ? 'Already have an account?' : 'New to Aurora?' }} <button class="link" (click)="toggleMode()">{{ registering() ? 'Sign in' : 'Create an account' }}</button></p>
          </section>
        </div>
      }
      <footer>© 2026 AURORA PLATFORM <span>ANGULAR · API V1</span></footer>
    </main>
  `
})
class AppComponent {
  private readonly http = inject(HttpClient);
  readonly user = signal<User | null>(null);
  readonly projects = signal<Project[]>([]);
  readonly busy = signal(false);
  readonly error = signal("");
  readonly projectError = signal("");
  readonly registering = signal(false);
  email = "";
  password = "";
  projectName = "";
  private accessToken = "";

  constructor() { void this.restoreSession(); }
  username() { return this.user()?.email.split("@")[0] ?? ""; }
  toggleMode() { this.registering.update(value => !value); this.error.set(""); }

  private request<T>(path: string, method = "GET", body?: unknown, authenticated = false) {
    return firstValueFrom(this.http.request<ApiResult<T>>(method, `/api/v1${path}`, {
      body, withCredentials: true,
      headers: authenticated ? { Authorization: `Bearer ${this.accessToken}` } : undefined
    }));
  }

  private async restoreSession() {
    try {
      const result = await this.request<AuthData>("/auth/refresh", "POST");
      if (result.data?.accessToken) { this.accessToken = result.data.accessToken; await this.loadWorkspace(); }
    } catch { /* A missing refresh cookie means the visitor needs to sign in. */ }
  }

  private async loadWorkspace() {
    const [profile, projects] = await Promise.all([
      this.request<User>("/me", "GET", undefined, true),
      this.request<Project[]>("/projects", "GET", undefined, true)
    ]);
    if (!profile.data) throw new Error(profile.error?.message ?? "Could not load account");
    this.user.set(profile.data); this.projects.set(projects.data ?? []);
  }

  async submit() {
    this.busy.set(true); this.error.set("");
    try {
      const result = await this.request<AuthData>(`/auth/${this.registering() ? "register" : "login"}`, "POST", { email: this.email, password: this.password });
      if (!result.data?.accessToken) throw new Error(result.error?.message ?? "Sign in failed");
      this.accessToken = result.data.accessToken; await this.loadWorkspace();
    } catch (cause) { this.error.set(cause instanceof Error ? cause.message : "Unable to sign in"); }
    finally { this.busy.set(false); }
  }

  async logout() {
    try { await this.request("/auth/logout", "POST"); }
    finally { this.accessToken = ""; this.user.set(null); this.projects.set([]); }
  }

  async createProject() {
    this.projectError.set("");
    try {
      const result = await this.request<Project>("/projects", "POST", { name: this.projectName }, true);
      if (!result.data) throw new Error(result.error?.message ?? "Could not create project");
      this.projects.update(projects => [result.data!, ...projects]); this.projectName = "";
    } catch (cause) { this.projectError.set(cause instanceof Error ? cause.message : "Could not create project"); }
  }
}

bootstrapApplication(AppComponent, { providers: [provideHttpClient()] }).catch(error => console.error(error));

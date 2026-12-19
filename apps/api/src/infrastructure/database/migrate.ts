import { sql } from "./postgres";

export async function migrate() {
  await sql`create table if not exists users (
    id uuid primary key default gen_random_uuid(),
    email text not null unique,
    password_hash text not null,
    role text not null default 'member' check (role in ('member', 'admin')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`;
  await sql`create table if not exists projects (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null references users(id) on delete cascade,
    name varchar(80) not null,
    description varchar(500) not null default '',
    status text not null default 'planned' check (status in ('planned', 'active', 'complete', 'archived')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`;
  await sql`create index if not exists projects_owner_updated_idx on projects (owner_id, updated_at desc)`;
}

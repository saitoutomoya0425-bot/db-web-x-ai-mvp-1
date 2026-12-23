-- The migration registry is operational metadata, never a public Data API table.
-- The direct database migration owner and service_role retain their existing access.
alter table public.app_schema_migrations enable row level security;
revoke all privileges on table public.app_schema_migrations from public, anon, authenticated;

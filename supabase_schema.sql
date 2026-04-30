-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- Families / Trees table
create table public.families (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  slug text unique not null,
  owner_id uuid references auth.users(id),
  created_at timestamp with time zone default now()
);

-- Persons table
create table public.persons (
  id uuid primary key default uuid_generate_v4(),
  family_id uuid references public.families(id) on delete cascade,
  first_name text not null,
  last_name text,
  gender text check (gender in ('M', 'F', 'O')),
  birth_date date,
  death_date date,
  is_living boolean default true,
  is_single boolean default true,
  email text,
  phone text,
  address text,
  bio text,
  profile_image_url text,
  created_at timestamp with time zone default now()
);

-- Relationships table
-- This handles Spouses and Parent-Child links
create table public.relationships (
  id uuid primary key default uuid_generate_v4(),
  person_id uuid references public.persons(id) on delete cascade,
  related_person_id uuid references public.persons(id) on delete cascade,
  relationship_type text check (relationship_type in ('SPOUSE', 'PARENT')),
  created_at timestamp with time zone default now(),
  -- Prevent duplicate relationships
  unique(person_id, related_person_id, relationship_type)
);

-- RLS Policies
alter table public.families enable row level security;
alter table public.persons enable row level security;
alter table public.relationships enable row level security;

-- Public read access for families (via slug)
create policy "Public can view families" on public.families
  for select using (true);

-- Public read access for persons
create policy "Public can view persons" on public.persons
  for select using (true);

-- Public read access for relationships
create policy "Public can view relationships" on public.relationships
  for select using (true);

-- Admin (owner) can do everything
create policy "Owners can manage families" on public.families
  for all using (auth.uid() = owner_id);

-- For persons and relationships, we check family ownership
create policy "Owners can manage persons" on public.persons
  for all using (
    family_id in (select id from public.families where owner_id = auth.uid())
  );

create policy "Owners can manage relationships" on public.relationships
  for all using (
    person_id in (select id from public.persons where family_id in (select id from public.families where owner_id = auth.uid()))
  );

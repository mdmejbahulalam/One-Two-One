-- 0015 · Full-text search (generated tsvector + GIN) and trigram fuzzy name matching.
-- 'simple' config: names and URLs are not English prose; avoids stemming surprises.

alter table public.clients add column search_vector tsvector generated always as (
  setweight(to_tsvector('simple', coalesce(name, '')), 'A')
  || setweight(to_tsvector('simple', coalesce(website, '')), 'B')
  || setweight(to_tsvector('simple', coalesce(industry, '')), 'C')
) stored;
create index clients_search_idx on public.clients using gin (search_vector);
create index clients_name_trgm_idx on public.clients using gin (name extensions.gin_trgm_ops);

alter table public.contacts add column search_vector tsvector generated always as (
  setweight(to_tsvector('simple', coalesce(full_name, '')), 'A')
  || setweight(to_tsvector('simple', coalesce(email::text, '')), 'B')
  || setweight(to_tsvector('simple', coalesce(title, '')), 'C')
) stored;
create index contacts_search_idx on public.contacts using gin (search_vector);
create index contacts_name_trgm_idx on public.contacts using gin (full_name extensions.gin_trgm_ops);

alter table public.projects add column search_vector tsvector generated always as (
  setweight(to_tsvector('simple', coalesce(name, '')), 'A')
  || setweight(to_tsvector('simple', coalesce(description, '')), 'C')
) stored;
create index projects_search_idx on public.projects using gin (search_vector);
create index projects_name_trgm_idx on public.projects using gin (name extensions.gin_trgm_ops);

alter table public.tasks add column search_vector tsvector generated always as (
  setweight(to_tsvector('simple', coalesce(title, '')), 'A')
  || setweight(to_tsvector('simple', coalesce(description, '')), 'C')
) stored;
create index tasks_search_idx on public.tasks using gin (search_vector);

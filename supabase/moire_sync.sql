-- =====================================================================================
-- Moire Sync : serveur de comptes et de synchronisation pour Moire (fork de Nuvio Mobile)
-- =====================================================================================
-- À coller une seule fois dans Supabase > SQL Editor > New query, puis « Run ».
-- Le script peut être relancé sans risque (il ne supprime aucune donnée).
--
-- Le serveur officiel de Nuvio n'est pas public. Ce schéma est reconstruit à partir des
-- appels que l'application fait (dossiers features/*/sync, core/sync, profiles, addons) :
-- mêmes noms de fonctions, mêmes paramètres et mêmes champs, pour que l'app fonctionne
-- comme avec Nuvio : comptes, profils (avec code PIN), addons, bibliothèque, progression,
-- épisodes vus, réglages, collections, rangées de l'accueil, identifiants des services.
--
-- Pas encore pris en charge (l'app continue de fonctionner sans) : soirées de visionnage
-- (watch party), connexion d'une TV par code, avatars et fonds « membres », suppression
-- du compte depuis l'app.
-- =====================================================================================

create extension if not exists pgcrypto with schema extensions;

-- -------------------------------------------------------------------------------------
-- Tables
-- -------------------------------------------------------------------------------------

create table if not exists public.profiles (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade,
    profile_index int not null,
    name text not null default '',
    avatar_color_hex text not null default '#1E88E5',
    avatar_id text,
    avatar_url text,
    profile_background_id text,
    profile_background_url text,
    uses_primary_addons boolean not null default false,
    uses_primary_plugins boolean not null default false,
    pin_hash text,
    pin_failed_attempts int not null default 0,
    pin_locked_until timestamptz,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (user_id, profile_index)
);

create table if not exists public.addons (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade,
    profile_id int not null,
    url text not null,
    name text,
    enabled boolean not null default true,
    sort_order int not null default 0,
    updated_at timestamptz not null default now()
);
create index if not exists addons_user_profile on public.addons (user_id, profile_id);

create table if not exists public.library_items (
    user_id uuid not null references auth.users (id) on delete cascade,
    profile_id int not null,
    content_id text not null,
    content_type text not null,
    name text not null default '',
    poster text,
    poster_shape text not null default 'POSTER',
    background text,
    logo text,
    description text,
    release_info text,
    imdb_rating real,
    genres jsonb not null default '[]'::jsonb,
    addon_base_url text,
    added_at bigint not null default 0,
    updated_at timestamptz not null default now(),
    primary key (user_id, profile_id, content_id, content_type)
);

create table if not exists public.watch_progress (
    user_id uuid not null references auth.users (id) on delete cascade,
    profile_id int not null,
    progress_key text not null,
    content_id text not null,
    content_type text not null,
    video_id text not null default '',
    season int,
    episode int,
    position bigint not null default 0,
    duration bigint not null default 0,
    last_watched bigint not null default 0,
    updated_at timestamptz not null default now(),
    primary key (user_id, profile_id, progress_key)
);

create table if not exists public.watched_items (
    user_id uuid not null references auth.users (id) on delete cascade,
    profile_id int not null,
    content_id text not null,
    content_type text not null,
    title text not null default '',
    season int,
    episode int,
    -- -1 remplace « pas de saison / pas d'épisode » pour que la clé soit unique
    season_key int generated always as (coalesce(season, -1)) stored,
    episode_key int generated always as (coalesce(episode, -1)) stored,
    watched_at bigint not null default 0,
    updated_at timestamptz not null default now(),
    primary key (user_id, profile_id, content_id, season_key, episode_key)
);

-- Journaux de modifications : l'app lit les changements depuis son dernier event_id.
create table if not exists public.sync_events (
    event_id bigserial primary key,
    user_id uuid not null,
    profile_id int not null,
    kind text not null,          -- 'library' | 'progress' | 'watched'
    operation text not null,     -- 'upsert' | 'delete'
    row_data jsonb not null,
    origin_client_id text,
    created_at timestamptz not null default now()
);
create index if not exists sync_events_lookup on public.sync_events (user_id, profile_id, kind, event_id);

create table if not exists public.settings_blobs (
    user_id uuid not null references auth.users (id) on delete cascade,
    profile_id int not null,
    platform text not null,
    settings_json jsonb not null default '{}'::jsonb,
    updated_at timestamptz not null default now(),
    primary key (user_id, profile_id, platform)
);

create table if not exists public.collections (
    user_id uuid not null references auth.users (id) on delete cascade,
    profile_id int not null,
    collections_json jsonb not null default '[]'::jsonb,
    updated_at timestamptz not null default now(),
    primary key (user_id, profile_id)
);

create table if not exists public.provider_credentials (
    user_id uuid not null references auth.users (id) on delete cascade,
    profile_id int not null,
    provider text not null,
    credential_json jsonb not null default '{}'::jsonb,
    updated_at timestamptz not null default now(),
    primary key (user_id, profile_id, provider)
);

create table if not exists public.media_servers (
    user_id uuid not null references auth.users (id) on delete cascade,
    profile_id int not null,
    servers_json jsonb not null default '[]'::jsonb,
    updated_at timestamptz not null default now(),
    primary key (user_id, profile_id)
);

create table if not exists public.devices (
    user_id uuid not null references auth.users (id) on delete cascade,
    installation_id text not null,
    client_name text,
    client_version text,
    platform text,
    device_name text,
    first_seen_at timestamptz not null default now(),
    last_seen_at timestamptz not null default now(),
    primary key (user_id, installation_id)
);

-- -------------------------------------------------------------------------------------
-- Sécurité : chacun ne voit que ses propres lignes
-- -------------------------------------------------------------------------------------

do $$
declare t text;
begin
    foreach t in array array['profiles','addons','library_items','watch_progress','watched_items',
        'sync_events','settings_blobs','collections','provider_credentials','media_servers','devices']
    loop
        execute format('alter table public.%I enable row level security', t);
        execute format('drop policy if exists own_rows on public.%I', t);
        execute format('create policy own_rows on public.%I for all to authenticated
                        using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    end loop;
end $$;

-- -------------------------------------------------------------------------------------
-- Outils internes
-- -------------------------------------------------------------------------------------

create or replace function public._moire_uid() returns uuid
language plpgsql stable as $$
declare uid uuid := auth.uid();
begin
    if uid is null then
        raise exception 'not authenticated' using errcode = '28000';
    end if;
    return uid;
end $$;

create or replace function public._moire_log(
    p_uid uuid, p_profile int, p_kind text, p_op text, p_row jsonb, p_origin text
) returns void language sql as $$
    insert into public.sync_events (user_id, profile_id, kind, operation, row_data, origin_client_id)
    values (p_uid, p_profile, p_kind, p_op, p_row, p_origin);
$$;

-- -------------------------------------------------------------------------------------
-- Profils
-- -------------------------------------------------------------------------------------

drop function if exists public.sync_pull_profiles();
create or replace function public.sync_pull_profiles()
returns table (id uuid, user_id uuid, profile_index int, name text, avatar_color_hex text,
    avatar_id text, avatar_url text, profile_background_id text, profile_background_url text,
    uses_primary_addons boolean, uses_primary_plugins boolean, pin_enabled boolean,
    pin_locked_until timestamptz, created_at timestamptz, updated_at timestamptz)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare uid uuid := public._moire_uid();
begin
    -- Premier passage d'un nouveau compte : on crée le profil principal.
    if not exists (select 1 from profiles p where p.user_id = uid) then
        insert into profiles (user_id, profile_index, name)
        select uid, 1, coalesce(nullif(split_part(u.email, '@', 1), ''), 'Moi')
        from auth.users u where u.id = uid;
    end if;
    return query
        select p.id, p.user_id, p.profile_index, p.name, p.avatar_color_hex, p.avatar_id, p.avatar_url,
            p.profile_background_id, p.profile_background_url, p.uses_primary_addons, p.uses_primary_plugins,
            p.pin_hash is not null, p.pin_locked_until, p.created_at, p.updated_at
        from profiles p where p.user_id = uid order by p.profile_index;
end $$;

create or replace function public.sync_push_profiles(
    p_profiles jsonb,
    p_client_max_profiles int default 5,
    p_origin_client_id text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := public._moire_uid();
        item jsonb;
        kept int[] := '{}';
begin
    for item in select * from jsonb_array_elements(coalesce(p_profiles, '[]'::jsonb))
    loop
        if (item->>'profile_index')::int between 1 and greatest(p_client_max_profiles, 1) then
            insert into profiles (user_id, profile_index, name, avatar_color_hex, uses_primary_addons,
                uses_primary_plugins, avatar_id, avatar_url, profile_background_id, profile_background_url)
            values (uid, (item->>'profile_index')::int, coalesce(item->>'name', ''),
                coalesce(item->>'avatar_color_hex', '#1E88E5'),
                coalesce((item->>'uses_primary_addons')::boolean, false),
                coalesce((item->>'uses_primary_plugins')::boolean, false),
                item->>'avatar_id', item->>'avatar_url',
                item->>'profile_background_id', item->>'profile_background_url')
            on conflict (user_id, profile_index) do update set
                name = excluded.name,
                avatar_color_hex = excluded.avatar_color_hex,
                uses_primary_addons = excluded.uses_primary_addons,
                uses_primary_plugins = excluded.uses_primary_plugins,
                avatar_id = excluded.avatar_id,
                avatar_url = excluded.avatar_url,
                profile_background_id = excluded.profile_background_id,
                profile_background_url = excluded.profile_background_url,
                updated_at = now();
            kept := kept || (item->>'profile_index')::int;
        end if;
    end loop;
    -- Les profils absents de la liste ont été supprimés dans l'app (le profil 1 reste toujours).
    if array_length(kept, 1) > 0 then
        delete from profiles where user_id = uid and profile_index <> 1 and not (profile_index = any (kept));
    end if;
end $$;

create or replace function public.sync_delete_profile_data(
    p_profile_id int,
    p_origin_client_id text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := public._moire_uid();
begin
    delete from addons where user_id = uid and profile_id = p_profile_id;
    delete from library_items where user_id = uid and profile_id = p_profile_id;
    delete from watch_progress where user_id = uid and profile_id = p_profile_id;
    delete from watched_items where user_id = uid and profile_id = p_profile_id;
    delete from sync_events where user_id = uid and profile_id = p_profile_id;
    delete from settings_blobs where user_id = uid and profile_id = p_profile_id;
    delete from collections where user_id = uid and profile_id = p_profile_id;
    delete from provider_credentials where user_id = uid and profile_id = p_profile_id;
    delete from media_servers where user_id = uid and profile_id = p_profile_id;
    if p_profile_id <> 1 then
        delete from profiles where user_id = uid and profile_index = p_profile_id;
    end if;
end $$;

-- Code PIN des profils (haché, jamais stocké en clair). 5 erreurs = blocage 5 minutes.
create or replace function public.sync_pull_profile_locks()
returns table (profile_index int, pin_enabled boolean, pin_locked_until timestamptz)
language sql security definer set search_path = public as $$
    select p.profile_index, p.pin_hash is not null, p.pin_locked_until
    from profiles p where p.user_id = public._moire_uid() order by p.profile_index;
$$;

create or replace function public.verify_profile_pin(p_profile_id int, p_pin text)
returns table (unlocked boolean, retry_after_seconds int, message text)
language plpgsql security definer set search_path = public, extensions as $$
declare uid uuid := public._moire_uid();
        prof profiles%rowtype;
begin
    select * into prof from profiles where user_id = uid and profile_index = p_profile_id for update;
    if not found or prof.pin_hash is null then
        return query select true, 0, null::text; return;
    end if;
    if prof.pin_locked_until is not null and prof.pin_locked_until > now() then
        return query select false, ceil(extract(epoch from prof.pin_locked_until - now()))::int,
            'Trop d''essais. Réessaie plus tard.'::text;
        return;
    end if;
    if crypt(p_pin, prof.pin_hash) = prof.pin_hash then
        update profiles set pin_failed_attempts = 0, pin_locked_until = null
        where user_id = uid and profile_index = p_profile_id;
        return query select true, 0, null::text;
    else
        update profiles set
            pin_failed_attempts = prof.pin_failed_attempts + 1,
            pin_locked_until = case when prof.pin_failed_attempts + 1 >= 5
                then now() + interval '5 minutes' else null end
        where user_id = uid and profile_index = p_profile_id;
        return query select false,
            case when prof.pin_failed_attempts + 1 >= 5 then 300 else 0 end,
            'Code incorrect.'::text;
    end if;
end $$;

create or replace function public.set_profile_pin(
    p_profile_id int, p_pin text, p_current_pin text default null
) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare uid uuid := public._moire_uid();
        current_hash text;
begin
    select pin_hash into current_hash from profiles where user_id = uid and profile_index = p_profile_id;
    if current_hash is not null and (p_current_pin is null or crypt(p_current_pin, current_hash) <> current_hash) then
        raise exception 'invalid current pin' using errcode = '28000';
    end if;
    update profiles set pin_hash = crypt(p_pin, gen_salt('bf')), pin_failed_attempts = 0,
        pin_locked_until = null, updated_at = now()
    where user_id = uid and profile_index = p_profile_id;
end $$;

create or replace function public.clear_profile_pin(p_profile_id int, p_current_pin text default null)
returns void
language plpgsql security definer set search_path = public, extensions as $$
declare uid uuid := public._moire_uid();
        current_hash text;
begin
    select pin_hash into current_hash from profiles where user_id = uid and profile_index = p_profile_id;
    if current_hash is not null and (p_current_pin is null or crypt(p_current_pin, current_hash) <> current_hash) then
        raise exception 'invalid current pin' using errcode = '28000';
    end if;
    update profiles set pin_hash = null, pin_failed_attempts = 0, pin_locked_until = null, updated_at = now()
    where user_id = uid and profile_index = p_profile_id;
end $$;

create or replace function public.clear_profile_pin_with_account_password(
    p_account_password text, p_profile_id int
) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare uid uuid := public._moire_uid();
        pw text;
begin
    select encrypted_password into pw from auth.users where id = uid;
    if pw is null or crypt(p_account_password, pw) <> pw then
        raise exception 'invalid account password' using errcode = '28000';
    end if;
    update profiles set pin_hash = null, pin_failed_attempts = 0, pin_locked_until = null, updated_at = now()
    where user_id = uid and profile_index = p_profile_id;
end $$;

-- -------------------------------------------------------------------------------------
-- Addons (l'app les lit directement dans la table « addons »)
-- -------------------------------------------------------------------------------------

create or replace function public.sync_push_addons(
    p_profile_id int, p_addons jsonb, p_origin_client_id text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := public._moire_uid();
begin
    delete from addons where user_id = uid and profile_id = p_profile_id;
    insert into addons (user_id, profile_id, url, name, enabled, sort_order)
    select uid, p_profile_id, a->>'url', a->>'name',
        coalesce((a->>'enabled')::boolean, true), coalesce((a->>'sort_order')::int, ord::int - 1)
    from jsonb_array_elements(coalesce(p_addons, '[]'::jsonb)) with ordinality as t(a, ord)
    where coalesce(a->>'url', '') <> '';
end $$;

-- -------------------------------------------------------------------------------------
-- Bibliothèque
-- -------------------------------------------------------------------------------------

create or replace function public.sync_pull_library(p_profile_id int, p_limit int default 500, p_offset int default 0)
returns table (content_id text, content_type text, name text, poster text, poster_shape text,
    background text, logo text, description text, release_info text, imdb_rating real,
    genres jsonb, addon_base_url text, added_at bigint)
language sql security definer set search_path = public as $$
    select l.content_id, l.content_type, l.name, l.poster, l.poster_shape, l.background, l.logo,
        l.description, l.release_info, l.imdb_rating, l.genres, l.addon_base_url, l.added_at
    from library_items l
    where l.user_id = public._moire_uid() and l.profile_id = p_profile_id
    order by l.added_at desc, l.content_id
    limit greatest(p_limit, 0) offset greatest(p_offset, 0);
$$;

create or replace function public.sync_push_library_items(
    p_profile_id int, p_items jsonb, p_origin_client_id text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := public._moire_uid();
        i jsonb;
begin
    for i in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb))
    loop
        insert into library_items (user_id, profile_id, content_id, content_type, name, poster, poster_shape,
            background, logo, description, release_info, imdb_rating, genres, addon_base_url, added_at)
        values (uid, p_profile_id, i->>'content_id', i->>'content_type', coalesce(i->>'name', ''),
            i->>'poster', coalesce(i->>'poster_shape', 'POSTER'), i->>'background', i->>'logo',
            i->>'description', i->>'release_info', (i->>'imdb_rating')::real,
            coalesce(i->'genres', '[]'::jsonb), i->>'addon_base_url', coalesce((i->>'added_at')::bigint, 0))
        on conflict (user_id, profile_id, content_id, content_type) do update set
            name = excluded.name, poster = excluded.poster, poster_shape = excluded.poster_shape,
            background = excluded.background, logo = excluded.logo, description = excluded.description,
            release_info = excluded.release_info, imdb_rating = excluded.imdb_rating, genres = excluded.genres,
            addon_base_url = excluded.addon_base_url, added_at = excluded.added_at, updated_at = now();
        perform public._moire_log(uid, p_profile_id, 'library', 'upsert', i, p_origin_client_id);
    end loop;
end $$;

create or replace function public.sync_delete_library_items(
    p_profile_id int, p_keys jsonb, p_origin_client_id text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := public._moire_uid();
        k jsonb;
begin
    for k in select * from jsonb_array_elements(coalesce(p_keys, '[]'::jsonb))
    loop
        delete from library_items where user_id = uid and profile_id = p_profile_id
            and content_id = k->>'content_id' and content_type = k->>'content_type';
        perform public._moire_log(uid, p_profile_id, 'library', 'delete', k, p_origin_client_id);
    end loop;
end $$;

create or replace function public.sync_get_library_delta_cursor(p_profile_id int) returns bigint
language sql security definer set search_path = public as $$
    select coalesce(max(event_id), 0) from sync_events
    where user_id = public._moire_uid() and profile_id = p_profile_id and kind = 'library';
$$;

create or replace function public.sync_pull_library_delta(p_profile_id int, p_since_event_id bigint, p_limit int default 500)
returns table (event_id bigint, operation text, content_id text, content_type text, name text, poster text,
    poster_shape text, background text, logo text, description text, release_info text, imdb_rating real,
    genres jsonb, addon_base_url text, added_at bigint)
language sql security definer set search_path = public as $$
    select e.event_id, e.operation, e.row_data->>'content_id', e.row_data->>'content_type',
        coalesce(e.row_data->>'name', ''), e.row_data->>'poster', coalesce(e.row_data->>'poster_shape', 'POSTER'),
        e.row_data->>'background', e.row_data->>'logo', e.row_data->>'description', e.row_data->>'release_info',
        (e.row_data->>'imdb_rating')::real, coalesce(e.row_data->'genres', '[]'::jsonb),
        e.row_data->>'addon_base_url', coalesce((e.row_data->>'added_at')::bigint, 0)
    from sync_events e
    where e.user_id = public._moire_uid() and e.profile_id = p_profile_id and e.kind = 'library'
        and e.event_id > p_since_event_id
    order by e.event_id
    limit greatest(p_limit, 0);
$$;

-- -------------------------------------------------------------------------------------
-- Progression de lecture
-- -------------------------------------------------------------------------------------

create or replace function public.sync_pull_watch_progress(
    p_profile_id int, p_since_last_watched bigint default null, p_limit int default null
) returns table (content_id text, content_type text, video_id text, season int, episode int,
    "position" bigint, duration bigint, last_watched bigint, progress_key text)
language sql security definer set search_path = public as $$
    select w.content_id, w.content_type, w.video_id, w.season, w.episode, w.position, w.duration,
        w.last_watched, w.progress_key
    from watch_progress w
    where w.user_id = public._moire_uid() and w.profile_id = p_profile_id
        and (p_since_last_watched is null or w.last_watched > p_since_last_watched)
    order by w.last_watched desc
    limit p_limit;
$$;

create or replace function public.sync_push_watch_progress(
    p_profile_id int, p_entries jsonb, p_origin_client_id text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := public._moire_uid();
        e jsonb;
begin
    for e in select * from jsonb_array_elements(coalesce(p_entries, '[]'::jsonb))
    loop
        continue when coalesce(e->>'progress_key', '') = '';
        insert into watch_progress (user_id, profile_id, progress_key, content_id, content_type, video_id,
            season, episode, position, duration, last_watched)
        values (uid, p_profile_id, e->>'progress_key', e->>'content_id', e->>'content_type',
            coalesce(e->>'video_id', ''), (e->>'season')::int, (e->>'episode')::int,
            coalesce((e->>'position')::bigint, 0), coalesce((e->>'duration')::bigint, 0),
            coalesce((e->>'last_watched')::bigint, 0))
        on conflict (user_id, profile_id, progress_key) do update set
            content_id = excluded.content_id, content_type = excluded.content_type, video_id = excluded.video_id,
            season = excluded.season, episode = excluded.episode, position = excluded.position,
            duration = excluded.duration, last_watched = excluded.last_watched, updated_at = now()
        -- une ancienne position n'écrase pas une plus récente venue d'un autre appareil
        where watch_progress.last_watched <= excluded.last_watched;
        if found then
            perform public._moire_log(uid, p_profile_id, 'progress', 'upsert', e, p_origin_client_id);
        end if;
    end loop;
end $$;

create or replace function public.sync_delete_watch_progress(
    p_profile_id int, p_keys jsonb, p_origin_client_id text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := public._moire_uid();
        k text;
begin
    for k in select * from jsonb_array_elements_text(coalesce(p_keys, '[]'::jsonb))
    loop
        delete from watch_progress where user_id = uid and profile_id = p_profile_id and progress_key = k;
        perform public._moire_log(uid, p_profile_id, 'progress', 'delete',
            jsonb_build_object('progress_key', k), p_origin_client_id);
    end loop;
end $$;

create or replace function public.sync_get_watch_progress_delta_cursor(p_profile_id int) returns bigint
language sql security definer set search_path = public as $$
    select coalesce(max(event_id), 0) from sync_events
    where user_id = public._moire_uid() and profile_id = p_profile_id and kind = 'progress';
$$;

create or replace function public.sync_pull_watch_progress_delta(p_profile_id int, p_since_event_id bigint, p_limit int default 500)
returns table (event_id bigint, operation text, progress_key text, content_id text, content_type text,
    video_id text, season int, episode int, "position" bigint, duration bigint, last_watched bigint)
language sql security definer set search_path = public as $$
    select e.event_id, e.operation, e.row_data->>'progress_key', coalesce(e.row_data->>'content_id', ''),
        coalesce(e.row_data->>'content_type', ''), coalesce(e.row_data->>'video_id', ''),
        (e.row_data->>'season')::int, (e.row_data->>'episode')::int,
        coalesce((e.row_data->>'position')::bigint, 0), coalesce((e.row_data->>'duration')::bigint, 0),
        coalesce((e.row_data->>'last_watched')::bigint, 0)
    from sync_events e
    where e.user_id = public._moire_uid() and e.profile_id = p_profile_id and e.kind = 'progress'
        and e.event_id > p_since_event_id
    order by e.event_id
    limit greatest(p_limit, 0);
$$;

-- -------------------------------------------------------------------------------------
-- Films et épisodes vus
-- -------------------------------------------------------------------------------------

create or replace function public.sync_pull_watched_items(p_profile_id int, p_page int default 1, p_page_size int default 500)
returns table (content_id text, content_type text, title text, season int, episode int, watched_at bigint)
language sql security definer set search_path = public as $$
    select w.content_id, w.content_type, w.title, w.season, w.episode, w.watched_at
    from watched_items w
    where w.user_id = public._moire_uid() and w.profile_id = p_profile_id
    order by w.watched_at desc, w.content_id, w.season_key, w.episode_key
    limit greatest(p_page_size, 0) offset greatest(p_page - 1, 0) * greatest(p_page_size, 0);
$$;

create or replace function public.sync_push_watched_items(
    p_profile_id int, p_items jsonb, p_origin_client_id text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := public._moire_uid();
        i jsonb;
begin
    for i in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb))
    loop
        insert into watched_items (user_id, profile_id, content_id, content_type, title, season, episode, watched_at)
        values (uid, p_profile_id, i->>'content_id', i->>'content_type', coalesce(i->>'title', ''),
            (i->>'season')::int, (i->>'episode')::int, coalesce((i->>'watched_at')::bigint, 0))
        on conflict (user_id, profile_id, content_id, season_key, episode_key) do update set
            content_type = excluded.content_type, title = excluded.title,
            watched_at = excluded.watched_at, updated_at = now();
        perform public._moire_log(uid, p_profile_id, 'watched', 'upsert', i, p_origin_client_id);
    end loop;
end $$;

create or replace function public.sync_delete_watched_items(
    p_profile_id int, p_keys jsonb, p_origin_client_id text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := public._moire_uid();
        k jsonb;
begin
    for k in select * from jsonb_array_elements(coalesce(p_keys, '[]'::jsonb))
    loop
        delete from watched_items where user_id = uid and profile_id = p_profile_id
            and content_id = k->>'content_id'
            and season_key = coalesce((k->>'season')::int, -1)
            and episode_key = coalesce((k->>'episode')::int, -1);
        perform public._moire_log(uid, p_profile_id, 'watched', 'delete', k, p_origin_client_id);
    end loop;
end $$;

create or replace function public.sync_get_watched_items_delta_cursor(p_profile_id int) returns bigint
language sql security definer set search_path = public as $$
    select coalesce(max(event_id), 0) from sync_events
    where user_id = public._moire_uid() and profile_id = p_profile_id and kind = 'watched';
$$;

create or replace function public.sync_pull_watched_items_delta(p_profile_id int, p_since_event_id bigint, p_limit int default 500)
returns table (event_id bigint, operation text, content_id text, content_type text, title text,
    season int, episode int, watched_at bigint)
language sql security definer set search_path = public as $$
    select e.event_id, e.operation, e.row_data->>'content_id', coalesce(e.row_data->>'content_type', ''),
        coalesce(e.row_data->>'title', ''), (e.row_data->>'season')::int, (e.row_data->>'episode')::int,
        coalesce((e.row_data->>'watched_at')::bigint, 0)
    from sync_events e
    where e.user_id = public._moire_uid() and e.profile_id = p_profile_id and e.kind = 'watched'
        and e.event_id > p_since_event_id
    order by e.event_id
    limit greatest(p_limit, 0);
$$;

-- -------------------------------------------------------------------------------------
-- Réglages, rangées de l'accueil, collections, identifiants des services, serveurs médias
-- -------------------------------------------------------------------------------------

create or replace function public.sync_pull_profile_settings_blob(p_profile_id int, p_platform text default 'mobile')
returns table (profile_id int, settings_json jsonb, updated_at timestamptz)
language sql security definer set search_path = public as $$
    select s.profile_id, s.settings_json, s.updated_at from settings_blobs s
    where s.user_id = public._moire_uid() and s.profile_id = p_profile_id and s.platform = p_platform;
$$;

create or replace function public.sync_push_profile_settings_blob(
    p_profile_id int, p_platform text, p_settings_json jsonb, p_origin_client_id text default null
) returns void
language sql security definer set search_path = public as $$
    insert into settings_blobs (user_id, profile_id, platform, settings_json)
    values (public._moire_uid(), p_profile_id, p_platform, coalesce(p_settings_json, '{}'::jsonb))
    on conflict (user_id, profile_id, platform) do update set
        settings_json = excluded.settings_json, updated_at = now();
$$;

create or replace function public.sync_pull_home_catalog_settings(p_profile_id int, p_platform text default 'home_catalog_shared')
returns table (profile_id int, settings_json jsonb, updated_at timestamptz)
language sql security definer set search_path = public as $$
    select s.profile_id, s.settings_json, s.updated_at from settings_blobs s
    where s.user_id = public._moire_uid() and s.profile_id = p_profile_id and s.platform = p_platform;
$$;

create or replace function public.sync_push_home_catalog_settings(
    p_profile_id int, p_platform text, p_settings_json jsonb, p_origin_client_id text default null
) returns void
language sql security definer set search_path = public as $$
    insert into settings_blobs (user_id, profile_id, platform, settings_json)
    values (public._moire_uid(), p_profile_id, p_platform, coalesce(p_settings_json, '{}'::jsonb))
    on conflict (user_id, profile_id, platform) do update set
        settings_json = excluded.settings_json, updated_at = now();
$$;

create or replace function public.sync_pull_collections(p_profile_id int)
returns table (profile_id int, collections_json jsonb, updated_at timestamptz)
language sql security definer set search_path = public as $$
    select c.profile_id, c.collections_json, c.updated_at from collections c
    where c.user_id = public._moire_uid() and c.profile_id = p_profile_id;
$$;

create or replace function public.sync_push_collections(
    p_profile_id int, p_collections_json jsonb, p_origin_client_id text default null
) returns void
language sql security definer set search_path = public as $$
    insert into collections (user_id, profile_id, collections_json)
    values (public._moire_uid(), p_profile_id, coalesce(p_collections_json, '[]'::jsonb))
    on conflict (user_id, profile_id) do update set
        collections_json = excluded.collections_json, updated_at = now();
$$;

create or replace function public.sync_pull_provider_credentials(p_profile_id int)
returns table (provider text, credential_json jsonb, updated_at timestamptz)
language sql security definer set search_path = public as $$
    select c.provider, c.credential_json, c.updated_at from provider_credentials c
    where c.user_id = public._moire_uid() and c.profile_id = p_profile_id order by c.provider;
$$;

create or replace function public.sync_push_provider_credentials(
    p_profile_id int, p_credentials jsonb, p_origin_client_id text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := public._moire_uid();
begin
    delete from provider_credentials where user_id = uid and profile_id = p_profile_id;
    insert into provider_credentials (user_id, profile_id, provider, credential_json)
    select distinct on (c->>'provider') uid, p_profile_id, c->>'provider', coalesce(c->'credential_json', '{}'::jsonb)
    from jsonb_array_elements(coalesce(p_credentials, '[]'::jsonb)) as t(c)
    where coalesce(c->>'provider', '') <> '';
end $$;

create or replace function public.sync_pull_media_servers(p_profile_id int)
returns table (servers_json jsonb)
language sql security definer set search_path = public as $$
    select m.servers_json from media_servers m
    where m.user_id = public._moire_uid() and m.profile_id = p_profile_id;
$$;

create or replace function public.sync_push_media_servers(
    p_profile_id int, p_servers jsonb, p_origin_client_id text default null
) returns void
language sql security definer set search_path = public as $$
    insert into media_servers (user_id, profile_id, servers_json)
    values (public._moire_uid(), p_profile_id, coalesce(p_servers, '[]'::jsonb))
    on conflict (user_id, profile_id) do update set servers_json = excluded.servers_json, updated_at = now();
$$;

-- -------------------------------------------------------------------------------------
-- Appareils connectés (visibles plus tard sur le site « Mon compte Moire »)
-- -------------------------------------------------------------------------------------

create or replace function public.register_current_device(
    p_installation_id text, p_client_name text default null, p_client_version text default null,
    p_platform text default null, p_device_name text default null
) returns void
language sql security definer set search_path = public as $$
    insert into devices (user_id, installation_id, client_name, client_version, platform, device_name)
    values (public._moire_uid(), p_installation_id, p_client_name, p_client_version, p_platform, p_device_name)
    on conflict (user_id, installation_id) do update set
        client_name = excluded.client_name, client_version = excluded.client_version,
        platform = excluded.platform, device_name = excluded.device_name, last_seen_at = now();
$$;

-- -------------------------------------------------------------------------------------
-- Fonctions propres à Nuvio, sans équivalent dans Moire : réponses vides pour que l'app
-- continue normalement (pas d'abonnement « membre », pas de catalogue d'avatars distant,
-- pas de soirées de visionnage).
-- -------------------------------------------------------------------------------------

create or replace function public.get_my_member_access() returns jsonb
language sql stable as $$ select '[]'::jsonb $$;
create or replace function public.get_my_membership_overview() returns jsonb
language sql stable as $$ select '[]'::jsonb $$;
create or replace function public.get_avatar_catalog() returns jsonb
language sql stable as $$ select '[]'::jsonb $$;
create or replace function public.get_member_profile_avatar_catalog() returns jsonb
language sql stable as $$ select '[]'::jsonb $$;
create or replace function public.get_member_profile_background_catalog() returns jsonb
language sql stable as $$ select '[]'::jsonb $$;
create or replace function public.watch_party_enabled() returns boolean
language sql stable as $$ select false $$;
create or replace function public.watch_party_clock() returns bigint
language sql stable as $$ select (extract(epoch from clock_timestamp()) * 1000)::bigint $$;

-- -------------------------------------------------------------------------------------
-- Droits : seules les personnes connectées appellent ces fonctions
-- -------------------------------------------------------------------------------------

do $$
declare f record;
begin
    for f in
        select p.oid::regprocedure as sig, p.proname
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public'
            and (p.proname like 'sync\_%' or p.proname in ('verify_profile_pin','set_profile_pin',
                'clear_profile_pin','clear_profile_pin_with_account_password','register_current_device',
                'get_my_member_access','get_my_membership_overview','get_avatar_catalog',
                'get_member_profile_avatar_catalog','get_member_profile_background_catalog',
                'watch_party_enabled','watch_party_clock'))
    loop
        execute format('revoke all on function %s from public, anon', f.sig);
        execute format('grant execute on function %s to authenticated', f.sig);
    end loop;
end $$;

revoke all on function public._moire_log(uuid, int, text, text, jsonb, text) from public, anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Demande à l'API de relire le schéma tout de suite.
notify pgrst, 'reload schema';

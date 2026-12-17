begin;
alter table public.kx_sport_athletes_r280
 add column if not exists country_code text check(country_code in ('AD','AE','AF','AG','AI','AL','AM','AO','AQ','AR','AS','AT','AU','AW','AX','AZ','BA','BB','BD','BE','BF','BG','BH','BI','BJ','BL','BM','BN','BO','BQ','BR','BS','BT','BV','BW','BY','BZ','CA','CC','CD','CF','CG','CH','CI','CK','CL','CM','CN','CO','CR','CU','CV','CW','CX','CY','CZ','DE','DJ','DK','DM','DO','DZ','EC','EE','EG','EH','ER','ES','ET','FI','FJ','FK','FM','FO','FR','GA','GB','GD','GE','GF','GG','GH','GI','GL','GM','GN','GP','GQ','GR','GS','GT','GU','GW','GY','HK','HM','HN','HR','HT','HU','ID','IE','IL','IM','IN','IO','IQ','IR','IS','IT','JE','JM','JO','JP','KE','KG','KH','KI','KM','KN','KP','KR','KW','KY','KZ','LA','LB','LC','LI','LK','LR','LS','LT','LU','LV','LY','MA','MC','MD','ME','MF','MG','MH','MK','ML','MM','MN','MO','MP','MQ','MR','MS','MT','MU','MV','MW','MX','MY','MZ','NA','NC','NE','NF','NG','NI','NL','NO','NP','NR','NU','NZ','OM','PA','PE','PF','PG','PH','PK','PL','PM','PN','PR','PS','PT','PW','PY','QA','RE','RO','RS','RU','RW','SA','SB','SC','SD','SE','SG','SH','SI','SJ','SK','SL','SM','SN','SO','SR','SS','ST','SV','SX','SY','SZ','TC','TD','TF','TG','TH','TJ','TK','TL','TM','TN','TO','TR','TT','TV','TW','TZ','UA','UG','UM','US','UY','UZ','VA','VC','VE','VG','VI','VN','VU','WF','WS','YE','YT','ZA','ZM','ZW')),
 add column if not exists declared_disciplines text[] not null default array[]::text[] check(cardinality(declared_disciplines)<=12);
create index if not exists kx_sport_visible_country_name_r280 on public.kx_sport_athletes_r280 (country_code,display_name,id) where visible;
create or replace function public.kx_sport_discipline_key_r280(v text) returns text language sql immutable set search_path='' as $$
 select case s when 'bjj' then 'jiu jitsu brasileno bjj' when 'jiu jitsu brasileno' then 'jiu jitsu brasileno bjj' when 'jiu jitsu brasileno bjj' then 'jiu jitsu brasileno bjj' when 'brazilian jiu jitsu' then 'jiu jitsu brasileno bjj' when 'brazilian jiu jitsu bjj' then 'jiu jitsu brasileno bjj' when 'jiu jitsu' then 'ju jitsu' when 'no gi' then 'bjj no gi' when 'muaythai' then 'muay thai' when 'thai boxing' then 'muay thai' when 'sanda sanshou' then 'sanda' when 'sanshou' then 'sanda' when 'mixed martial arts' then 'mma' when 'artes marciales mixtas' then 'mma' when 'freestyle wrestling' then 'lucha libre olimpica' when 'greco roman wrestling' then 'lucha grecorromana' when 'eskrima' then 'arnis eskrima kali' when 'arnis' then 'arnis eskrima kali' when 'kali' then 'arnis eskrima kali' when 'hema' then 'esgrima historica hema' when 'combat sambo' then 'sambo de combate' when 'sport sambo' then 'sambo deportivo' when 'tkd' then 'taekwondo' when 'taekwondo wtf' then 'taekwondo wt' when 'savate boxe francaise' then 'savate' when 'kenpo' then 'kempo kenpo' when 'kempo' then 'kempo kenpo' when 'k 1' then 'k 1' else s end
 from (select trim(regexp_replace(translate(lower(coalesce(v,'')),'áàâäãåéèêëíìîïóòôöõúùûüñç','aaaaaaeeeeiiiiooooouuuunc'),'[^a-z0-9]+',' ','g')) s)x
$$;
create or replace function public.kx_sport_save_geo_r280(p_competitor uuid,p_name text,p_zone text,p_visible boolean,p_social boolean,p_fights integer,p_wins integer,p_losses integer,p_draws integer,p_show_age boolean,p_show_history boolean,p_allow_opponent_link boolean,p_level text,p_club text,p_country text,p_disciplines text[])
returns uuid language plpgsql security definer set search_path='' as $$
declare aid uuid; clean text[];
begin
 if coalesce(cardinality(p_disciplines),0)>12 then raise exception 'MAX_DISCIPLINES_12'; end if;
 if exists(select 1 from unnest(p_disciplines) u where length(trim(coalesce(u,''))) not between 1 and 80) then raise exception 'INVALID_DISCIPLINE';end if;
 select coalesce(array_agg(d.val order by d.i),array[]::text[]) into clean from (
 select distinct on (public.kx_sport_discipline_key_r280(u.val)) trim(u.val) val,u.i from unnest(p_disciplines) with ordinality u(val,i)
 where public.kx_sport_discipline_key_r280(u.val)<>'' order by public.kx_sport_discipline_key_r280(u.val),u.i) d;
 aid:=public.kx_sport_save_card_r280(p_competitor,p_name,p_zone,p_visible,p_social,p_fights,p_wins,p_losses,p_draws,p_show_age,p_show_history,p_allow_opponent_link,p_level,p_club);
 update public.kx_sport_athletes_r280 set country_code=nullif(upper(trim(coalesce(p_country,''))),''),declared_disciplines=clean where id=aid and account_id=auth.uid();
 return aid;
end $$;
create or replace function public.kx_sport_card_geo_r280(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare card jsonb; out_card jsonb;
begin
 card:=public.kx_sport_card_v2_r280(p_id);
 if card is null then return null;end if;
 select card||jsonb_build_object('country',a.country_code,'disciplines',a.declared_disciplines) into out_card from public.kx_sport_athletes_r280 a where a.id=p_id;
 return out_card;
end $$;
create or replace function public.kx_sport_catalog_geo_r280(p_query text default '',p_issuer uuid default null,p_issuer_name text default '',p_discipline text default '',p_zone text default '',p_validity text default 'all',p_level text default '',p_offset integer default 0,p_country text default '',p_club text default '')
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare discipline_key text:=public.kx_sport_discipline_key_r280(p_discipline);
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED';end if;
 if p_validity not in ('all','current','expired','revoked','pending') then raise exception 'INVALID_FILTER';end if;
 return coalesce((select jsonb_agg(s.card order by s.display_name,s.id) from (
 select a.display_name,a.id,(public.kx_sport_directory_r280(a.id)->0) || jsonb_build_object('level',a.competition_level,'club',a.public_club,'country',a.country_code,'disciplines',a.declared_disciplines) card
 from public.kx_sport_athletes_r280 a
 join public.perfiles_kombax_directos d on d.id=a.competitor_id and d.tipo='competidor' and d.estado='activo'
 join public.kombax_account_private_r117 p on p.perfil_id=a.account_id
 where a.visible and p.fecha_nacimiento<=(current_date-interval '18 years')::date
 and (p_query='' or a.display_name ilike '%'||left(p_query,100)||'%')
 and (p_club='' or a.public_club ilike '%'||left(p_club,100)||'%')
 and (p_country='' or a.country_code=upper(trim(p_country)))
 and (p_zone='' or a.zone ilike '%'||left(p_zone,80)||'%')
 and (p_level='' or a.competition_level=p_level)
 and ((p_issuer is null and p_issuer_name='' and p_validity='all' and (discipline_key='' or exists(select 1 from unnest(a.declared_disciplines) x where public.kx_sport_discipline_key_r280(x)=discipline_key))) or exists(
 select 1 from public.kx_sport_licenses_r280 l join public.perfiles_kombax_directos f on f.id=l.issuer_id
 where l.athlete_id=a.id and l.kind='competitor'
 and (p_issuer is null or l.issuer_id=p_issuer) and (p_issuer_name='' or f.nombre_publico ilike '%'||left(p_issuer_name,100)||'%')
 and (discipline_key='' or public.kx_sport_discipline_key_r280(l.discipline)=discipline_key)
 and (p_validity='all'
 or (p_validity='current' and l.status='verified' and current_date between l.valid_from and l.valid_until and f.estado='activo' and f.verificacion_estado='verificado')
 or (p_validity='expired' and l.status='verified' and l.valid_until<current_date)
 or (p_validity='revoked' and l.status='revoked')
 or (p_validity='pending' and (l.status in ('declared','pending') or (l.status='verified' and l.valid_from>current_date))))))
 order by a.display_name,a.id limit 21 offset greatest(0,least(coalesce(p_offset,0),10000))
 ) s),'[]'::jsonb);
end $$;
revoke all on function public.kx_sport_discipline_key_r280(text),public.kx_sport_save_geo_r280(uuid,text,text,boolean,boolean,integer,integer,integer,integer,boolean,boolean,boolean,text,text,text,text[]),public.kx_sport_card_geo_r280(uuid),public.kx_sport_catalog_geo_r280(text,uuid,text,text,text,text,text,integer,text,text) from public,anon;
grant execute on function public.kx_sport_save_geo_r280(uuid,text,text,boolean,boolean,integer,integer,integer,integer,boolean,boolean,boolean,text,text,text,text[]),public.kx_sport_card_geo_r280(uuid),public.kx_sport_catalog_geo_r280(text,uuid,text,text,text,text,text,integer,text,text) to authenticated;
commit;
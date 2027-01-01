#!/usr/bin/env python3
"""Offline inventory generation for explicit review only, no database calls."""
import json, hashlib, subprocess
from pathlib import Path
from sql_inventory import inventory
HERE=Path(__file__).resolve().parent
REPO=HERE.parent.parent
def digest(p):
    b=p.read_bytes()
    return {'path':str(p.relative_to(REPO)),'bytes':len(b),'sha256':hashlib.sha256(b).hexdigest(),'md5':hashlib.md5(b).hexdigest()}
ledger=[]
for p in sorted((HERE/'provider-ledger').glob('*.sql.reference')):
    item=digest(p)
    item.update({'provider_version':p.name.split('_',1)[0],'mode':'STRUCTURAL_REFERENCE_ONLY_NO_REPLAY','statements':inventory(p.read_bytes().decode('utf-8'))})
    ledger.append(item)
archive=REPO/'supabase/migration_archive/R306_no_ejecutar'
archive_names=['015_mutation_governance_v160.sql','033_events_competitions.sql','035_club_public_profile.sql','040_kombax_gateway_multiclub.sql','043_kombax_profiles_verification_album.sql','160_kombax_events_organizations_20091.sql','161_kombax_events_fighters_fight_cards_20092.sql','165_kombax_events_media_highlights_20094.sql','236_kombax_event_visibility_r40.sql']
native_names=[
'r323_test_event_registration_schema_ONLY.sql',
'core_2027_federation_affiliations_REVIEW.sql','core_2027_federation_coordination_REVIEW.sql',
'core_2027_federation_event_transfer_REVIEW.sql','core_2027_event_model_20211_REVIEW.sql',
'core_2027_event_federation_coordination_20211_REVIEW.sql','core_2027_event_federated_license_20211_REVIEW.sql',
'core_2027_event_sport_control_REVIEW.sql','core_2027_event_matchmaking_REVIEW.sql','core_2027_event_communications_demo_REVIEW.sql',
'core_2027_federated_publication_20212_REVIEW.sql','core_2027_event_license_live_session_20212_REVIEW.sql',
'core_2027_event_club_registration_20212_REVIEW.sql','core_2027_event_sport_apt_policy_20212_REVIEW.sql',
'core_2027_event_matchmaking_control_20212_REVIEW.sql','core_2027_event_matchmaking_policy_20212_REVIEW.sql',
'core_2027_federated_competition_report_20212_REVIEW.sql']
manifest={
'format':1,'state':'BLOCKED_SCHEMA_BASELINE_MISSING','release_base':'3ef28c7e5ee1704384b06cc5133dd1f91cbd331c','lab_parent':'e9cc0a790726bafeadbfd11ebe2d9b13e985360f',
'provider_first_ledger_version':'20260817163856','provider_ledger_rows_at_capture':758,
'current_baseline_blockers':['public.app_mutation_requests','public.kombax_solicitudes_alta','public.perfiles_club_publicos','public.eventos_competicion','public.kombax_entitlements','public.kombax_capacidades'],
'provider_ledger':ledger,'archived_sources':[], 'offline_test_sequence':[], 'schema_snapshots':[]}
for name in archive_names:
    p=archive/name
    if not p.exists(): raise ValueError(f'Archived reference missing: {name}')
    manifest['archived_sources'].append({**digest(p),'mode':'ARCHIVE_DO_NOT_EXECUTE'})
for rel in ['qa/fixtures/federation-events-20212-schema.sql','scripts/test-events-20212-integrated-sql.mjs']:
    manifest['offline_test_sequence'].append({**digest(REPO/rel),'mode':'TEST_ONLY_NO_REMOTE'})
for name in native_names:
    manifest['offline_test_sequence'].append({**digest(REPO/'supabase/deploy'/name),'mode':'TEST_ONLY_SEQUENCE_NOT_STAGING_MIGRATIONS'})
for n in ['preflight.sql','reference-schema.json','sandbox-schema.json','baseline-dependencies.json','dependency-closure.sql','dependency-closure.json']:
    manifest['schema_snapshots'].append(digest(HERE/n))
(HERE/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
print(f"9 exact historical provider references: {len(ledger)}; offline fixture sequence {len(manifest['offline_test_sequence'])}; archived sources {len(manifest['archived_sources'])}")

-- No writes; to run only with authorization before activation. Do not select personal data or references.
-- A collision across pending/paid paths can be legitimate until reviewed; never merge financial history automatically.
WITH manual_refs AS (
 SELECT club_id,lower(btrim(bank_reference)) ref FROM kx_collection_private.operations WHERE method='bank_transfer' AND state='paid'
 UNION ALL
 SELECT club_id,lower(btrim(bank_reference)) ref FROM kombax_payments.club_counter_sales_r282 WHERE method='bank_transfer' AND status='paid'
), claims AS (SELECT club_id,ref,count(*) n FROM manual_refs GROUP BY club_id,ref),
 validated_member_refs AS (
 SELECT club_id,lower(btrim(referencia)) ref,count(*) n FROM public.pagos
 WHERE estado_validacion='validado' AND metodo='transferencia' AND length(btrim(referencia)) BETWEEN 3 AND 120 GROUP BY club_id,lower(btrim(referencia))
)
SELECT
 (SELECT count(*) FROM claims WHERE ref IS NULL OR length(ref) NOT BETWEEN 3 AND 120) AS invalid_existing_manual_refs,
 (SELECT count(*) FROM claims WHERE n>1) AS manual_collision_groups,
 (SELECT count(*) FROM claims c JOIN validated_member_refs m USING(club_id,ref)) AS manual_member_overlap_groups,
 (SELECT count(*) FROM validated_member_refs WHERE n>1) AS member_shared_reference_groups;
-- Require zero invalid/manual collisions. For any overlap/manual-member ambiguity, reconcile records and scope separately; no automated mutation/deduplication.
SELECT count(*) AS unexpected_counter_rows FROM kombax_payments.club_counter_sales_r282
 WHERE method NOT IN ('cash','bank_transfer') OR status NOT IN ('pending','paid');
SELECT count(*) AS unrelated_existing_collection_card_paid_no_mode
 FROM kx_collection_private.operations WHERE state='paid' AND method='card' AND provider_livemode IS DISTINCT FROM true;
SELECT conname,pg_get_constraintdef(oid) AS deployed_constraint
 FROM pg_constraint WHERE conrelid='kombax_payments.club_counter_sales_r282'::regclass
 AND contype='c' AND (pg_get_constraintdef(oid) LIKE '%method%' OR pg_get_constraintdef(oid) LIKE '%status%');

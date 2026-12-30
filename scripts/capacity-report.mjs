// Physical database bytes include indexes. Local fixtures exclude provider and production overhead.
export async function capacity(db) {
  const {rows:[row]}=await db.query(`select pg_database_size(current_database())::bigint bytes,
    coalesce(sum(pg_indexes_size(relid)),0)::bigint indexes from pg_stat_user_tables`);
  const bytes=Number(row.bytes);
  return {MB:+(bytes/1e6).toFixed(2),indexMB:+(Number(row.indexes)/1e6).toFixed(2),
    abovePlanningLimit:bytes>=350000000};
}

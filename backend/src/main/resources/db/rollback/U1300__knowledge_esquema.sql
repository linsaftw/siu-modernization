-- Rollback de V1300__knowledge_esquema.sql. Solo elimina tablas del modulo knowledge (datos sinteticos).
drop index if exists ix_kn_job_status;
drop index if exists ix_kn_contribution_scope;
drop index if exists ix_kn_source_version_tenant;
drop table if exists kn_usage;
drop table if exists kn_job;
drop table if exists kn_review;
drop table if exists kn_contribution;
drop table if exists kn_membership;
drop table if exists kn_claim_citation;
drop table if exists kn_claim;
drop table if exists kn_edition;
drop table if exists kn_acl_epoch;
drop table if exists kn_source_version;
drop table if exists kn_source;

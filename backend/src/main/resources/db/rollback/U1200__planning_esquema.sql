-- Rollback de V1200__planning_esquema.sql (solo datos sinteticos; borra el esquema de planeamiento).
DROP TABLE IF EXISTS b_measurement;
DROP TABLE IF EXISTS b_review;
DROP TABLE IF EXISTS b_report;
DROP TABLE IF EXISTS b_metric;
DROP TABLE IF EXISTS b_import;
DROP TABLE IF EXISTS b_definition;
DROP TABLE IF EXISTS b_source;

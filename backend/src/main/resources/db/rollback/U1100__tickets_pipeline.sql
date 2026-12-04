-- Rollback de V1100__tickets_pipeline.sql (AI01). Solo borra tablas del modulo tickets.
drop index if exists ix_tk_ticket_run_status;
drop table if exists tk_approval;
drop table if exists tk_stage_event;
drop table if exists tk_ticket_run;

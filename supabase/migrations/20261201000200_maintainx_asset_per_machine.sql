-- MaintainX asset id per machine (was a hard-coded map in the prototype).
ALTER TABLE public.machines ADD COLUMN maintainx_asset_id bigint;

alter table watch_items add column if not exists rank_index integer;
alter table alerts add column if not exists metric text not null default 'price';

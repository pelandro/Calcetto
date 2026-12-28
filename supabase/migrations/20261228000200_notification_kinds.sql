-- I valori nuovi di un enum si possono usare solo dopo averli salvati: per questo stanno in un file a parte.
alter type public.notification_kind add value if not exists 'result_reminder';
alter type public.notification_kind add value if not exists 'role_changed';

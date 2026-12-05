-- Link do grupo do WhatsApp enviado na confirmação da inscrição
alter table configuracao add column if not exists link_grupo_whatsapp text not null default '';

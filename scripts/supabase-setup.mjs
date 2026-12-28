/**
 * Configura gli accessi del progetto Supabase online: indirizzi dell'app, codici di 6 cifre, email in italiano.
 * Lo lancia il flusso "Configura Supabase" su GitHub. Tocca solo i campi elencati qui sotto.
 */
import { readFileSync } from 'node:fs';

const env = (name) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Manca ${name} nei Secrets di GitHub`);
  return value;
};
const template = (name) => readFileSync(new URL(`../supabase/templates/${name}.html`, import.meta.url), 'utf8');

const configure = async () => {
  const ref = env('SUPABASE_PROJECT_ID');
  const smtpUser = env('SMTP_USER');
  const auth = {
    site_url: 'ognissanti://',
    uri_allow_list: 'ognissanti://**',
    external_email_enabled: true,
    mailer_autoconfirm: false,
    // per cambiare email servono due codici, uno al vecchio indirizzo e uno al nuovo
    mailer_secure_email_change_enabled: true,
    password_min_length: 8,
    mailer_otp_length: 6,
    mailer_otp_exp: 3600,
    smtp_host: process.env.SMTP_HOST?.trim() || 'smtp.gmail.com',
    smtp_port: process.env.SMTP_PORT?.trim() || '587',
    smtp_user: smtpUser,
    // Google mostra la password per app a gruppi di quattro lettere: gli spazi non ne fanno parte.
    smtp_pass: env('SMTP_PASS').replace(/\s+/g, ''),
    smtp_admin_email: process.env.SMTP_FROM?.trim() || smtpUser,
    smtp_sender_name: 'Ognissanti FC',
    rate_limit_email_sent: 30,
  };
  const templates = {
    mailer_subjects_confirmation: 'Conferma la tua email',
    mailer_templates_confirmation_content: template('confirmation'),
    mailer_subjects_recovery: 'Il tuo codice Ognissanti FC',
    mailer_templates_recovery_content: template('recovery'),
    mailer_subjects_email_change: 'Conferma la nuova email',
    mailer_templates_email_change_content: template('email_change'),
  };

  const patch = async (what, body) => {
    const res = await fetch(`${process.env.SUPABASE_API ?? 'https://api.supabase.com'}/v1/projects/${ref}/config/auth`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${env('SUPABASE_ACCESS_TOKEN')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`${what}: Supabase ha risposto ${res.status} ${(await res.text()).slice(0, 300)}`);
    console.log(`${what}: fatto`);
  };

  // Prima la posta: sul piano gratuito i testi si possono cambiare solo con un servizio email proprio.
  await patch('Accessi e posta', auth);
  await patch('Testi delle email', templates);
};

configure().catch((e) => {
  console.error(`::error::${e.message}`);
  process.exitCode = 1;
});

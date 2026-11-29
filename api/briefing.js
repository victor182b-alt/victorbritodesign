/*
  Recebe o formulário de /briefing e manda as respostas por email (via Resend).
  Variáveis de ambiente na Vercel (Settings → Environment Variables):
    RESEND_API_KEY   chave da conta em resend.com
    BRIEFING_TO      email que recebe os briefings
    BRIEFING_FROM    opcional; remetente de um domínio verificado no Resend
                     (sem domínio próprio, use "Briefing <onboarding@resend.dev>")
*/
const LABELS = {
  nome: 'Nome',
  contato: 'Contato',
  empresa: 'Empresa',
  presenca: 'Onde está hoje',
  perfil_cliente: 'Perfil de cliente',
  servicos_valores: 'Serviços e valores',
  diferencial: 'Diferencial',
  precisa: 'O que precisa',
  identidade: 'Identidade visual',
  objetivo: 'Objetivo',
  conteudo: 'Textos e fotos',
  referencias: 'Referências e concorrentes',
  prazo: 'Prazo',
  investimento: 'Investimento previsto',
  extra: 'Observações',
};
const REQUIRED = ['nome', 'contato', 'empresa', 'perfil_cliente', 'servicos_valores', 'diferencial'];

const escape = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Método não permitido' });
  }

  let body = req.body || {};
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { return res.status(400).json({ error: 'JSON inválido' }); }
  }

  /* campo isca: robôs preenchem, pessoas não veem */
  if (body.website) return res.status(200).json({ ok: true });

  const data = {};
  for (const key of Object.keys(LABELS)) data[key] = String(body[key] ?? '').trim().slice(0, 5000);
  if (REQUIRED.some(k => !data[k])) return res.status(400).json({ error: 'Campos obrigatórios faltando' });

  const { RESEND_API_KEY, BRIEFING_TO, BRIEFING_FROM } = process.env;
  if (!RESEND_API_KEY || !BRIEFING_TO) return res.status(500).json({ error: 'Envio não configurado' });

  const rows = Object.entries(LABELS).filter(([k]) => data[k]);
  const html = `<h2 style="font-family:sans-serif">Novo briefing: ${escape(data.empresa)}</h2>` + rows.map(([k, label]) =>
    `<p style="font-family:sans-serif;margin:0 0 16px"><strong>${label}</strong><br>${escape(data[k]).replace(/\n/g, '<br>')}</p>`
  ).join('');
  const text = rows.map(([k, label]) => `${label}:\n${data[k]}`).join('\n\n');

  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.contato) ? data.contato : undefined;

  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: BRIEFING_FROM || 'Briefing <onboarding@resend.dev>',
      to: BRIEFING_TO.split(',').map(s => s.trim()),
      reply_to: email,
      subject: `Briefing — ${data.empresa} (${data.nome})`,
      html,
      text,
    }),
  });

  if (!r.ok) {
    console.error('Resend', r.status, await r.text());
    return res.status(502).json({ error: 'Falha ao enviar' });
  }
  return res.status(200).json({ ok: true });
};

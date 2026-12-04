// Recibe los datos del formulario, los guarda en Supabase (tabla "leads")
// y manda el evento "Lead" al servidor de Meta (API de conversiones / CAPI).
// Las claves secretas viven en las variables de entorno de Vercel, nunca en el código.
const crypto = require('crypto');

function sha256(v) { return crypto.createHash('sha256').update(v).digest('hex'); }
function normEmail(e) { return String(e || '').trim().toLowerCase(); }
function normPhone(p) { return String(p || '').replace(/\D/g, ''); }

// Manda el evento "Lead" al servidor de Meta. No corta la respuesta si falla.
async function sendCapiLead(b, req) {
  const token = (process.env.META_CAPI_TOKEN || '').replace(/\s+/g, '');
  if (!token) return;
  const PIXEL_ID = '1679472437135295';
  const ua = req.headers['user-agent'] || '';
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();

  const user_data = {};
  if (b.mail) user_data.em = [sha256(normEmail(b.mail))];
  if (b.telefono) user_data.ph = [sha256(normPhone(b.telefono))];
  if (b.fbp) user_data.fbp = b.fbp;
  if (b.fbc) user_data.fbc = b.fbc;
  if (ua) user_data.client_user_agent = ua;
  if (ip) user_data.client_ip_address = ip;

  const event = {
    event_name: 'Lead',
    event_time: Math.floor(Date.now() / 1000),
    action_source: 'website',
    event_source_url: b.event_source_url || 'https://www.estudiocruza.com.ar/',
    user_data: user_data
  };
  if (b.event_id) event.event_id = b.event_id; // mismo id que el navegador => Meta no cuenta doble

  const resp = await fetch('https://graph.facebook.com/v24.0/' + PIXEL_ID + '/events?access_token=' + encodeURIComponent(token), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: [event] })
  });
  if (!resp.ok) { const t = await resp.text(); console.error('CAPI error', resp.status, t); }
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  try {
    const b = req.body || {};

    if (!b.nombre || !b.mail || !b.telefono || !b.marca || !b.presupuesto ||
        !Array.isArray(b.servicios) || b.servicios.length === 0) {
      res.status(400).json({ error: 'Faltan campos obligatorios' });
      return;
    }

    const row = {
      nombre: b.nombre,
      mail: b.mail,
      telefono: b.telefono,
      marca: b.marca,
      web: b.web || null,
      instagram: b.instagram || null,
      servicios: b.servicios,
      problema: b.problema || null,
      presupuesto: b.presupuesto,
      estado: 'Nuevo',
      origen: b.origen || null,
      utm_source: b.utm_source || null,
      utm_medium: b.utm_medium || null,
      utm_campaign: b.utm_campaign || null,
      utm_content: b.utm_content || null,
      fbp: b.fbp || null,
      fbc: b.fbc || null
    };

    const url = (process.env.SUPABASE_URL || '').trim();
    const key = (process.env.SUPABASE_SECRET_KEY || '').replace(/\s+/g, '');

    const resp = await fetch(url + '/rest/v1/leads', {
      method: 'POST',
      headers: {
        'apikey': key,
        'Authorization': 'Bearer ' + key,
        'Content-Type': 'application/json',
        'Prefer': 'return=minimal'
      },
      body: JSON.stringify(row)
    });

    if (!resp.ok) {
      const t = await resp.text();
      console.error('Supabase error', resp.status, t);
      res.status(500).json({ error: 'DB error' });
      return;
    }

    // Fase 5B: evento Lead al servidor de Meta. Si falla, el lead igual quedó guardado.
    try { await sendCapiLead(b, req); } catch (e) { console.error('CAPI exception', e); }

    res.status(200).json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error' });
  }
};

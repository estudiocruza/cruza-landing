// Puertita del PANEL (privada). Lee y actualiza leads en Supabase.
// Toda acción exige la contraseña del panel (vive en Vercel, no en el código).
const crypto = require('crypto');
function sha256(v) { return crypto.createHash('sha256').update(v).digest('hex'); }
function normEmail(e) { return String(e || '').trim().toLowerCase(); }
function normPhone(p) { return String(p || '').replace(/\D/g, ''); }

// Dispara una conversión "Purchase" a Meta (CAPI) cuando se cierra un cliente.
async function sendPurchase(lead, fee, req) {
  const token = (process.env.META_CAPI_TOKEN || '').replace(/\s+/g, '');
  if (!token) return;
  const PIXEL_ID = '1679472437135295';
  const ud = {};
  if (lead.mail) ud.em = [sha256(normEmail(lead.mail))];
  if (lead.telefono) ud.ph = [sha256(normPhone(lead.telefono))];
  if (lead.fbp) ud.fbp = lead.fbp;
  if (lead.fbc) ud.fbc = lead.fbc;
  const ua = req.headers['user-agent'] || ''; if (ua) ud.client_user_agent = ua;
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim(); if (ip) ud.client_ip_address = ip;
  const event = {
    event_name: 'Purchase',
    event_time: Math.floor(Date.now() / 1000),
    action_source: 'system_generated',
    event_id: 'ganado_' + (lead.id || Date.now()),
    user_data: ud,
    custom_data: { value: Number(fee) || 0, currency: 'ARS' }
  };
  const r = await fetch('https://graph.facebook.com/v24.0/' + PIXEL_ID + '/events?access_token=' + encodeURIComponent(token), {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: [event] })
  });
  if (!r.ok) { const t = await r.text(); console.error('Purchase CAPI', r.status, t); }
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return; }

  const b = req.body || {};
  const pass = process.env.PANEL_PASSWORD || '';
  if (!pass || String(b.password || '') !== pass) {
    res.status(401).json({ error: 'No autorizado' });
    return;
  }

  const url = (process.env.SUPABASE_URL || '').trim();
  const key = (process.env.SUPABASE_SECRET_KEY || '').replace(/\s+/g, '');
  const H = { apikey: key, 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json' };

  // Campos que el panel puede escribir (lista blanca)
  const ALLOWED = ['estado','nombre','mail','telefono','marca','web','instagram',
    'servicios','problema','presupuesto','origen','notas',
    'proxima_accion','proxima_accion_fecha','fee_mensual'];

  try {
    if (b.action === 'list') {
      const r = await fetch(url + '/rest/v1/leads?select=*&order=created_at.desc', { headers: H });
      if (!r.ok) { const t = await r.text(); console.error('list', r.status, t); res.status(500).json({ error: 'DB error' }); return; }
      const leads = await r.json();
      res.status(200).json({ leads });
      return;
    }

    if (b.action === 'update') {
      if (!b.id) { res.status(400).json({ error: 'Falta id' }); return; }
      const fields = b.fields || {};
      const patch = {};
      for (const k of ALLOWED) { if (k in fields) patch[k] = fields[k]; }
      if (Object.keys(patch).length === 0) { res.status(400).json({ error: 'Nada para actualizar' }); return; }
      const r = await fetch(url + '/rest/v1/leads?id=eq.' + encodeURIComponent(b.id), {
        method: 'PATCH',
        headers: Object.assign({ 'Prefer': 'return=minimal' }, H),
        body: JSON.stringify(patch)
      });
      if (!r.ok) { const t = await r.text(); console.error('update', r.status, t); res.status(500).json({ error: 'DB error' }); return; }
      res.status(200).json({ ok: true });
      return;
    }

    if (b.action === 'create') {
      const f = b.fields || {};
      const row = {
        nombre: f.nombre || null,
        mail: f.mail || null,
        telefono: f.telefono || null,
        marca: f.marca || null,
        web: f.web || null,
        instagram: f.instagram || null,
        servicios: Array.isArray(f.servicios) ? f.servicios : [],
        problema: f.problema || null,
        presupuesto: f.presupuesto || null,
        estado: f.estado || 'Nuevo',
        origen: 'fuera de anuncio',
        notas: f.notas || null
      };
      const r = await fetch(url + '/rest/v1/leads', {
        method: 'POST',
        headers: Object.assign({ 'Prefer': 'return=minimal' }, H),
        body: JSON.stringify(row)
      });
      if (!r.ok) { const t = await r.text(); console.error('create', r.status, t); res.status(500).json({ error: 'DB error' }); return; }
      res.status(200).json({ ok: true });
      return;
    }

    if (b.action === 'ganado') {
      if (!b.id) { res.status(400).json({ error: 'Falta id' }); return; }
      const fee = Number(b.fee) || 0;
      const r = await fetch(url + '/rest/v1/leads?id=eq.' + encodeURIComponent(b.id), {
        method: 'PATCH',
        headers: Object.assign({ 'Prefer': 'return=representation' }, H),
        body: JSON.stringify({ estado: 'Ganado', fee_mensual: fee })
      });
      if (!r.ok) { const t = await r.text(); console.error('ganado', r.status, t); res.status(500).json({ error: 'DB error' }); return; }
      const rows = await r.json();
      const lead = (rows && rows[0]) || {};
      // Conversión a Meta. Si falla, el lead igual quedó marcado como Ganado.
      try { await sendPurchase(lead, fee, req); } catch (e) { console.error('purchase exception', e); }
      res.status(200).json({ ok: true });
      return;
    }

    res.status(400).json({ error: 'Acción desconocida' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error' });
  }
};

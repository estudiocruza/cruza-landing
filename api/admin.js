// Puertita del PANEL (privada). Lee y actualiza leads en Supabase.
// Toda acción exige la contraseña del panel (vive en Vercel, no en el código).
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

    res.status(400).json({ error: 'Acción desconocida' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error' });
  }
};

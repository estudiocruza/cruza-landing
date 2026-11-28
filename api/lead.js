// Recibe los datos del formulario y los guarda en Supabase (tabla "leads").
// La clave secreta vive en las variables de entorno de Vercel, nunca en el código.
module.exports = async (req, res) => {
  // --- DIAGNOSTICO TEMPORAL (se elimina después) ---
  if (req.method === 'GET') {
    const url = process.env.SUPABASE_URL || '';
    const key = process.env.SUPABASE_SECRET_KEY || '';
    let testStatus = null, testBody = null;
    try {
      const r = await fetch(url + '/rest/v1/leads', {
        method: 'POST',
        headers: {
          'apikey': key,
          'Authorization': 'Bearer ' + key,
          'Content-Type': 'application/json',
          'Prefer': 'return=minimal'
        },
        body: JSON.stringify({
          nombre: '__diagnostico__', mail: 'd@d.com', telefono: '0',
          marca: 'diag', servicios: ['diag'], presupuesto: 'diag', estado: 'Nuevo'
        })
      });
      testStatus = r.status;
      testBody = await r.text();
    } catch (e) {
      testBody = 'fetch fallo: ' + e.message;
    }
    res.status(200).json({
      url_configurada: url ? (url.slice(0, 35) + '...') : 'VACIA',
      url_termina_en_barra: url.endsWith('/'),
      clave_empieza_con: key ? key.slice(0, 10) : 'VACIA',
      clave_largo: key.length,
      prueba_insert_status: testStatus,
      prueba_insert_respuesta: testBody
    });
    return;
  }
  // --- FIN DIAGNOSTICO ---

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  try {
    const b = req.body || {};

    // Campos obligatorios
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
      utm_content: b.utm_content || null
    };

    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY;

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

    res.status(200).json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error' });
  }
};

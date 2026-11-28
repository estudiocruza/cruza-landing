// Recibe los datos del formulario y los guarda en Supabase (tabla "leads").
// La clave secreta vive en las variables de entorno de Vercel, nunca en el código.
module.exports = async (req, res) => {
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

    // Limpiamos espacios o saltos de línea que puedan haberse colado al copiar/pegar.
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

    res.status(200).json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Server error' });
  }
};

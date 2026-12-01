export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY belum ditetapkan pada Environment Variables Vercel.' });
  }

  try {
    const { prompt = '', aspectRatio = '9:16' } = req.body || {};
    if (!prompt) {
      return res.status(400).json({ error: 'Prompt poster kosong.' });
    }

    const imgModels = ['gemini-nano-banana-2.1', 'gemini-3.1-flash-lite-image', 'gemini-3.1-flash-image'];
    let lastStatus = 500;
    let lastErr = 'Penjanaan imej AI tidak tersedia pada pelan kunci API semasa.';

    for (const model of imgModels) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const upstream = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseModalities: ['IMAGE'],
            imageConfig: { aspectRatio }
          }
        })
      });

      if (upstream.ok) {
        const json = await upstream.json();
        const parts = json?.candidates?.[0]?.content?.parts || [];
        const imgPart = parts.find((pt) => pt.inlineData && pt.inlineData.data);
        if (imgPart) {
          const dataUrl = `data:${imgPart.inlineData.mimeType || 'image/png'};base64,${imgPart.inlineData.data}`;
          return res.status(200).json({ dataUrl, model });
        }
      } else {
        lastStatus = upstream.status;
        lastErr = await upstream.text();
        if (upstream.status !== 404) break;
      }
    }

    return res.status(lastStatus).json({
      error: lastStatus === 429 || lastStatus === 403
        ? 'Penjanaan Poster AI memerlukan pelan bil aktif pada Kunci API Gemini. Anda masih boleh guna mod Sketchnote Vektor (percuma & ejaan tepat).'
        : lastErr.slice(0, 200)
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Ralat pelayan semasa menjana poster AI.' });
  }
}

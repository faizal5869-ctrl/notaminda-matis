export const config = {
  api: {
    bodyParser: {
      sizeLimit: '25mb'
    }
  }
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY belum ditetapkan pada pelayan.' });
  }

  try {
    const { transcript, audioBase64, mimeType, model = 'gemini-3.5-flash-lite' } = req.body || {};
    const promptText =
      'Anda ialah setiausaha mesyuarat profesional di Malaysia. ' +
      'Analisis audio atau transkrip mesyuarat (Bahasa Melayu / English) ini dan pulangkan JSON SAHAJA mengikut skema berikut: ' +
      '{"transcript":"transkrip penuh","chairSpeech":"ringkasan 1.0 ucapan pengerusi","confirmPrev":"2.0 pengesahan minit lalu","arising":[{"item":"","status":"","action":""}],"decisions":[{"agenda":"","decision":"","action":"PIC & Tarikh"}],"closing":"5.0 hal-hal lain & penangguhan","attendees":["nama jika disebut"]}.';

    const parts = [{ text: promptText }];
    if (transcript) parts.push({ text: 'TRANSKRIP SEDIA ADA:\n' + transcript });
    if (audioBase64) {
      parts.push({
        inline_data: {
          mime_type: mimeType || 'audio/mp4',
          data: audioBase64
        }
      });
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { responseMimeType: 'application/json' }
      })
    });

    if (!upstream.ok) {
      const errText = await upstream.text();
      return res.status(upstream.status).json({ error: errText });
    }

    const data = await upstream.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    return res.status(200).json(JSON.parse(cleaned));
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Ralat pelayan' });
  }
}

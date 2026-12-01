export const config = {
  api: {
    bodyParser: {
      sizeLimit: '4.5mb'
    }
  }
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY belum ditetapkan pada Environment Variables Vercel.' });
  }

  try {
    const {
      transcript = '',
      audioBase64 = '',
      mimeType = 'audio/mp4',
      model = 'gemini-3.5-flash-lite',
      glossary = '',
      mode = 'meeting'
    } = req.body || {};

    const glossaryNote = glossary
      ? ` KONTEKS & KAMUS NAMA KHAS (WAJIB gunakan ejaan tepat ini jika disebut atau bunyinya hampir sama dalam audio): ${glossary}.`
      : '';

    const promptText = mode === 'lecture'
      ? 'Anda ialah penyedia nota ceramah, kuliah dan taklimat profesional di Malaysia. ' +
        'Analisis audio atau transkrip ceramah/kuliah (Bahasa Melayu / English / istilah Arab) ini dan pulangkan JSON SAHAJA mengikut skema berikut: ' +
        '{"transcript":"transkrip penuh","chairSpeech":"ringkasan eksekutif keseluruhan ceramah dalam 3-4 ayat","confirmPrev":"objektif dan tema utama ceramah","arising":[{"item":"dalil, ayat al-Quran, hadis, petikan atau rujukan penting","status":"huraian ringkas","action":"fokus/konteks"}],"decisions":[{"agenda":"tajuk isi penting / subtopik","decision":"huraian lengkap dan jelas","action":"pengajaran / aplikasi praktikal"}],"closing":"kesimpulan dan penutup ceramah","attendees":["nama penceramah atau tetamu jika disebut"]}.' +
        glossaryNote +
        ' Jangan tambah teks markdown di luar JSON.'
      : 'Anda ialah setiausaha mesyuarat profesional di Malaysia. ' +
        'Analisis audio atau transkrip mesyuarat (Bahasa Melayu / English) ini dan pulangkan JSON SAHAJA mengikut skema berikut: ' +
        '{"transcript":"transkrip penuh","chairSpeech":"ringkasan 1.0 ucapan pengerusi","confirmPrev":"2.0 pengesahan minit lalu","arising":[{"item":"","status":"","action":""}],"decisions":[{"agenda":"","decision":"","action":"PIC & Tarikh"}],"closing":"5.0 hal-hal lain & penangguhan","attendees":["nama jika disebut"]}.' +
        glossaryNote +
        ' Jangan tambah teks markdown di luar JSON.';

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

    const fallbackModels = ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.1-flash-lite'];
    const tryOrder = [model, ...fallbackModels.filter((m) => m !== model)];

    let data = null;
    let lastStatus = 500;
    let lastErr = 'Gagal menghubungi API Gemini.';

    for (const m of tryOrder) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const upstream = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { responseMimeType: 'application/json' }
        })
      });

      if (upstream.ok) {
        data = await upstream.json();
        break;
      }

      lastStatus = upstream.status;
      lastErr = await upstream.text();
      if (upstream.status !== 404) break;
    }

    if (!data) {
      return res.status(lastStatus).json({ error: lastErr.slice(0, 200) });
    }

    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    return res.status(200).json(JSON.parse(cleaned));
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Ralat pelayan' });
  }
}

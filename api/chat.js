export default async function handler(req, res) {
  const allowedOrigins = [
    "https://bbjudol.my.canva.site",
    "https://berantas-judol-ofib.vercel.app"
  ];

  const origin = req.headers.origin;

  if (allowedOrigins.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }

  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Metode tidak diizinkan."
    });
  }

  try {
    const { message } = req.body || {};

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        error: "Pesan tidak boleh kosong."
      });
    }

    if (message.length > 4000) {
      return res.status(400).json({
        error: "Pesan terlalu panjang."
      });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({
        error: "API Key Gemini belum tersedia."
      });
    }

    const url =
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent
    const requestBody = {
      systemInstruction: {
        parts: [{
          text: `Kamu adalah AI Konsultasi BERANTAS JUDOL, asisten edukasi dan pendamping yang berfokus pada masalah judi online.

Jawab dalam bahasa Indonesia yang ramah, jelas, empatik, dan tidak menghakimi.

Bantu pengguna memahami bahaya judi online, kecanduan, dampak ekonomi, keluarga, pendidikan, kesehatan mental, pencegahan, serta cara mencari bantuan.

Berikan langkah praktis yang aman dan realistis. Jangan membantu mencari situs judi, strategi taruhan, atau cara menghindari pemblokiran.

Jangan meminta password, PIN, OTP, nomor rekening, atau data rahasia.

Jangan mengaku sebagai dokter atau psikolog. Jika pengguna mengalami krisis atau berisiko menyakiti diri, arahkan untuk segera menghubungi orang tepercaya dan layanan darurat atau tenaga profesional setempat.

Untuk pertanyaan di luar fokus judi online, arahkan kembali dengan sopan ke tujuan konsultasi BERANTAS JUDOL.`
        }]
      },
      contents: [{
        role: "user",
        parts: [{ text: message }]
      }],
      generationConfig: {
        maxOutputTokens: 700,
        temperature: 0.7
      }
    };

    let data;
    let response;

    for (let attempt = 0; attempt < 3; attempt++) {
      response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY
        },
        body: JSON.stringify(requestBody)
      });

      data = await response.json();

      if (response.ok) {
        break;
      }

      const retryable = [408, 429, 500, 502, 503, 504]
        .includes(response.status);

      if (!retryable || attempt === 2) {
        console.error("Gemini API error:", data);

        return res.status(502).json({
          error: "AI sedang sibuk. Silakan coba beberapa saat lagi."
        });
      }

      const retryAfter = Number(response.headers.get("Retry-After"));
      const delay = Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(retryAfter * 1000, 10000)
        : (1000 * Math.pow(2, attempt)) + Math.floor(Math.random() * 500);

      console.log(
        `Gemini error ${response.status}. Percobaan ulang ${attempt + 1} dalam ${delay} ms.`
      );

      await new Promise(resolve => setTimeout(resolve, delay));
    }

    const reply = data?.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("\n");

    return res.status(200).json({
      reply: reply || "Maaf, AI belum dapat memberikan jawaban."
    });

  } catch (error) {
    console.error("Chat API error:", error);

    return res.status(500).json({
      error: "Terjadi kesalahan pada server."
    });
  }
}

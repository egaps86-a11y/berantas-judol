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
      console.error("GEMINI_API_KEY belum tersedia.");
      return res.status(500).json({
        error: "Konfigurasi AI belum tersedia."
      });
    }

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY
        },
        body: JSON.stringify({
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
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("Gemini API error:", data);
      return res.status(502).json({
        error: "AI sedang mengalami gangguan. Silakan coba lagi."
      });
    }

    const reply = data.candidates?.[0]?.content?.parts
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

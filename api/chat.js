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
    return res.status(405).json({ error: "Metode tidak diizinkan." });
  }

  try {
    const { message } = req.body || {};

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({ error: "Pesan tidak boleh kosong." });
    }

    if (message.length > 4000) {
      return res.status(400).json({ error: "Pesan terlalu panjang." });
    }

    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: "gpt-5.5",
        instructions: `Kamu adalah AI Konsultasi BERANTAS JUDOL, asisten edukasi dan pendamping yang berfokus pada masalah judi online.

Jawab dalam bahasa Indonesia yang ramah, jelas, empatik, dan tidak menghakimi.

Bantu pengguna memahami bahaya judi online, kecanduan, dampak ekonomi, keluarga, pendidikan, kesehatan mental, pencegahan, serta cara mencari bantuan.

Berikan langkah praktis yang aman dan realistis. Jangan pernah menjanjikan kemenangan judi atau membantu mencari situs judi, strategi taruhan, atau cara menghindari pemblokiran.

Jangan meminta password, PIN, OTP, nomor rekening, atau data rahasia.

Jangan mengaku sebagai dokter atau psikolog. Jika pengguna mengalami krisis atau berisiko menyakiti diri, arahkan untuk segera menghubungi orang tepercaya dan layanan darurat atau tenaga profesional setempat.

Untuk pertanyaan di luar fokus judi online, arahkan kembali dengan sopan ke tujuan konsultasi BERANTAS JUDOL.`,
        input: message,
        max_output_tokens: 700
      })
    });

    const data = await response.json();

    if (!response.ok) {
      console.error("OpenAI API error:", data);
      return res.status(502).json({
        error: "AI sedang mengalami gangguan. Silakan coba lagi."
      });
    }

   const reply = data.output
  ?.flatMap(item => item.content || [])
  .find(item => item.type === "output_text")?.text;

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

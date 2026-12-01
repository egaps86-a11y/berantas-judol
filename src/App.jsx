import React, { useEffect, useState } from 'react';
import { supabase, supabaseConfigured } from './supabase';
import {
  ShieldCheck, LogOut, LayoutDashboard, FileText, PlusCircle,
  Search, Upload, AlertCircle, CheckCircle2, Clock3, XCircle,
  Eye, RefreshCw, MessageCircle, Send, Bot, MapPin, HeartHandshake,
  BookOpen, Mic, Volume2, X
} from 'lucide-react';

const STATUS = {
  menunggu: { label: 'Menunggu', icon: Clock3 },
  diproses: { label: 'Diproses', icon: RefreshCw },
  selesai: { label: 'Selesai', icon: CheckCircle2 },
  ditolak: { label: 'Ditolak', icon: XCircle }
};

const CATEGORIES = [
  'Situs judi online',
  'Akun media sosial',
  'Iklan atau konten',
  'Nomor telepon / WhatsApp',
  'Lainnya'
];

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_FILES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf'
];

const HELP_CATEGORIES = [
  'Psikolog',
  'Psikiater',
  'Rumah Sakit Jiwa',
  'Puskesmas',
  'Klinik kesehatan mental',
  'Pusat rehabilitasi'
];

const makeTicket = () =>
  `BJ-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

function Notice({ children, type = 'info' }) {
  return (
    <div className={`notice ${type}`}>
      <AlertCircle size={17} />
      <span>{children}</span>
    </div>
  );
}

function StatusPill({ status }) {
  const item = STATUS[status] || STATUS.menunggu;
  const Icon = item.icon;

  return (
    <span className={`status ${status}`}>
      <Icon size={14} /> {item.label}
    </span>
  );
}

function PageTitle({ title, description }) {
  return (
    <div className="page-title">
      <h1>{title}</h1>
      {description && <p>{description}</p>}
    </div>
  );
}

function Chatbot() {
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content:
        'Halo! Saya asisten BERANTAS JUDOL. Saya bisa membantu memberikan informasi tentang bahaya judi online, kecanduan, dan langkah mencari pertolongan. Apa yang ingin kamu tanyakan?'
    }
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);

  async function sendMessage(event) {
    event?.preventDefault();

    const question = input.trim();
    if (!question || sending) return;

    const updated = [...messages, { role: 'user', content: question }];
    setMessages(updated);
    setInput('');
    setSending(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: question,
          messages: updated
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Chatbot sedang tidak dapat digunakan.');
      }

      const answer =
        data.reply ||
        data.response ||
        data.answer ||
        data.text ||
        data.candidates?.[0]?.content?.parts?.[0]?.text ||
        'Maaf, saya belum dapat memberikan jawaban.';

      setMessages(prev => [
        ...prev,
        { role: 'assistant', content: answer }
      ]);
    } catch (error) {
      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: `Maaf, terjadi kendala: ${error.message}. Silakan coba kembali.`
        }
      ]);
    } finally {
      setSending(false);
    }
  }

  function startVoice() {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert('Browser belum mendukung fitur pengenalan suara.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'id-ID';
    recognition.interimResults = false;

    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);

    recognition.onresult = event => {
      const transcript = event.results[0][0].transcript;
      setInput(transcript);
    };

    recognition.start();
  }

  function speak(text) {
    if (!('speechSynthesis' in window)) {
      alert('Browser tidak mendukung fitur suara.');
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'id-ID';
    window.speechSynthesis.speak(utterance);
  }

  return (
    <section className="bj-chat-root">
      <div className="bj-chat-heading">
        <div className="bj-chat-avatar"><Bot size={22} /></div>
        <div>
          <h3>Chatbot AI BERANTAS JUDOL</h3>
          <p>Asisten informasi dan pendamping awal</p>
        </div>
      </div>

      <div className="bj-chat-messages">
        {messages.map((message, index) => (
          <div
            key={index}
            className={`bj-chat-message ${message.role === 'user' ? 'user' : 'assistant'}`}
          >
            <div>{message.content}</div>
            {message.role === 'assistant' && (
              <button
                type="button"
                className="bj-chat-speak"
                onClick={() => speak(message.content)}
                title="Dengarkan jawaban"
              >
                <Volume2 size={15} />
              </button>
            )}
          </div>
        ))}
        {sending && (
          <div className="bj-chat-message assistant">
            Sedang menyiapkan jawaban...
          </div>
        )}
      </div>

      <form className="bj-chat-form" onSubmit={sendMessage}>
        <button
          type="button"
          className="bj-chat-voice"
          onClick={startVoice}
          title="Gunakan suara"
        >
          <Mic size={18} />
        </button>

        <input
          value={input}
          onChange={event => setInput(event.target.value)}
          placeholder={listening ? 'Mendengarkan...' : 'Tulis pertanyaan kamu...'}
          disabled={sending}
        />

        <button type="submit" disabled={sending || !input.trim()}>
          <Send size={18} />
        </button>
      </form>

      <p className="bj-chat-disclaimer">
        Chatbot ini memberikan informasi awal, bukan pengganti konsultasi
        profesional. Jika berada dalam kondisi darurat, segera hubungi layanan
        darurat atau tenaga kesehatan.
      </p>
    </section>
  );
}

function HelpPage() {
  const [city, setCity] = useState('');
  const [category, setCategory] = useState('Psikolog');

  function searchHelp(event) {
    event.preventDefault();

    if (!city.trim()) {
      alert('Masukkan nama kota atau daerah terlebih dahulu.');
      return;
    }

    const query = `${category} di ${city}`;
    window.open(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
      '_blank',
      'noopener,noreferrer'
    );
  }

  return (
    <div className="page-content">
      <PageTitle
        title="Cari Bantuan"
        description="Temukan layanan kesehatan mental dan dapatkan informasi awal mengenai pemulihan dari kecanduan judi online."
      />

      <section className="help-search-card">
        <div className="section-heading">
          <MapPin size={22} />
          <div>
            <h2>Cari Layanan Kesehatan Mental</h2>
            <p>Temukan fasilitas kesehatan di sekitar daerah kamu.</p>
          </div>
        </div>

        <form onSubmit={searchHelp} className="help-search-form">
          <label>
            Jenis layanan
            <select
              value={category}
              onChange={event => setCategory(event.target.value)}
            >
              {HELP_CATEGORIES.map(item => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>

          <label>
            Kota atau daerah
            <input
              value={city}
              onChange={event => setCity(event.target.value)}
              placeholder="Contoh: Yogyakarta"
            />
          </label>

          <button type="submit">
            <Search size={17} /> Cari layanan
          </button>
        </form>
      </section>

      <section className="help-info-card">
        <HeartHandshake size={25} />
        <div>
          <h2>Pemulihan dari kecanduan judi online</h2>
          <p>
            Pemulihan membutuhkan proses. Langkah awal yang dapat dilakukan
            adalah mengakui adanya masalah, membatasi akses ke situs judi,
            menghindari lingkungan pemicu, dan meminta dukungan orang yang
            dipercaya.
          </p>
          <p>
            Konsultasi dengan psikolog atau psikiater dapat membantu seseorang
            memahami perilaku berjudi dan mendapatkan pendampingan yang tepat.
          </p>
        </div>
      </section>

      <section className="help-chat-section">
        <div className="section-heading">
          <Bot size={24} />
          <div>
            <h2>Konsultasi Informasi dengan Chatbot AI</h2>
            <p>
              Tanyakan seputar judi online, dampak kecanduan, dan langkah
              mendapatkan bantuan.
            </p>
          </div>
        </div>
        <Chatbot />
      </section>
    </div>
  );
}

function EducationPage() {
  const topics = [
    {
      title: 'Mengenal Judi Online',
      text: 'Judi online adalah aktivitas mempertaruhkan uang atau barang bernilai melalui platform digital dengan harapan memperoleh keuntungan.'
    },
    {
      title: 'Bahaya dan Dampak',
      text: 'Judi online dapat menimbulkan kerugian finansial, konflik keluarga, gangguan hubungan sosial, dan masalah psikologis.'
    },
    {
      title: 'Ciri-Ciri Kecanduan',
      text: 'Beberapa tanda yang perlu diperhatikan adalah sulit berhenti, terus mengejar kekalahan, berbohong mengenai aktivitas berjudi, dan mengabaikan tanggung jawab.'
    },
    {
      title: 'Cara Menghindari',
      text: 'Hindari tautan dan promosi judi, batasi akses ke platform pemicu, kelola keuangan, dan isi waktu dengan kegiatan yang sehat.'
    },
    {
      title: 'Cara Mendapatkan Bantuan',
      text: 'Bicarakan masalah dengan orang yang dipercaya dan pertimbangkan konsultasi dengan tenaga kesehatan mental.'
    },
    {
      title: 'Dasar Hukum',
      text: 'Aktivitas perjudian dilarang oleh hukum Indonesia. Ketentuan pidananya antara lain diatur dalam Pasal 426 dan Pasal 427 UU Nomor 1 Tahun 2023 tentang KUHP.'
    }
  ];

  return (
    <div className="page-content">
      <PageTitle
        title="Edukasi Anti Judi Online"
        description="Kenali risiko judi online dan pahami langkah pencegahan serta pemulihannya."
      />

      <div className="education-grid">
        {topics.map((topic, index) => (
          <article className="education-card" key={topic.title}>
            <span className="education-number">0{index + 1}</span>
            <h3>{topic.title}</h3>
            <p>{topic.text}</p>
          </article>
        ))}
      </div>
    </div>
  );
}

function AuthPage({ onLogin, busy, error, setMode, mode }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  return (
    <main className="auth-screen">
      <form
        className="auth-card"
        onSubmit={event => {
          event.preventDefault();
          onLogin(email, password);
        }}
      >
        <div className="brand-mark"><ShieldCheck size={32} /></div>
        <h1>BERANTAS JUDOL</h1>
        <p>STOP JUDI ONLINE, SELAMATKAN MASA DEPAN!</p>

        <h2>{mode === 'login' ? 'Masuk ke akun' : 'Buat akun baru'}</h2>

        {error && <Notice type="error">{error}</Notice>}

        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={event => setEmail(event.target.value)}
            placeholder="Masukkan email"
            required
          />
        </label>

        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={event => setPassword(event.target.value)}
            placeholder="Masukkan password"
            minLength={6}
            required
          />
        </label>

        <button className="primary-button" type="submit" disabled={busy}>
          {busy
            ? 'Memproses...'
            : mode === 'login'
              ? 'Masuk'
              : 'Daftar'}
        </button>

        <p className="auth-switch">
          {mode === 'login' ? 'Belum punya akun?' : 'Sudah punya akun?'}
          <button
            type="button"
            onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
          >
            {mode === 'login' ? 'Daftar' : 'Masuk'}
          </button>
        </p>
      </form>
    </main>
  );
}

function ReportForm({ onSubmit, busy }) {
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [reportUrl, setReportUrl] = useState('');
  const [phone, setPhone] = useState('');
  const [chronology, setChronology] = useState('');
  const [evidence, setEvidence] = useState(null);

  async function submit(event) {
    event.preventDefault();

    if (evidence) {
      if (!ALLOWED_FILES.includes(evidence.type)) {
        alert('Format bukti harus JPG, PNG, WEBP, atau PDF.');
        return;
      }

      if (evidence.size > MAX_FILE_SIZE) {
        alert('Ukuran bukti maksimal 10 MB.');
        return;
      }
    }

    await onSubmit({
      category,
      report_url: reportUrl,
      phone_number: phone,
      chronology,
      evidence
    });
  }

  return (
    <div className="page-content">
      <PageTitle
        title="Buat Laporan"
        description="Laporkan situs, akun, iklan, atau aktivitas yang berkaitan dengan judi online."
      />

      <form className="report-form" onSubmit={submit}>
        <label>
          Kategori laporan
          <select
            value={category}
            onChange={event => setCategory(event.target.value)}
          >
            {CATEGORIES.map(item => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>

        <label>
          URL atau tautan terkait
          <input
            value={reportUrl}
            onChange={event => setReportUrl(event.target.value)}
            placeholder="https://..."
          />
        </label>

        <label>
          Nomor telepon / WhatsApp (jika ada)
          <input
            value={phone}
            onChange={event => setPhone(event.target.value)}
            placeholder="Masukkan nomor terkait"
          />
        </label>

        <label>
          Kronologi laporan
          <textarea
            value={chronology}
            onChange={event => setChronology(event.target.value)}
            placeholder="Jelaskan informasi yang ingin dilaporkan..."
            rows={6}
            required
          />
        </label>

        <label>
          Bukti pendukung (opsional)
          <div className="upload-area">
            <Upload size={22} />
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp,.pdf"
              onChange={event => setEvidence(event.target.files?.[0] || null)}
            />
            <span>{evidence ? evidence.name : 'Pilih file bukti (maksimal 10 MB)'}</span>
          </div>
        </label>

        <button className="primary-button" type="submit" disabled={busy}>
          <PlusCircle size={17} />
          {busy ? 'Mengirim laporan...' : 'Kirim laporan'}
        </button>
      </form>
    </div>
  );
}

function ReportsPage({ reports, isAdmin, onUpdate, onSelect }) {
  const [filter, setFilter] = useState('semua');
  const [search, setSearch] = useState('');

  const visibleReports = reports.filter(report => {
    const matchesStatus = filter === 'semua' || report.status === filter;
    const query = search.toLowerCase();

    const matchesSearch =
      (report.ticket_number || '').toLowerCase().includes(query) ||
      (report.category || '').toLowerCase().includes(query) ||
      (report.chronology || '').toLowerCase().includes(query);

    return matchesStatus && matchesSearch;
  });

  return (
    <div className="page-content">
      <PageTitle
        title={isAdmin ? 'Kelola Laporan' : 'Laporan Saya'}
        description={
          isAdmin
            ? 'Periksa dan kelola laporan yang dikirim pengguna.'
            : 'Pantau perkembangan laporan yang telah kamu kirim.'
        }
      />

      <div className="report-toolbar">
        <input
          value={search}
          onChange={event => setSearch(event.target.value)}
          placeholder="Cari nomor tiket atau kategori..."
        />

        <select value={filter} onChange={event => setFilter(event.target.value)}>
          <option value="semua">Semua status</option>
          {Object.keys(STATUS).map(status => (
            <option key={status} value={status}>{STATUS[status].label}</option>
          ))}
        </select>
      </div>

      {visibleReports.length === 0 ? (
        <div className="empty-state">
          <FileText size={32} />
          <p>Belum ada laporan yang ditemukan.</p>
        </div>
      ) : (
        <div className="report-list">
          {visibleReports.map(report => (
            <article className="report-card" key={report.id}>
              <div>
                <span className="ticket-number">{report.ticket_number}</span>
                <h3>{report.category}</h3>
                <p>{report.chronology}</p>
                <small>
                  {new Date(report.created_at).toLocaleString('id-ID')}
                </small>
              </div>

              <div className="report-card-actions">
                <StatusPill status={report.status} />
                <button type="button" onClick={() => onSelect(report)}>
                  <Eye size={16} /> Detail
                </button>

                {isAdmin && (
                  <select
                    value={report.status}
                    onChange={event => onUpdate(report.id, event.target.value)}
                  >
                    {Object.keys(STATUS).map(status => (
                      <option key={status} value={status}>
                        {STATUS[status].label}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function ReportDetail({ report, onClose }) {
  if (!report) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={event => event.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>
          <X size={20} />
        </button>

        <h2>Detail Laporan</h2>
        <p><strong>Nomor tiket:</strong> {report.ticket_number}</p>
        <p><strong>Kategori:</strong> {report.category}</p>
        <p><strong>Status:</strong> <StatusPill status={report.status} /></p>
        <p><strong>Tautan:</strong> {report.report_url || '-'}</p>
        <p><strong>Nomor telepon:</strong> {report.phone_number || '-'}</p>
        <p><strong>Kronologi:</strong></p>
        <p>{report.chronology}</p>
        {report.rejection_reason && (
          <p><strong>Alasan penolakan:</strong> {report.rejection_reason}</p>
        )}
        {report.evidence_url && (
          <a href={report.evidence_url} target="_blank" rel="noreferrer">
            Lihat bukti pendukung
          </a>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [mode, setMode] = useState('login');
  const [page, setPage] = useState('dashboard');
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState(null);

  const isAdmin = profile?.role === 'admin';

  async function loadProfile(userId) {
    const { data, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (profileError) {
      setError(profileError.message);
      setProfile(null);
    } else {
      setProfile(data);
    }

    setLoading(false);
  }

  async function loadReports() {
    if (!session?.user?.id) return;

    let query = supabase
      .from('reports')
      .select('*')
      .order('created_at', { ascending: false });

    if (!isAdmin) {
      query = query.eq('user_id', session.user.id);
    }

    const { data, error: reportsError } = await query;

    if (reportsError) {
      setError(reportsError.message);
      return;
    }

    setReports(data || []);
  }

  useEffect(() => {
    if (!supabaseConfigured) {
      setLoading(false);
      return;
    }

    let active = true;

    async function initialize() {
      const { data, error: authError } = await supabase.auth.getSession();

      if (!active) return;

      if (authError) setError(authError.message);

      const currentSession = data.session;
      setSession(currentSession);

      if (currentSession) {
        await loadProfile(currentSession.user.id);
      } else {
        setLoading(false);
      }
    }

    initialize();

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);

      if (nextSession) {
        loadProfile(nextSession.user.id);
      } else {
        setProfile(null);
        setReports([]);
        setLoading(false);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (session && profile) loadReports();
  }, [session, profile]);

  async function handleAuth(email, password) {
    setBusy(true);
    setError('');

    try {
      if (mode === 'login') {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email,
          password
        });

        if (authError) throw authError;
      } else {
        const { data, error: authError } = await supabase.auth.signUp({
          email,
          password
        });

        if (authError) throw authError;

        if (data.user && !data.session) {
          setNotice('Pendaftaran berhasil. Silakan periksa email untuk verifikasi akun.');
        }
      }
    } catch (authError) {
      setError(authError.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setPage('dashboard');
  }

  async function submitReport(formData) {
    setBusy(true);
    setError('');
    setNotice('');

    try {
      let evidenceUrl = null;

      if (formData.evidence) {
        const extension = formData.evidence.name.split('.').pop();
        const filePath =
          `${session.user.id}/${Date.now()}-${crypto.randomUUID()}.${extension}`;

        const { error: uploadError } = await supabase.storage
          .from('report-evidence')
          .upload(filePath, formData.evidence, {
            upsert: false,
            contentType: formData.evidence.type
          });

        if (uploadError) throw uploadError;

        const { data: signedData, error: signedError } = await supabase.storage
          .from('report-evidence')
          .createSignedUrl(filePath, 60 * 60 * 24 * 7);

        if (signedError) throw signedError;
        evidenceUrl = signedData.signedUrl;
      }

      const { error: insertError } = await supabase
        .from('reports')
        .insert({
          ticket_number: makeTicket(),
          user_id: session.user.id,
          category: formData.category,
          report_url: formData.report_url || null,
          phone_number: formData.phone_number || null,
          chronology: formData.chronology,
          evidence_url: evidenceUrl,
          status: 'menunggu'
        });

      if (insertError) throw insertError;

      setNotice('Laporan berhasil dikirim.');
      setPage('my-reports');
      await loadReports();
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setBusy(false);
    }
  }

  async function updateReportStatus(reportId, status) {
    const { error: updateError } = await supabase
      .from('reports')
      .update({ status })
      .eq('id', reportId);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setNotice('Status laporan berhasil diperbarui.');
    await loadReports();
  }

  if (!supabaseConfigured) {
    return (
      <main className="app-error-screen">
        <ShieldCheck size={42} />
        <h1>BERANTAS JUDOL</h1>
        <Notice type="error">
          Konfigurasi Supabase belum tersedia. Periksa variabel lingkungan
          VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY di Vercel.
        </Notice>
      </main>
    );
  }

  if (loading) {
    return (
      <main className="loading-screen">
        <ShieldCheck size={36} />
        <p>Memuat BERANTAS JUDOL...</p>
      </main>
    );
  }

  if (!session) {
    return (
      <AuthPage
        onLogin={handleAuth}
        busy={busy}
        error={error}
        mode={mode}
        setMode={setMode}
      />
    );
  }

  const navigation = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'education', label: 'Edukasi', icon: BookOpen },
    { id: 'create-report', label: 'Buat Laporan', icon: PlusCircle },
    { id: 'my-reports', label: 'Laporan Saya', icon: FileText },
    { id: 'help', label: 'Cari Bantuan', icon: HeartHandshake }
  ];

  if (isAdmin) {
    navigation.push({
      id: 'admin-reports',
      label: 'Kelola Laporan',
      icon: ShieldCheck
    });
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <ShieldCheck size={30} />
          <div>
            <strong>BERANTAS JUDOL</strong>
            <small>STOP JUDI ONLINE</small>
          </div>
        </div>

        <nav className="sidebar-nav">
          {navigation.map(item => {
            const Icon = item.icon;

            return (
              <button
                type="button"
                key={item.id}
                className={page === item.id ? 'active' : ''}
                onClick={() => {
                  setPage(item.id);
                  setError('');
                  setNotice('');
                }}
              >
                <Icon size={19} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-user">
            <div className="user-avatar">
              {(session.user.email || 'U').charAt(0).toUpperCase()}
            </div>
            <div>
              <strong>{profile?.email || session.user.email}</strong>
              <small>{isAdmin ? 'Administrator' : 'Anggota'}</small>
            </div>
          </div>

          <button type="button" className="logout-button" onClick={handleLogout}>
            <LogOut size={18} /> Keluar
          </button>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div>
            <strong>BERANTAS JUDOL</strong>
            <span>Platform pelaporan dan edukasi judi online</span>
          </div>
          <span className="topbar-role">{isAdmin ? 'ADMIN' : 'ANGGOTA'}</span>
        </header>

        <div className="main-content">
          {error && (
            <Notice type="error">
              {error}
            </Notice>
          )}

          {notice && (
            <Notice type="success">
              {notice}
            </Notice>
          )}

          {page === 'dashboard' && (
            <div className="page-content">
              <PageTitle
                title="Dashboard"
                description="Selamat datang di platform BERANTAS JUDOL."
              />

              <div className="dashboard-welcome">
                <div>
                  <h2>STOP JUDI ONLINE, SELAMATKAN MASA DEPAN!</h2>
                  <p>
                    Bersama kita cegah penyebaran judi online melalui
                    pelaporan, edukasi, dan dukungan pemulihan.
                  </p>
                  <button
                    className="primary-button"
                    onClick={() => setPage('create-report')}
                  >
                    <PlusCircle size={17} /> Buat laporan
                  </button>
                </div>
                <ShieldCheck size={76} />
              </div>

              <div className="dashboard-stats">
                <div className="stat-card">
                  <FileText size={25} />
                  <span>Total laporan</span>
                  <strong>{reports.length}</strong>
                </div>
                <div className="stat-card">
                  <Clock3 size={25} />
                  <span>Menunggu</span>
                  <strong>{reports.filter(r => r.status === 'menunggu').length}</strong>
                </div>
                <div className="stat-card">
                  <RefreshCw size={25} />
                  <span>Diproses</span>
                  <strong>{reports.filter(r => r.status === 'diproses').length}</strong>
                </div>
                <div className="stat-card">
                  <CheckCircle2 size={25} />
                  <span>Selesai</span>
                  <strong>{reports.filter(r => r.status === 'selesai').length}</strong>
                </div>
              </div>

              <div className="dashboard-shortcuts">
                <button onClick={() => setPage('education')}>
                  <BookOpen size={21} />
                  <span><strong>Pelajari bahayanya</strong><small>Buka materi edukasi</small></span>
                </button>
                <button onClick={() => setPage('help')}>
                  <HeartHandshake size={21} />
                  <span><strong>Cari bantuan</strong><small>Temukan layanan dan chatbot AI</small></span>
                </button>
                <button onClick={() => setPage('my-reports')}>
                  <FileText size={21} />
                  <span><strong>Pantau laporan</strong><small>Lihat status laporan kamu</small></span>
                </button>
              </div>
            </div>
          )}

          {page === 'education' && <EducationPage />}

          {page === 'create-report' && (
            <ReportForm onSubmit={submitReport} busy={busy} />
          )}

          {page === 'my-reports' && (
            <ReportsPage
              reports={reports.filter(r => r.user_id === session.user.id)}
              isAdmin={false}
              onSelect={setSelected}
            />
          )}

          {page === 'admin-reports' && isAdmin && (
            <ReportsPage
              reports={reports}
              isAdmin
              onUpdate={updateReportStatus}
              onSelect={setSelected}
            />
          )}

          {page === 'help' && <HelpPage />}
        </div>

        <footer className="app-footer">
          BERANTAS JUDOL — STOP JUDI ONLINE, SELAMATKAN MASA DEPAN!
        </footer>
      </main>

      <ReportDetail report={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

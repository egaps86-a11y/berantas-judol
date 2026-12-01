import React, { useEffect, useState } from 'react';
import { supabase, supabaseConfigured } from './supabase';
import {
  ShieldCheck, MessageCircle, Send, Mic, Volume2, Bot, X,
  FileText, Search, Upload, LockKeyhole, LogOut, RefreshCw,
  Eye, CheckCircle2, Clock3, XCircle, MapPin, Navigation,
  AlertCircle, ArrowUpRight
} from 'lucide-react';

const CATEGORIES = [
  'Situs judi online',
  'Akun media sosial',
  'Iklan atau konten',
  'Nomor telepon / WhatsApp',
  'Lainnya'
];

const STATUS = {
  menunggu: { label: 'Menunggu', Icon: Clock3 },
  diproses: { label: 'Diproses', Icon: RefreshCw },
  selesai: { label: 'Selesai', Icon: CheckCircle2 },
  ditolak: { label: 'Ditolak', Icon: XCircle }
};

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_TYPES = [
  'image/jpeg', 'image/png', 'image/webp', 'application/pdf'
];

function Notice({ children, type = 'info' }) {
  return <div className={`notice ${type}`}>
    <AlertCircle size={17} /> <span>{children}</span>
  </div>;
}

function StatusBadge({ status }) {
  const item = STATUS[status] || STATUS.menunggu;
  const Icon = item.Icon;
  return <span className={`status ${status}`}>
    <Icon size={13} /> {item.label}
  </span>;
}

export default function App() {
  const [page, setPage] = useState('home');
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [adminMode, setAdminMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [reports, setReports] = useState([]);
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!supabaseConfigured) return;

    let active = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      if (data.session) await verifyAdmin(data.session);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        if (!active) return;
        if (!nextSession) {
          setSession(null);
          setProfile(null);
          setReports([]);
          setAdminMode(false);
          setPage('home');
        } else {
          setTimeout(() => verifyAdmin(nextSession), 0);
        }
      }
    );

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function verifyAdmin(currentSession) {
    setLoading(true);
    setError('');

    const { data, error: profileError } = await supabase
      .from('profiles')
      .select('id,email,role')
      .eq('id', currentSession.user.id)
      .maybeSingle();

    if (profileError || !data || data.role !== 'admin') {
      await supabase.auth.signOut();
      setSession(null);
      setProfile(null);
      setAdminMode(false);
      setError('Akses ditolak. Halaman ini hanya untuk admin.');
      setLoading(false);
      return;
    }

    setSession(currentSession);
    setProfile(data);
    setAdminMode(true);
    setPage('admin');
    setLoading(false);
    await loadReports();
  }

  async function adminLogin(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');

    const fd = new FormData(event.currentTarget);
    const email = String(fd.get('email') || '').trim();
    const password = String(fd.get('password') || '');

    const { data, error: loginError } =
      await supabase.auth.signInWithPassword({ email, password });

    if (loginError) {
      setError('Login gagal. Periksa email dan kata sandi admin.');
      setBusy(false);
      return;
    }

    await verifyAdmin(data.session);
    setBusy(false);
  }

  async function adminLogout() {
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setReports([]);
    setAdminMode(false);
    setPage('home');
  }

  async function loadReports() {
    if (!supabaseConfigured) return;
    setBusy(true);

    const { data, error: loadError } = await supabase
      .from('reports')
      .select('*')
      .order('created_at', { ascending: false });

    if (loadError) {
      setError(`Gagal memuat laporan: ${loadError.message}`);
    } else {
      setReports(data || []);
      setError('');
    }

    setBusy(false);
  }

  async function submitPublicReport(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');

    const form = event.currentTarget;
    const fd = new FormData(form);
    let evidencePath = null;

    try {
      const file = fd.get('evidence');

      if (file && file.size > 0) {
        if (!ALLOWED_TYPES.includes(file.type)) {
          throw new Error('Format bukti harus JPG, PNG, WEBP, atau PDF.');
        }
        if (file.size > MAX_FILE_SIZE) {
          throw new Error('Ukuran bukti maksimal 10 MB.');
        }

        const extension = file.name.split('.').pop().toLowerCase();
        evidencePath = `public-inbox/${crypto.randomUUID()}.${extension}`;

        const { error: uploadError } = await supabase.storage
          .from('report-evidence')
          .upload(evidencePath, file, {
            upsert: false,
            contentType: file.type
          });

        if (uploadError) {
          throw new Error(`Bukti gagal diunggah: ${uploadError.message}`);
        }
      }

      const { data, error: rpcError } = await supabase.rpc(
        'submit_public_report',
        {
          p_category: fd.get('category'),
          p_report_url: String(fd.get('report_url') || '').trim(),
          p_phone_number: String(fd.get('phone_number') || '').trim(),
          p_reporter_phone: String(fd.get('reporter_phone') || '').trim(),
          p_chronology: String(fd.get('chronology') || '').trim(),
          p_evidence_path: evidencePath
        }
      );

      if (rpcError) throw rpcError;

      const result = data?.[0];
      if (!result?.ticket_number) {
        throw new Error('Nomor tiket tidak berhasil dibuat. Silakan coba lagi.');
      }

      form.reset();
      setMessage(
        `Laporan berhasil dikirim. Simpan nomor tiket Anda: ${result.ticket_number}`
      );
      setPage('status');
    } catch (err) {
      if (evidencePath) {
        await supabase.storage
          .from('report-evidence')
          .remove([evidencePath]);
      }
      setError(err.message || 'Laporan gagal dikirim.');
    } finally {
      setBusy(false);
    }
  }

  async function checkStatus(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');

    const fd = new FormData(event.currentTarget);

    const { data, error: rpcError } = await supabase.rpc(
      'check_public_report',
      {
        p_ticket_number: String(fd.get('ticket_number') || '').trim(),
        p_reporter_phone: String(fd.get('reporter_phone') || '').trim()
      }
    );

    if (rpcError) {
      setError('Pengecekan status gagal. Silakan coba kembali.');
      setSelected(null);
    } else if (!data?.length) {
      setError('Data tidak ditemukan. Periksa nomor tiket dan nomor HP pelapor.');
      setSelected(null);
    } else {
      setSelected(data[0]);
    }

    setBusy(false);
  }

  async function updateStatus(report, status) {
    setBusy(true);
    setError('');

    const reason = status === 'ditolak'
      ? window.prompt('Masukkan alasan penolakan laporan:')
      : null;

    if (status === 'ditolak' && !reason?.trim()) {
      setBusy(false);
      return;
    }

    const { error: updateError } = await supabase
      .from('reports')
      .update({
        status,
        rejection_reason: status === 'ditolak' ? reason.trim() : null
      })
      .eq('id', report.id);

    if (updateError) {
      setError(`Status gagal diperbarui: ${updateError.message}`);
    } else {
      setMessage(`Status tiket ${report.ticket_number} berhasil diperbarui.`);
      setSelected(null);
      await loadReports();
    }

    setBusy(false);
  }

  async function openEvidence(path) {
    const { data, error: evidenceError } = await supabase.storage
      .from('report-evidence')
      .createSignedUrl(path, 300);

    if (evidenceError) {
      setError('Bukti tidak dapat dibuka.');
      return;
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  }

  if (!supabaseConfigured) {
    return <main className="center-screen">
      <section className="setup-card">
        <ShieldCheck size={38} />
        <h1>Konfigurasi Supabase belum tersedia</h1>
        <p>Tambahkan VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY di Environment Variables Vercel.</p>
      </section>
    </main>;
  }

  if (loading) {
    return <main className="center-screen">
      <div className="spinner" />
      <p>Memuat BERANTAS JUDOL...</p>
    </main>;
  }

  if (adminMode && profile) {
    const filteredReports = reports.filter(r =>
      [r.ticket_number, r.category, r.report_url, r.status, r.chronology]
        .filter(Boolean).join(' ').toLowerCase()
        .includes(search.toLowerCase())
    );

    return <div className="admin-layout">
      <header className="admin-topbar">
        <div className="brand">
          <ShieldCheck size={28} />
          <strong>BERANTAS JUDOL <small>ADMIN</small></strong>
        </div>
        <div className="admin-account">
          <span>{profile.email}</span>
          <button className="btn secondary" onClick={adminLogout}>
            <LogOut size={16} /> Keluar
          </button>
        </div>
      </header>

      <main className="admin-main">
        <div className="admin-heading">
          <div>
            <span className="eyebrow">PANEL PENGELOLA</span>
            <h1>Data Laporan</h1>
            <p className="muted">Kelola laporan yang dikirim masyarakat.</p>
          </div>
          <button className="btn secondary" onClick={loadReports} disabled={busy}>
            <RefreshCw size={16} /> Muat ulang
          </button>
        </div>

        {error && <Notice type="error">{error}</Notice>}
        {message && <Notice type="success">{message}</Notice>}

        <section className="stats-grid">
          <Stat title="Total Laporan" value={reports.length} />
          <Stat title="Menunggu" value={reports.filter(r => r.status === 'menunggu').length} />
          <Stat title="Diproses" value={reports.filter(r => r.status === 'diproses').length} />
          <Stat title="Selesai" value={reports.filter(r => r.status === 'selesai').length} />
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2>Semua Laporan</h2>
            <div className="searchbox">
              <Search size={16} />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Cari nomor tiket atau kategori"
              />
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Nomor Tiket</th><th>Tanggal</th><th>Kategori</th>
                  <th>Nomor HP Pelapor</th><th>Status</th><th>Detail</th>
                </tr>
              </thead>
              <tbody>
                {filteredReports.map(r => <tr key={r.id}>
                  <td className="ticket">{r.ticket_number}</td>
                  <td>{new Date(r.created_at).toLocaleDateString('id-ID')}</td>
                  <td>{r.category}</td>
                  <td>{r.reporter_phone || '-'}</td>
                  <td><StatusBadge status={r.status} /></td>
                  <td><button className="text-btn" onClick={() => setSelected(r)}>
                    <Eye size={15} /> Buka
                  </button></td>
                </tr>)}
                {!filteredReports.length && <tr>
                  <td colSpan="6" className="empty">Belum ada laporan.</td>
                </tr>}
              </tbody>
            </table>
          </div>
        </section>

        {selected && <AdminReportDetail
          report={selected}
          onClose={() => setSelected(null)}
          onStatus={updateStatus}
          onEvidence={openEvidence}
          busy={busy}
        />}
      </main>
    </div>;
  }

  return <div className="public-site">
    <header className="public-header">
      <a className="public-brand" href="#" onClick={e => {e.preventDefault(); setPage('home');}}>
        <span className="brand-mark"><ShieldCheck size={24} /></span>
        <span><b>BERANTAS</b><strong>JUDOL</strong></span>
      </a>
      <nav className="public-nav">
        <button className={page === 'home' ? 'active' : ''} onClick={() => setPage('home')}>Beranda</button>
        <button className={page === 'report' ? 'active' : ''} onClick={() => setPage('report')}>Buat Laporan</button>
        <button className={page === 'status' ? 'active' : ''} onClick={() => setPage('status')}>Cek Status</button>
        <button className={page === 'help' ? 'active' : ''} onClick={() => setPage('help')}>Cari Bantuan</button>
      </nav>
      <button className="btn admin-login-link" onClick={() => {setPage('admin-login'); setError('');}}>
        <LockKeyhole size={15} /> Login Admin
      </button>
    </header>

    <main className="public-main">
      {error && <Notice type="error">{error}</Notice>}
      {message && <Notice type="success">{message}</Notice>}

      {page === 'home' && <>
        <section className="public-hero">
          <span className="eyebrow">BERSAMA LAWAN JUDI ONLINE</span>
          <h1>STOP JUDI ONLINE,<br /><em>SELAMATKAN MASA DEPAN!</em></h1>
          <p>Ruang edukasi, konsultasi awal, dan pelaporan aktivitas judi online. Gunakan layanan tanpa harus membuat akun.</p>
          <div className="hero-actions">
            <button className="btn primary" onClick={() => setPage('report')}><FileText size={17}/> Buat Laporan</button>
            <button className="btn secondary" onClick={() => setPage('status')}><Search size={17}/> Cek Status Laporan</button>
          </div>
        </section>
        <section className="public-chat-section">
          <div>
            <span className="eyebrow">ASISTEN DIGITAL</span>
            <h2>Konsultasi dengan Chatbot AI</h2>
            <p className="muted">Tanyakan informasi tentang bahaya judi online, tanda kecanduan, cara menghindari, dan langkah pemulihan.</p>
          </div>
          <ChatWidget standalone />
        </section>
        <section className="public-feature-grid">
          <Feature title="Buat Laporan" text="Kirim informasi dan bukti aktivitas judi online tanpa login." onClick={() => setPage('report')} />
          <Feature title="Cek Status" text="Pantau perkembangan laporan menggunakan nomor tiket dan nomor HP pelapor." onClick={() => setPage('status')} />
          <Feature title="Cari Bantuan" text="Temukan layanan pendampingan kesehatan mental di sekitar Anda." onClick={() => setPage('help')} />
        </section>
      </>}

      {page === 'report' && <section className="public-form panel">
        <span className="eyebrow">FORMULIR PELAPORAN</span>
        <h1>Buat Laporan</h1>
        <p className="muted">Isi informasi berikut. Anda tidak perlu membuat akun.</p>
        <form onSubmit={submitPublicReport}>
          <div className="form-grid">
            <label>Kategori laporan
              <select name="category" required defaultValue="">
                <option value="" disabled>Pilih kategori</option>
                {CATEGORIES.map(c => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label>Tautan situs atau akun terkait
              <input name="report_url" placeholder="https:// atau nama akun" />
            </label>
            <label>Nomor telepon yang dilaporkan (jika ada)
              <input name="phone_number" type="tel" placeholder="Nomor terkait aktivitas" />
            </label>
            <label>Nomor HP Anda sebagai pelapor
              <input name="reporter_phone" type="tel" required minLength="8" maxLength="25" placeholder="Digunakan untuk mengecek status" />
            </label>
            <label className="wide">Kronologi laporan
              <textarea name="chronology" required minLength="20" maxLength="10000" rows="6" placeholder="Jelaskan kejadian, waktu, dan informasi pendukung..." />
            </label>
            <label className="wide">Bukti pendukung (opsional)
              <input name="evidence" type="file" accept=".jpg,.jpeg,.png,.webp,.pdf" />
              <small className="muted">JPG, PNG, WEBP, PDF. Maksimal 10 MB.</small>
            </label>
          </div>
          <div className="form-actions">
            <button className="btn primary" disabled={busy}>{busy ? 'Mengirim...' : 'Kirim Laporan'}</button>
            <button type="button" className="btn secondary" onClick={() => setPage('home')}>Kembali</button>
          </div>
        </form>
      </section>}

      {page === 'status' && <section className="public-form panel">
        <span className="eyebrow">PEMANTAUAN LAPORAN</span>
        <h1>Cek Status Laporan</h1>
        <p className="muted">Masukkan nomor tiket dan nomor HP yang digunakan saat mengirim laporan.</p>
        <form onSubmit={checkStatus}>
          <label>Nomor tiket
            <input name="ticket_number" required placeholder="Contoh: BJ-2026-XXXXXXXX" />
          </label>
          <label>Nomor HP pelapor
            <input name="reporter_phone" type="tel" required placeholder="Nomor HP saat membuat laporan" />
          </label>
          <button className="btn primary" disabled={busy}>{busy ? 'Memeriksa...' : 'Periksa Status'}</button>
        </form>
        {selected && <div className="status-result">
          <h3>Informasi Laporan</h3>
          <p><span>Nomor tiket</span><b>{selected.ticket_number}</b></p>
          <p><span>Kategori</span><b>{selected.category}</b></p>
          <p><span>Tanggal laporan</span><b>{new Date(selected.created_at).toLocaleString('id-ID')}</b></p>
          <p><span>Status</span><StatusBadge status={selected.status} /></p>
          {selected.rejection_reason && <p><span>Alasan penolakan</span><b>{selected.rejection_reason}</b></p>}
        </div>}
      </section>}

      {page === 'admin-login' && <section className="admin-login-card panel">
        <span className="eyebrow">AREA TERBATAS</span>
        <LockKeyhole size={34} />
        <h1>Login Admin</h1>
        <p className="muted">Halaman ini hanya untuk pengelola BERANTAS JUDOL.</p>
        <form onSubmit={adminLogin}>
          <label>Email admin<input type="email" name="email" autoComplete="username" required /></label>
          <label>Kata sandi<input type="password" name="password" autoComplete="current-password" required /></label>
          <button className="btn primary" disabled={busy}>{busy ? 'Memeriksa...' : 'Masuk sebagai Admin'} <ArrowUpRight size={16}/></button>
          <button type="button" className="btn secondary" onClick={() => {setPage('home');setError('');}}>Kembali ke Beranda</button>
        </form>
      </section>}

      {page === 'help' && <HelpPage onBack={() => setPage('home')} />}
    </main>

    <footer className="public-footer">
      <b>BERANTAS JUDOL</b>
      <span>Platform independen untuk edukasi dan pelaporan.</span>
    </footer>
  </div>;
}

function Stat({ title, value }) {
  return <div className="stat-card"><span>{title}</span><strong>{value}</strong></div>;
}

function Feature({ title, text, onClick }) {
  return <button className="feature-card" onClick={onClick}>
    <ShieldCheck size={23}/><h3>{title}</h3><p>{text}</p><span>Selengkapnya →</span>
  </button>;
}

function AdminReportDetail({ report, onClose, onStatus, onEvidence, busy }) {
  return <div className="modal-backdrop">
    <section className="detail-modal">
      <div className="modal-head">
        <div><span className="eyebrow">DETAIL LAPORAN</span><h2>{report.ticket_number}</h2></div>
        <button className="btn secondary" onClick={onClose}><X size={17}/></button>
      </div>
      <div className="detail-grid">
        <p><span>Kategori</span><b>{report.category}</b></p>
        <p><span>Status</span><StatusBadge status={report.status}/></p>
        <p><span>Nomor HP pelapor</span><b>{report.reporter_phone || '-'}</b></p>
        <p><span>Nomor terkait</span><b>{report.phone_number || '-'}</b></p>
        <p><span>Tanggal</span><b>{new Date(report.created_at).toLocaleString('id-ID')}</b></p>
        <p className="wide"><span>Tautan terkait</span><b>{report.report_url || '-'}</b></p>
        <p className="wide"><span>Kronologi</span><b>{report.chronology}</b></p>
        {report.rejection_reason && <p className="wide"><span>Alasan penolakan</span><b>{report.rejection_reason}</b></p>}
      </div>
      {report.evidence_url && <button className="btn secondary" onClick={() => onEvidence(report.evidence_url)}><Eye size={16}/> Lihat bukti</button>}
      <div className="admin-status-actions">
        <h3>Ubah status</h3>
        {Object.keys(STATUS).map(status => <button
          key={status}
          className={`btn ${report.status === status ? 'primary' : 'secondary'}`}
          disabled={busy || report.status === status}
          onClick={() => onStatus(report, status)}
        >{STATUS[status].label}</button>)}
      </div>
    </section>
  </div>;
}

function ChatWidget({ standalone = false }) {
  const [open, setOpen] = useState(standalone);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState([{
    role: 'assistant',
    content: 'Halo! Saya asisten BERANTAS JUDOL. Silakan tanyakan tentang bahaya judi online, tanda kecanduan, cara menghindari, atau langkah pemulihan.'
  }]);
  const [voiceError, setVoiceError] = useState('');

  async function sendMessage(event) {
    event.preventDefault();
    const question = input.trim();
    if (!question || sending) return;

    setMessages(prev => [...prev, { role: 'user', content: question }]);
    setInput('');
    setSending(true);
    setVoiceError('');

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: question })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Chatbot tidak dapat dihubungi.');

      const answer = data.reply || data.response || data.answer || data.text ||
        data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('\n');

      if (!answer) throw new Error('Jawaban chatbot kosong.');
      setMessages(prev => [...prev, { role: 'assistant', content: answer }]);
    } catch (err) {
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: `Maaf, terjadi kendala: ${err.message}`
      }]);
    } finally {
      setSending(false);
    }
  }

  function voiceInput() {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      setVoiceError('Browser belum mendukung input suara. Gunakan Chrome atau Edge.');
      return;
    }
    const recognition = new Recognition();
    recognition.lang = 'id-ID';
    recognition.onresult = e => setInput(v => `${v} ${e.results[0][0].transcript}`.trim());
    recognition.onerror = () => setVoiceError('Mikrofon tidak dapat digunakan.');
    recognition.start();
  }

  function speak(text) {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'id-ID';
    utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
  }

  return <div className={`bj-chat-root ${standalone ? 'bj-chat-standalone' : ''}`}>
    {open && <section className="bj-chat-panel">
      <header className="bj-chat-head">
        <div className="bj-chat-avatar"><Bot size={20}/></div>
        <div className="bj-chat-title"><strong>Asisten BERANTAS JUDOL</strong><span>Siap membantu</span></div>
        {!standalone && <button className="bj-chat-close" onClick={() => setOpen(false)}><X size={18}/></button>}
      </header>
      <div className="bj-chat-messages">
        {messages.map((m, i) => <div key={i} className={`bj-chat-row ${m.role}`}>
          <div className="bj-chat-bubble">{m.content}
            {m.role === 'assistant' && <button className="bj-chat-read" onClick={() => speak(m.content)}><Volume2 size={13}/> Bacakan</button>}
          </div>
        </div>)}
        {sending && <div className="bj-chat-bubble bj-chat-typing">Sedang menyiapkan jawaban...</div>}
      </div>
      {voiceError && <div className="bj-chat-error">{voiceError}</div>}
      <form className="bj-chat-compose" onSubmit={sendMessage}>
        <button type="button" className="bj-chat-tool" onClick={voiceInput} title="Input suara"><Mic size={17}/></button>
        <input value={input} onChange={e => setInput(e.target.value)} placeholder="Tulis pertanyaan..." />
        <button className="bj-chat-send" disabled={sending || !input.trim()}><Send size={17}/></button>
      </form>
      <div className="bj-chat-foot">Informasi edukasi, bukan pengganti bantuan profesional.</div>
    </section>}
    {!standalone && <button className="bj-chat-launch" onClick={() => setOpen(v => !v)}>
      <MessageCircle size={20}/> <span>{open ? 'Tutup' : 'Tanya AI'}</span>
    </button>}
  </div>;
}

function HelpPage({ onBack }) {
  const [location, setLocation] = useState('');
  const services = [
    ['Rumah Sakit Jiwa', 'Rumah Sakit Jiwa'],
    ['Psikolog', 'Psikolog'],
    ['Psikiater', 'Dokter Psikiater'],
    ['Klinik Kesehatan Jiwa', 'Klinik Kesehatan Jiwa'],
    ['Puskesmas', 'Puskesmas layanan kesehatan jiwa'],
    ['Pusat Rehabilitasi', 'Pusat rehabilitasi kesehatan mental'],
    ['Konseling Kesehatan Mental', 'Konseling kesehatan mental']
  ];

  const maps = query => `https://www.google.com/maps/search/?api=1&query=${
    encodeURIComponent(`${query} ${location}`.trim())
  }`;

  return <section className="help-page">
    <button className="btn secondary" onClick={onBack}>← Kembali</button>
    <span className="eyebrow">RUANG BANTUAN</span>
    <h1>Kamu Tidak Harus Menghadapi Ini Sendirian</h1>
    <p className="muted">Cari layanan pendampingan profesional di wilayah Anda.</p>
    <label>Kota atau daerah
      <input value={location} onChange={e => setLocation(e.target.value)} placeholder="Contoh: Yogyakarta, Sleman, Jakarta"/>
    </label>
    <div className="help-grid">
      {services.map(([name, query]) => <article className="panel help-card" key={name}>
        <MapPin size={22}/><h3>{name}</h3>
        <a className="btn primary" href={maps(query)} target="_blank" rel="noreferrer"><Search size={15}/> Cari di Google Maps</a>
        <a className="btn secondary" href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${query} ${location}`.trim())}`} target="_blank" rel="noreferrer"><Navigation size={15}/> Petunjuk arah</a>
      </article>)}
    </div>
    <Notice>Periksa kembali alamat, kontak, dan jenis layanan sebelum berkunjung. Tidak semua fasilitas menangani kecanduan judi online secara khusus.</Notice>
  </section>;
}

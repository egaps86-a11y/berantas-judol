
import React, { useEffect, useMemo, useState } from 'react';
import { supabase, supabaseConfigured } from './supabase';
import {
  ShieldCheck, LogOut, LayoutDashboard, FileText, PlusCircle, RefreshCw,
  Search, Upload, AlertCircle, CheckCircle2, Clock3, XCircle, Eye,
  ArrowUpRight, LockKeyhole, Mail, ChevronRight, MessageCircle, Send,
  Mic, Volume2, X, Bot, Square
} from 'lucide-react';

const STATUS = {
  menunggu: { label: 'Menunggu', icon: Clock3 },
  diproses: { label: 'Diproses', icon: RefreshCw },
  selesai: { label: 'Selesai', icon: CheckCircle2 },
  ditolak: { label: 'Ditolak', icon: XCircle }
};

const categories = [
  'Situs judi online',
  'Akun media sosial',
  'Iklan atau konten',
  'Nomor telepon / WhatsApp',
  'Lainnya'
];

const ticket = () =>
  `BJ-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

function Notice({ type = 'info', children }) {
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
      <Icon size={13} />
      {item.label}
    </span>
  );
}

export default function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [mode, setMode] = useState('login');
  const [page, setPage] = useState('dashboard');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [reports, setReports] = useState([]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    if (!supabaseConfigured) {
      setLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);

      if (data.session) {
        loadProfile(data.session.user.id);
      } else {
        setLoading(false);
      }
    });

    const { data: { subscription } } =
      supabase.auth.onAuthStateChange((_event, next) => {
        setSession(next);

        if (next) {
          loadProfile(next.user.id);
        } else {
          setProfile(null);
          setReports([]);
          setLoading(false);
        }
      });

    return () => subscription.unsubscribe();
  }, []);

  async function loadProfile(userId) {
    setLoading(true);
    setError('');

    const { data, error: e } = await supabase
      .from('profiles')
      .select('id,email,role')
      .eq('id', userId)
      .single();

    if (e) {
      setError(`Profil tidak dapat dibaca: ${e.message}`);
    } else {
      setProfile(data);
    }

    setLoading(false);
  }

  useEffect(() => {
    if (session && profile) loadReports();
  }, [session, profile]);

  async function loadReports() {
    if (!session || !profile) return;

    setBusy(true);

    let query = supabase
      .from('reports')
      .select('*')
      .order('created_at', { ascending: false });

    if (profile.role !== 'admin') {
      query = query.eq('user_id', session.user.id);
    }

    const { data, error: e } = await query;

    if (e) {
      setError(`Laporan gagal dimuat: ${e.message}`);
    } else {
      setReports(data || []);
    }

    setBusy(false);
  }

  async function handleAuth(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');

    const fd = new FormData(e.currentTarget);
    const email = String(fd.get('email') || '').trim();
    const password = String(fd.get('password') || '');

    if (mode === 'register') {
      const { data, error: e1 } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: window.location.origin
        }
      });

      if (e1) {
        setError(e1.message);
      } else if (data.session) {
        setMessage('Akun berhasil dibuat. Kamu sudah masuk.');
      } else {
        setMessage('Registrasi berhasil. Periksa email untuk konfirmasi sebelum login.');
      }
    } else {
      const { error: e1 } = await supabase.auth.signInWithPassword({
        email,
        password
      });

      if (e1) {
        setError(e1.message);
      } else {
        setMessage('Login berhasil.');
      }
    }

    setBusy(false);
  }

  async function logout() {
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setReports([]);
    setPage('dashboard');
  }

  async function submitReport(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');

    const fd = new FormData(e.currentTarget);
    let evidencePath = null;
    const file = fd.get('evidence');

    if (file && file.size > 0) {
      if (file.size > 10 * 1024 * 1024) {
        setError('Ukuran bukti maksimal 10 MB.');
        setBusy(false);
        return;
      }

      const allowed = [
        'image/jpeg',
        'image/png',
        'image/webp',
        'application/pdf'
      ];

      if (!allowed.includes(file.type)) {
        setError('Format bukti harus JPG, PNG, WEBP, atau PDF.');
        setBusy(false);
        return;
      }

      evidencePath =
        `${session.user.id}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;

      const { error: upErr } = await supabase.storage
        .from('report-evidence')
        .upload(evidencePath, file, { upsert: false });

      if (upErr) {
        setError(`Bukti gagal diunggah: ${upErr.message}`);
        setBusy(false);
        return;
      }
    }

    const payload = {
      ticket_number: ticket(),
      user_id: session.user.id,
      category: fd.get('category'),
      report_url: String(fd.get('report_url') || '').trim() || null,
      phone_number: String(fd.get('phone_number') || '').trim() || null,
      chronology: String(fd.get('chronology') || '').trim(),
      evidence_url: evidencePath,
      status: 'menunggu'
    };

    const { error: e1 } = await supabase
      .from('reports')
      .insert(payload);

    if (e1) {
      if (evidencePath) {
        await supabase.storage
          .from('report-evidence')
          .remove([evidencePath]);
      }

      setError(`Laporan gagal disimpan: ${e1.message}`);
    } else {
      setMessage(
        `Laporan berhasil dikirim. Nomor tiket: ${payload.ticket_number}`
      );

      e.currentTarget.reset();
      setPage('dashboard');
      await loadReports();
    }

    setBusy(false);
  }

  async function updateStatus(report, status, reason = '') {
    setBusy(true);
    setError('');
    setMessage('');

    const { error: e1 } = await supabase
      .from('reports')
      .update({
        status,
        rejection_reason: status === 'ditolak' ? reason : null
      })
      .eq('id', report.id);

    if (e1) {
      setError(`Status gagal diperbarui: ${e1.message}`);
    } else {
      setMessage(`Status tiket ${report.ticket_number} diperbarui.`);
      setSelected(null);
      await loadReports();
    }

    setBusy(false);
  }

  async function viewEvidence(path) {
    if (!path) return;

    const { data, error: e } = await supabase.storage
      .from('report-evidence')
      .createSignedUrl(path, 300);

    if (e) {
      setError(`Bukti tidak dapat dibuka: ${e.message}`);
    } else {
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    }
  }

  const filtered = useMemo(
    () =>
      reports.filter(r =>
        [
          r.ticket_number,
          r.category,
          r.report_url,
          r.status,
          r.chronology
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(search.toLowerCase())
      ),
    [reports, search]
  );

  if (!supabaseConfigured) {
    return (
      <>
        <SetupScreen />
        <ChatWidget />
      </>
    );
  }

  if (loading) {
    return (
      <div className="center-screen">
        <div className="spinner" />
        <p>Memuat BERANTAS JUDOL...</p>
      </div>
    );
  }

  if (!session) {
    return (
      <>
        <AuthScreen
          mode={mode}
          setMode={setMode}
          onSubmit={handleAuth}
          busy={busy}
          error={error}
          message={message}
        />
        <ChatWidget />
      </>
    );
  }

  if (!profile) {
    return (
      <>
        <div className="center-screen">
          <Notice type="error">
            {error || 'Profil pengguna belum ditemukan.'}
          </Notice>
          <button className="btn secondary" onClick={logout}>
            Keluar
          </button>
        </div>
        <ChatWidget />
      </>
    );
  }

  const isAdmin = profile.role === 'admin';

  return (
    <>
      <div className="app-shell">
        <aside className="sidebar">
          <div className="brand">
            <div className="brand-mark">
              <ShieldCheck size={24} />
            </div>
            <div>
              <b>BERANTAS</b>
              <span>JUDOL</span>
            </div>
          </div>

          <div className="side-label">MENU UTAMA</div>

          <button
            className={`nav-item ${page === 'dashboard' ? 'active' : ''}`}
            onClick={() => setPage('dashboard')}
          >
            <LayoutDashboard size={18} />
            Dashboard
          </button>

          {!isAdmin && (
            <button
              className={`nav-item ${page === 'new' ? 'active' : ''}`}
              onClick={() => setPage('new')}
            >
              <PlusCircle size={18} />
              Buat Laporan
            </button>
          )}

          <button
            className={`nav-item ${page === 'reports' ? 'active' : ''}`}
            onClick={() => setPage('reports')}
          >
            <FileText size={18} />
            {isAdmin ? 'Data Laporan' : 'Laporan Saya'}
          </button>

          <div className="sidebar-bottom">
            <div className="user-mini">
              <div className="avatar">
                {(profile.email || 'U')[0].toUpperCase()}
              </div>
              <div className="user-copy">
                <b>{isAdmin ? 'Administrator' : 'Member'}</b>
                <span>{profile.email}</span>
              </div>
            </div>

            <button className="nav-item logout" onClick={logout}>
              <LogOut size={18} />
              Keluar
            </button>
          </div>
        </aside>

        <main className="main-content">
          <header className="topbar">
            <div>
              <span className="eyebrow">PORTAL PELAPORAN</span>
              <h1>
                {page === 'new'
                  ? 'Buat Laporan'
                  : page === 'reports'
                    ? isAdmin
                      ? 'Data Laporan'
                      : 'Laporan Saya'
                    : 'Dashboard'}
              </h1>
            </div>

            <div className="top-user">
              <span className="role-tag">
                {isAdmin ? 'ADMIN' : 'MEMBER'}
              </span>
              <span>{profile.email}</span>
            </div>
          </header>

          <div className="content">
            {error && <Notice type="error">{error}</Notice>}

            {message && (
              <div className="notice success">
                <CheckCircle2 size={17} />
                <span>{message}</span>
              </div>
            )}

            {page === 'new' && !isAdmin && (
              <NewReport onSubmit={submitReport} busy={busy} />
            )}

            {(page === 'dashboard' || page === 'reports') && (
              <>
                <section className="stats-grid">
                  <Stat
                    title="Total Laporan"
                    value={reports.length}
                    icon={<FileText />}
                  />
                  <Stat
                    title="Menunggu"
                    value={reports.filter(r => r.status === 'menunggu').length}
                    icon={<Clock3 />}
                  />
                  <Stat
                    title="Diproses"
                    value={reports.filter(r => r.status === 'diproses').length}
                    icon={<RefreshCw />}
                  />
                  <Stat
                    title="Selesai"
                    value={reports.filter(r => r.status === 'selesai').length}
                    icon={<CheckCircle2 />}
                  />
                </section>

                <section className="panel">
                  <div className="panel-head">
                    <div>
                      <h2>
                        {page === 'dashboard'
                          ? 'Laporan Terbaru'
                          : 'Semua Laporan'}
                      </h2>
                      <p>
                        {isAdmin
                          ? 'Kelola dan tindak lanjuti laporan pengguna.'
                          : 'Pantau perkembangan laporan yang kamu kirim.'}
                      </p>
                    </div>

                    <div className="panel-actions">
                      <div className="searchbox">
                        <Search size={16} />
                        <input
                          value={search}
                          onChange={e => setSearch(e.target.value)}
                          placeholder="Cari tiket atau kategori..."
                        />
                      </div>

                      <button
                        className="btn icon-btn"
                        onClick={loadReports}
                        title="Muat ulang"
                      >
                        <RefreshCw size={17} />
                      </button>
                    </div>
                  </div>

                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Nomor Tiket</th>
                          <th>Tanggal</th>
                          <th>Kategori</th>
                          {isAdmin && <th>Pelapor</th>}
                          <th>Status</th>
                          <th>Aksi</th>
                        </tr>
                      </thead>

                      <tbody>
                        {filtered
                          .slice(0, page === 'dashboard' ? 6 : undefined)
                          .map(r => (
                            <tr key={r.id}>
                              <td>
                                <b className="ticket">{r.ticket_number}</b>
                              </td>
                              <td>
                                {new Date(r.created_at).toLocaleDateString('id-ID')}
                              </td>
                              <td>{r.category}</td>
                              {isAdmin && (
                                <td>{r.user_id.slice(0, 8)}…</td>
                              )}
                              <td>
                                <StatusPill status={r.status} />
                              </td>
                              <td>
                                <button
                                  className="text-btn"
                                  onClick={() => setSelected(r)}
                                >
                                  <Eye size={15} />
                                  Detail
                                </button>
                              </td>
                            </tr>
                          ))}

                        {!filtered.length && (
                          <tr>
                            <td colSpan={isAdmin ? 6 : 5} className="empty">
                              Belum ada laporan.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>

                {selected && (
                  <ReportDetail
                    report={selected}
                    isAdmin={isAdmin}
                    onClose={() => setSelected(null)}
                    onStatus={updateStatus}
                    onEvidence={viewEvidence}
                    busy={busy}
                  />
                )}
              </>
            )}
          </div>

          <footer>
            BERANTAS JUDOL <span>•</span> Platform independen untuk edukasi
            dan pelaporan.
          </footer>
        </main>
      </div>

      <ChatWidget />
    </>
  );
}

function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content:
        'Halo! Saya asisten BERANTAS JUDOL. Kamu bisa bertanya tentang dampak judi online, cara mencari bantuan, atau informasi pelaporan. Ada yang ingin kamu tanyakan?'
    }
  ]);
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [speaking, setSpeaking] = useState(false);

  async function sendMessage(event) {
    if (event) event.preventDefault();

    const message = input.trim();
    if (!message || sending) return;

    setMessages(prev => [
      ...prev,
      { role: 'user', content: message }
    ]);

    setInput('');
    setSending(true);
    setVoiceError('');

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message })
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.error || data.message || `Permintaan gagal (${response.status}).`
        );
      }

      const answer =
        data.reply ||
        data.response ||
        data.answer ||
        data.text ||
        data.candidates?.[0]?.content?.parts
          ?.map(p => p.text || '')
          .join('\n');

      if (!answer) {
        throw new Error('Jawaban AI kosong. Coba kirim pertanyaan sekali lagi.');
      }

      setMessages(prev => [
        ...prev,
        { role: 'assistant', content: answer }
      ]);
    } catch (err) {
      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: `Maaf, chatbot sedang mengalami kendala: ${err.message}`
        }
      ]);
    } finally {
      setSending(false);
    }
  }

  function startListening() {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setVoiceError(
        'Fitur mikrofon belum didukung browser ini. Coba gunakan Chrome atau Edge.'
      );
      return;
    }

    setVoiceError('');

    const recognition = new SpeechRecognition();
    recognition.lang = 'id-ID';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setListening(true);

    recognition.onresult = event => {
      setInput(prev =>
        `${prev}${prev ? ' ' : ''}${event.results[0][0].transcript}`
      );
    };

    recognition.onerror = event => {
      setVoiceError(
        event.error === 'not-allowed'
          ? 'Izin mikrofon ditolak. Aktifkan izin mikrofon di browser.'
          : 'Suara belum berhasil dikenali. Silakan coba lagi.'
      );
    };

    recognition.onend = () => setListening(false);
    recognition.start();
  }

  function readAloud(text) {
    if (!('speechSynthesis' in window)) {
      setVoiceError('Fitur pembaca suara tidak didukung browser ini.');
      return;
    }

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'id-ID';
    utterance.rate = 0.92;
    utterance.pitch = 0.88;

    const voices = window.speechSynthesis.getVoices();
    const indo = voices.filter(
      v => v.lang && v.lang.toLowerCase().startsWith('id')
    );
    const maleHint = /male|andika|dimas|raka|guy|man/i;

    utterance.voice =
      indo.find(v => maleHint.test(v.name)) || indo[0] || null;

    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);

    window.speechSynthesis.speak(utterance);
  }

  function stopSpeaking() {
    window.speechSynthesis?.cancel();
    setSpeaking(false);
  }

  return (
    <div className="bj-chat-root">
      {open && (
        <section
          className="bj-chat-panel"
          aria-label="Chatbot BERANTAS JUDOL"
        >
          <header className="bj-chat-head">
            <div className="bj-chat-avatar">
              <Bot size={19} />
            </div>

            <div className="bj-chat-title">
              <strong>Asisten BERANTAS JUDOL</strong>
              <span><i /> Siap membantu</span>
            </div>

            <button
              className="bj-chat-close"
              onClick={() => {
                setOpen(false);
                stopSpeaking();
              }}
              aria-label="Tutup chatbot"
            >
              <X size={19} />
            </button>
          </header>

          <div className="bj-chat-messages" aria-live="polite">
            {messages.map((m, i) => (
              <div
                className={`bj-chat-row ${m.role}`}
                key={i}
              >
                <div className="bj-chat-bubble">
                  {m.content}

                  {m.role === 'assistant' && (
                    <button
                      className="bj-chat-read"
                      title="Bacakan jawaban"
                      onClick={() => readAloud(m.content)}
                    >
                      <Volume2 size={14} />
                      <span>Bacakan</span>
                    </button>
                  )}
                </div>
              </div>
            ))}

            {sending && (
              <div className="bj-chat-row assistant">
                <div className="bj-chat-bubble bj-chat-typing">
                  Sedang menyiapkan jawaban...
                </div>
              </div>
            )}
          </div>

          {voiceError && (
            <div className="bj-chat-error">{voiceError}</div>
          )}

          <form className="bj-chat-compose" onSubmit={sendMessage}>
            <button
              type="button"
              className={`bj-chat-tool ${listening ? 'active' : ''}`}
              onClick={listening ? undefined : startListening}
              title="Gunakan mikrofon"
              disabled={listening}
            >
              <Mic size={17} />
            </button>

            <input
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="Tulis pertanyaan..."
              aria-label="Tulis pertanyaan"
            />

            <button
              type="submit"
              className="bj-chat-send"
              disabled={sending || !input.trim()}
              title="Kirim"
            >
              <Send size={17} />
            </button>
          </form>

          <div className="bj-chat-foot">
            Informasi edukasi, bukan pengganti bantuan profesional.
          </div>
        </section>
      )}

      <button
        className={`bj-chat-launch ${open ? 'is-open' : ''}`}
        onClick={() => setOpen(v => !v)}
        aria-label={open ? 'Tutup chatbot' : 'Buka chatbot'}
      >
        {open ? <X size={22} /> : <MessageCircle size={23} />}
        <span>{open ? 'Tutup' : 'Tanya AI'}</span>
      </button>

      {speaking && (
        <button className="bj-chat-stop" onClick={stopSpeaking}>
          <Square size={13} />
          Hentikan suara
        </button>
      )}
    </div>
  );
}

function SetupScreen() {
  return (
    <div className="center-screen">
      <div className="setup-card">
        <div className="brand-mark large">
          <ShieldCheck size={30} />
        </div>
        <p className="eyebrow">KONFIGURASI APLIKASI</p>
        <h1>Hubungkan Supabase</h1>
        <p>
          Aplikasi sudah dibuat. Tambahkan Project URL dan Publishable/anon
          key melalui Environment Variables di Vercel.
        </p>
        <ol>
          <li>Buka Project Settings → Environment Variables.</li>
          <li>Tambahkan <code>VITE_SUPABASE_URL</code>.</li>
          <li>Tambahkan <code>VITE_SUPABASE_ANON_KEY</code>.</li>
          <li>Redeploy aplikasi.</li>
        </ol>
        <Notice>
          Gunakan Publishable key atau anon public key. Jangan pernah
          memasukkan service_role atau secret key.
        </Notice>
      </div>
    </div>
  );
}

function AuthScreen({ mode, setMode, onSubmit, busy, error, message }) {
  return (
    <div className="auth-page">
      <div className="auth-visual">
        <div className="visual-grid" />
        <div className="hero-shield">
          <ShieldCheck size={100} />
        </div>
        <p className="eyebrow">BERSAMA LAWAN JUDI ONLINE</p>
        <h1>
          STOP JUDI ONLINE,
          <br />
          <em>SELAMATKAN MASA DEPAN!</em>
        </h1>
        <p className="visual-copy">
          Ruang pelaporan dan pemantauan yang aman, transparan, dan
          bertanggung jawab.
        </p>
        <div className="visual-foot">
          PLATFORM INDEPENDEN • BERANTAS JUDOL
        </div>
      </div>

      <div className="auth-side">
        <div className="auth-card">
          <div className="brand">
            <div className="brand-mark">
              <ShieldCheck size={24} />
            </div>
            <div>
              <b>BERANTAS</b>
              <span>JUDOL</span>
            </div>
          </div>

          <p className="eyebrow">
            {mode === 'login' ? 'SELAMAT DATANG KEMBALI' : 'BUAT AKUN BARU'}
          </p>

          <h2>
            {mode === 'login' ? 'Masuk ke akun' : 'Daftar sebagai Member'}
          </h2>

          <p className="muted">
            {mode === 'login'
              ? 'Masukkan email dan kata sandi untuk melanjutkan.'
              : 'Gunakan email aktif untuk menerima konfirmasi akun.'}
          </p>

          {error && <Notice type="error">{error}</Notice>}

          {message && (
            <div className="notice success">
              <CheckCircle2 size={17} />
              {message}
            </div>
          )}

          <form onSubmit={onSubmit}>
            <label>Email</label>
            <div className="field">
              <Mail size={17} />
              <input
                name="email"
                type="email"
                placeholder="nama@email.com"
                required
                autoComplete="email"
              />
            </div>

            <label>Kata sandi</label>
            <div className="field">
              <LockKeyhole size={17} />
              <input
                name="password"
                type="password"
                placeholder="Minimal 6 karakter"
                minLength="6"
                required
                autoComplete={
                  mode === 'login'
                    ? 'current-password'
                    : 'new-password'
                }
              />
            </div>

            <button className="btn primary full" disabled={busy}>
              {busy
                ? 'Memproses...'
                : mode === 'login'
                  ? 'Masuk'
                  : 'Daftar Member'}
              <ArrowUpRight size={17} />
            </button>
          </form>

          <div className="switch-auth">
            {mode === 'login'
              ? 'Belum punya akun?'
              : 'Sudah punya akun?'}
            {' '}
            <button
              onClick={() =>
                setMode(mode === 'login' ? 'register' : 'login')
              }
            >
              {mode === 'login' ? 'Daftar' : 'Masuk'}
            </button>
          </div>

          <p className="auth-note">
            Akun Admin dibuat dan diberi role oleh pengelola. Pendaftaran
            publik hanya menghasilkan akun Member.
          </p>
        </div>
      </div>
    </div>
  );
}

function NewReport({ onSubmit, busy }) {
  return (
    <section className="panel form-panel">
      <div className="panel-head">
        <div>
          <h2>Formulir Pengaduan</h2>
          <p>
            Isi informasi yang kamu ketahui. Jangan mengirimkan kata sandi
            atau PIN pribadi.
          </p>
        </div>
      </div>

      <form className="report-form" onSubmit={onSubmit}>
        <div className="form-grid">
          <div>
            <label>Kategori laporan *</label>
            <select name="category" required>
              {categories.map(c => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>

          <div>
            <label>URL / Identitas terkait</label>
            <input
              name="report_url"
              placeholder="https://... atau nama akun"
            />
          </div>

          <div>
            <label>Nomor telepon (jika relevan)</label>
            <input
              name="phone_number"
              placeholder="08xxxxxxxxxx"
            />
          </div>

          <div>
            <label>Bukti pendukung (opsional)</label>
            <label className="upload">
              <Upload size={18} />
              <span>
                Pilih file JPG, PNG, WEBP, PDF (maks. 10 MB)
              </span>
              <input
                name="evidence"
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.pdf"
              />
            </label>
          </div>

          <div className="wide">
            <label>Kronologi / keterangan laporan *</label>
            <textarea
              name="chronology"
              rows="6"
              required
              minLength="10"
              placeholder="Jelaskan informasi, waktu, dan kronologi yang diketahui..."
            />
          </div>
        </div>

        <div className="form-actions">
          <span className="muted small">
            Data laporan hanya dapat dilihat oleh pemilik laporan dan Admin
            sesuai kebijakan akses.
          </span>

          <button className="btn primary" disabled={busy}>
            {busy ? 'Mengirim...' : 'Kirim Laporan'}
            <ArrowUpRight size={17} />
          </button>
        </div>
      </form>
    </section>
  );
}

function Stat({ title, value, icon }) {
  return (
    <div className="stat-card">
      <div className="stat-icon">{icon}</div>
      <div>
        <span>{title}</span>
        <strong>{value}</strong>
      </div>
    </div>
  );
}

function ReportDetail({
  report,
  isAdmin,
  onClose,
  onStatus,
  onEvidence,
  busy
}) {
  const [reason, setReason] = useState('');

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="detail-modal"
        onClick={e => e.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <p className="eyebrow">DETAIL PENGADUAN</p>
            <h2>{report.ticket_number}</h2>
          </div>

          <button className="btn icon-btn" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="detail-grid">
          <div>
            <span>Kategori</span>
            <b>{report.category}</b>
          </div>

          <div>
            <span>Tanggal</span>
            <b>{new Date(report.created_at).toLocaleString('id-ID')}</b>
          </div>

          <div>
            <span>Status</span>
            <StatusPill status={report.status} />
          </div>

          <div>
            <span>URL / Identitas</span>
            <b>{report.report_url || '-'}</b>
          </div>

          <div>
            <span>Nomor telepon</span>
            <b>{report.phone_number || '-'}</b>
          </div>

          <div className="wide">
            <span>Kronologi</span>
            <p>{report.chronology}</p>
          </div>

          {report.rejection_reason && (
            <div className="wide">
              <span>Alasan penolakan</span>
              <p>{report.rejection_reason}</p>
            </div>
          )}
        </div>

        {report.evidence_url && (
          <button
            className="text-btn evidence-btn"
            onClick={() => onEvidence(report.evidence_url)}
          >
            <Eye size={16} />
            Lihat bukti pendukung
          </button>
        )}

        {isAdmin && (
          <div className="admin-actions">
            <label>Ubah status laporan</label>

            <div className="status-actions">
              {['menunggu', 'diproses', 'selesai'].map(s => (
                <button
                  key={s}
                  disabled={busy || report.status === s}
                  className="btn secondary"
                  onClick={() => onStatus(report, s)}
                >
                  {STATUS[s].label}
                </button>
              ))}
            </div>

            <label>Alasan jika ditolak</label>

            <textarea
              rows="2"
              value={reason}
              onChange={e => setReason(e.target.value)}
              placeholder="Tuliskan alasan penolakan..."
            />

            <button
              className="btn danger"
              disabled={busy || !reason.trim()}
              onClick={() => onStatus(report, 'ditolak', reason)}
            >
              Tolak laporan
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import { supabase, supabaseConfigured } from './supabase';
import {
  ShieldCheck, LogOut, LayoutDashboard, FileText, PlusCircle, RefreshCw,
  Search, Upload, AlertCircle, CheckCircle2, Clock3, XCircle, Eye,
  ArrowUpRight, LockKeyhole, Mail, MessageCircle, Send, Mic, Volume2,
  X, Bot, Square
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

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_FILES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf'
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

    supabase.auth.getSession().then(({ data, error: authError }) => {
      if (authError) setError(authError.message);

      setSession(data.session);

      if (data.session) {
        loadProfile(data.session.user.id);
      } else {
        setLoading(false);
      }
    });

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, next) => {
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

    const { data, error: profileError } = await supabase
      .from('profiles')
      .select('id,email,role')
      .eq('id', userId)
      .single();

    if (profileError) {
      setError(`Profil tidak dapat dibaca: ${profileError.message}`);
      setProfile(null);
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

    const { data, error: reportError } = await query;

    if (reportError) {
      setError(`Laporan gagal dimuat: ${reportError.message}`);
    } else {
      setReports(data || []);
      setError('');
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

    try {
      if (mode === 'register') {
        const { data, error: authError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin
          }
        });

        if (authError) throw authError;

        if (data.session) {
          setMessage('Akun berhasil dibuat. Kamu sudah masuk.');
        } else {
          setMessage('Registrasi berhasil. Periksa email untuk konfirmasi sebelum login.');
        }
      } else {
        const { error: authError } =
          await supabase.auth.signInWithPassword({ email, password });

        if (authError) throw authError;

        setMessage('Login berhasil.');
      }
    } catch (err) {
      setError(err.message || 'Autentikasi gagal.');
    } finally {
      setBusy(false);
    }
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

    const form = e.currentTarget;
    const fd = new FormData(form);

    setBusy(true);
    setError('');
    setMessage('');

    let evidencePath = null;

    try {
      const file = fd.get('evidence');

      if (file && file.size > 0) {
        if (file.size > MAX_FILE_SIZE) {
          throw new Error('Ukuran bukti maksimal 10 MB.');
        }

        if (!ALLOWED_FILES.includes(file.type)) {
          throw new Error('Format bukti harus JPG, PNG, WEBP, atau PDF.');
        }

        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');

        evidencePath =
          `${session.user.id}/${crypto.randomUUID()}-${safeName}`;

        const { error: uploadError } = await supabase.storage
          .from('report-evidence')
          .upload(evidencePath, file, { upsert: false });

        if (uploadError) {
          throw new Error(`Bukti gagal diunggah: ${uploadError.message}`);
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

      const { error: insertError } = await supabase
        .from('reports')
        .insert(payload);

      if (insertError) {
        throw new Error(`Laporan gagal disimpan: ${insertError.message}`);
      }

      form.reset();
      setMessage(`Laporan berhasil dikirim. Nomor tiket: ${payload.ticket_number}`);
      setPage('dashboard');

      await loadReports();

    } catch (err) {
      if (evidencePath) {
        await supabase.storage
          .from('report-evidence')
          .remove([evidencePath]);
      }

      setError(err.message || 'Terjadi kesalahan saat mengirim laporan.');
    } finally {
      setBusy(false);
    }
  }

  async function updateStatus(report, status, reason = '') {
    setBusy(true);
    setError('');
    setMessage('');

    const { error: updateError } = await supabase
      .from('reports')
      .update({
        status,
        rejection_reason: status === 'ditolak' ? reason : null
      })
      .eq('id', report.id);

    if (updateError) {
      setError(`Status gagal diperbarui: ${updateError.message}`);
    } else {
      setMessage(`Status tiket ${report.ticket_number} diperbarui.`);
      setSelected(null);
      await loadReports();
    }

    setBusy(false);
  }

  async function viewEvidence(path) {
    if (!path) return;

    const { data, error: evidenceError } = await supabase.storage
      .from('report-evidence')
      .createSignedUrl(path, 300);

    if (evidenceError) {
      setError(`Bukti tidak dapat dibuka: ${evidenceError.message}`);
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

  // Mode khusus Canva: tampilkan chatbot saja tanpa login atau dashboard.
  if (new URLSearchParams(window.location.search).get('embed') === 'chat') {
    return <ChatWidget standalone />;
  }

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
                              <td><StatusPill status={r.status} /></td>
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
                            <td
                              colSpan={isAdmin ? 6 : 5}
                              className="empty"
                            >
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
            BERANTAS JUDOL <span>•</span> Platform independen untuk edukasi dan pelaporan.
          </footer>
        </main>
      </div>

      <ChatWidget />
    </>
  );
}
function ChatWidget({ standalone = false }) {
  const [open, setOpen] = useState(standalone);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: 'Halo! Saya asisten BERANTAS JUDOL. Kamu bisa bertanya tentang dampak judi online, cara mencari bantuan, atau informasi pelaporan. Ada yang ingin kamu tanyakan?'
    }
  ]);
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [speaking, setSpeaking] = useState(false);

  async function sendMessage(event) {
    event.preventDefault();

    const message = input.trim();
    if (!message || sending) return;

    setMessages(prev => [...prev, { role: 'user', content: message }]);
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
        data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('\n');

      if (!answer) throw new Error('Jawaban AI kosong. Coba lagi.');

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
      setVoiceError('Mikrofon belum didukung browser ini. Coba Chrome atau Edge.');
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
    const indo = voices.filter(v =>
      v.lang && v.lang.toLowerCase().startsWith('id')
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
    <div className={`bj-chat-root ${standalone ? 'bj-chat-standalone' : ''}`}>
      {open && (
        <section className="bj-chat-panel" aria-label="Chatbot BERANTAS JUDOL">
          <header className="bj-chat-head">
            <div className="bj-chat-avatar">
              <Bot size={19} />
            </div>

            <div className="bj-chat-title">
              <strong>Asisten BERANTAS JUDOL</strong>
              <span><i /> Siap membantu</span>
            </div>

            {!standalone && (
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
            )}
          </header>

          <div className="bj-chat-messages" aria-live="polite">
            {messages.map((m, i) => (
              <div className={`bj-chat-row ${m.role}`} key={i}>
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
              onClick={startListening}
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

      {!standalone && (
        <button
          className={`bj-chat-launch ${open ? 'is-open' : ''}`}
          onClick={() => setOpen(v => !v)}
          aria-label={open ? 'Tutup chatbot' : 'Buka chatbot'}
        >
          {open ? <X size={22} /> : <MessageCircle size={23} />}
          <span>{open ? 'Tutup' : 'Tanya AI'}</span>
        </button>
      )}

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
          Tambahkan Project URL dan Publishable/anon key melalui Environment Variables di Vercel.
        </p>
        <ol>
          <li>Buka Project Settings → Environment Variables.</li>
          <li>Tambahkan VITE_SUPABASE_URL.</li>
          <li>Tambahkan VITE_SUPABASE_ANON_KEY.</li>
          <li>Redeploy aplikasi.</li>
        </ol>
        <Notice>
          Gunakan Publishable key atau anon public key. Jangan pernah memasukkan service_role atau secret key.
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
          Ruang pelaporan dan pemantauan yang aman, transparan, dan bertanggung jawab.
        </p>
        <div className="visual-foot">PLATFORM INDEPENDEN • BERANTAS JUDOL</div>
      </div>

      <div className="auth-side">
        <div className="auth-card">
          <div className="brand">
            <div className="brand-mark">
              <ShieldCheck size={24} />
            </div>
            <div><b>BERANTAS</b><span>JUDOL</span></div>
          </div>

          <p className="eyebrow">
            {mode === 'login' ? 'SELAMAT DATANG KEMBALI' : 'BUAT AKUN BARU'}
          </p>
          <h2>{mode === 'login' ? 'Masuk ke akun' : 'Daftar sebagai Member'}</h2>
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
                  mode === 'login' ? 'current-password' : 'new-password'
                }
              />
            </div>

            <button className="btn primary full" disabled={busy}>
              {busy ? 'Memproses...' : mode === 'login' ? 'Masuk' : 'Daftar Member'}
              <ArrowUpRight size={17} />
            </button>
          </form>

          <div className="switch-auth">
            {mode === 'login' ? 'Belum punya akun?' : 'Sudah punya akun?'}
            {' '}
            <button onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
              {mode === 'login' ? 'Daftar' : 'Masuk'}
            </button>
          </div>

          <p className="auth-note">
            Akun Admin dibuat dan diberi role oleh pengelola. Pendaftaran publik hanya menghasilkan akun Member.
          </p>
        </div>
      </div>
    </div>
  );
}
function NewReport({ onSubmit, loading }) {
  const [preview, setPreview] = useState(null);
  const [fileSize, setFileSize] = useState("");

  function handleFileChange(event) {
    const file = event.target.files?.[0];

    if (!file) {
      setPreview(null);
      setFileSize("");
      return;
    }

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "application/pdf",
    ];

    if (!allowedTypes.includes(file.type)) {
      alert("Format bukti harus JPG, PNG, WEBP, atau PDF.");
      event.target.value = "";
      setPreview(null);
      setFileSize("");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      alert("Ukuran file maksimal 10 MB.");
      event.target.value = "";
      setPreview(null);
      setFileSize("");
      return;
    }

    setFileSize(`${(file.size / 1024 / 1024).toFixed(2)} MB`);

    if (file.type.startsWith("image/")) {
      setPreview(URL.createObjectURL(file));
    } else {
      setPreview("pdf");
    }
  }

  return (
    <section className="form-panel">
      <div className="panel-head">
        <div>
          <h2>Buat Laporan</h2>
          <p className="muted">
            Sampaikan laporan terkait aktivitas judi online.
          </p>
        </div>
        <FileText size={24} />
      </div>

      <form className="report-form" onSubmit={onSubmit}>
        <div className="form-grid">
          <label>
            Kategori laporan
            <select name="category" required defaultValue="">
              <option value="" disabled>
                Pilih kategori
              </option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>

          <label>
            Tautan situs atau akun terkait
            <input
              name="report_url"
              type="text"
              placeholder="https:// atau nama akun"
              required
            />
          </label>

          <label>
            Nomor telepon terkait (jika ada)
            <input
              name="phone_number"
              type="tel"
              placeholder="Contoh: 08xxxxxxxxxx"
            />
          </label>

          <label className="full-width">
            Kronologi laporan
            <textarea
              name="chronology"
              rows="6"
              placeholder="Jelaskan kejadian, waktu, dan informasi pendukung secara lengkap..."
              required
            />
          </label>

          <label className="full-width">
            Bukti pendukung
            <div className="upload">
              <Upload size={22} />
              <span>Pilih file bukti</span>
              <small>JPG, PNG, WEBP, atau PDF. Maksimal 10 MB.</small>
              <input
                name="evidence"
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.pdf"
                onChange={handleFileChange}
              />
            </div>

            {fileSize && (
              <p className="small muted">
                Ukuran file: {fileSize}
              </p>
            )}

            {preview && (
              <div className="evidence-preview">
                {preview === "pdf" ? (
                  <div className="notice">
                    <FileText size={20} />
                    Bukti PDF berhasil dipilih.
                  </div>
                ) : (
                  <img
                    src={preview}
                    alt="Pratinjau bukti laporan"
                    style={{
                      maxWidth: "220px",
                      maxHeight: "180px",
                      objectFit: "contain",
                      borderRadius: "8px",
                    }}
                  />
                )}
              </div>
            )}
          </label>
        </div>

        <div className="form-actions">
          <button
            className="btn btn-primary"
            type="submit"
            disabled={loading}
          >
            {loading ? "Mengirim..." : "Kirim Laporan"}
          </button>
        </div>
      </form>
    </section>
  );
}

function Stat({ title, value, icon: Icon }) {
  return (
    <div className="stat-card">
      <div className="stat-info">
        <span className="muted">{title}</span>
        <strong>{value}</strong>
      </div>
      {Icon && <Icon size={25} />}
    </div>
  );
}

function ReportDetail({
  report,
  isAdmin,
  onClose,
  onStatus,
  onEvidence,
  busy,
}) {
  if (!report) return null;

  const date = report.created_at
    ? new Date(report.created_at).toLocaleString("id-ID")
    : "-";

  return (
    <div className="detail-modal">
      <div className="modal-content">
        <div className="modal-head">
          <div>
            <h2>Detail Laporan</h2>
            <p className="muted">
              Nomor tiket: {report.ticket_number || "-"}
            </p>
          </div>

          <button
            className="btn btn-secondary"
            type="button"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="detail-grid">
          <div>
            <span className="muted small">Kategori</span>
            <strong>{report.category || "-"}</strong>
          </div>

          <div>
            <span className="muted small">Status</span>
            <strong>{report.status || "menunggu"}</strong>
          </div>

          <div>
            <span className="muted small">Tanggal laporan</span>
            <strong>{date}</strong>
          </div>

          <div>
            <span className="muted small">Nomor telepon</span>
            <strong>{report.phone_number || "-"}</strong>
          </div>

          <div className="full-width">
            <span className="muted small">Tautan terkait</span>
            <p>{report.report_url || "-"}</p>
          </div>

          <div className="full-width">
            <span className="muted small">Kronologi</span>
            <p className="report-chronology">
              {report.chronology || "-"}
            </p>
          </div>

          {report.rejection_reason && (
            <div className="full-width">
              <span className="muted small">Alasan penolakan</span>
              <p>{report.rejection_reason}</p>
            </div>
          )}

          {report.evidence_url && (
            <div className="full-width">
              <span className="muted small">Bukti pendukung</span>
              <button
                className="btn btn-secondary evidence-btn"
                type="button"
                onClick={() => onEvidence(report.evidence_url)}
              >
                <Eye size={17} />
                Lihat Bukti
              </button>
            </div>
          )}
        </div>

        {isAdmin && (
          <div className="admin-actions">
            <h3>Kelola Status Laporan</h3>
            <p className="muted small">
              Pilih status terbaru untuk laporan ini.
            </p>

            <div className="status-actions">
              {["menunggu", "diproses", "selesai", "ditolak"].map(
                (status) => (
                  <button
                    key={status}
                    type="button"
                    className={`btn ${
                      report.status === status
                        ? "btn-primary"
                        : "btn-secondary"
                    }`}
                    disabled={busy || report.status === status}
                    onClick={() => onStatus(report, status)}
                  >
                    {status.charAt(0).toUpperCase() + status.slice(1)}
                  </button>
                )
              )}
            </div>
          </div>
        )}

        <div className="form-actions">
          <button
            className="btn btn-secondary"
            type="button"
            onClick={onClose}
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}

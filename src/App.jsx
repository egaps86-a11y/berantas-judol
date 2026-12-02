
import React, { useEffect, useMemo, useState } from 'react';
import { supabase, supabaseConfigured } from './supabase';
import {
  ShieldCheck, LayoutDashboard, FileText, PlusCircle, RefreshCw,
  Search, Upload, AlertCircle, CheckCircle2, Clock3, XCircle,
  Eye, LockKeyhole, Mail, MessageCircle, Send, Mic, Volume2,
  X, Bot, Square, MapPin, Navigation, LogIn, LogOut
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

function makeId() {
  return globalThis.crypto?.randomUUID?.() ||
    `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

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
  const Icon = item.icon || AlertCircle;

  return (
    <span className={`status ${status || 'menunggu'}`}>
      <Icon size={13} />
      {item.label}
    </span>
  );
}

function dateText(value) {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? '-'
    : date.toLocaleString('id-ID');
}

export default function App() {
  const [page, setPage] = useState('home');
  const [adminMode, setAdminMode] = useState(false);
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);

  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [reports, setReports] = useState([]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);

  const [statusResult, setStatusResult] = useState(null);
  const [statusChecked, setStatusChecked] = useState(false);

  // Pratinjau bukti laporan ditampilkan di modal halaman yang sama.
  const [previewItems, setPreviewItems] = useState([]);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [previewLoading, setPreviewLoading] = useState(false);

  useEffect(() => {
    if (!supabaseConfigured) return;

    let active = true;

    async function initialize() {
      const { data, error: authError } =
        await supabase.auth.getSession();

      if (!active) return;

      if (authError) {
        setError(authError.message);
        return;
      }

      if (data.session) {
        await verifyAdmin(data.session);
      }
    }

    initialize();

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;

      if (!nextSession) {
        setSession(null);
        setProfile(null);
        setReports([]);
        return;
      }

      setSession(nextSession);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (session && !profile) {
      verifyAdmin(session);
    }
  }, [session]);

  useEffect(() => {
    if (session && profile?.role === 'admin') {
      loadReports();
    }
  }, [session, profile]);

  async function verifyAdmin(currentSession) {
    if (!supabaseConfigured || !currentSession) return;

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
      setError('Akun ini tidak memiliki akses administrator.');
      setAdminMode(true);
      setLoading(false);
      return;
    }

    setSession(currentSession);
    setProfile(data);
    setAdminMode(true);
    setPage('admin');
    setLoading(false);
  }

  async function handleAdminLogin(event) {
    event.preventDefault();

    if (!supabaseConfigured) {
      setError('Supabase belum dikonfigurasi.');
      return;
    }

    setBusy(true);
    setError('');
    setMessage('');

    const fd = new FormData(event.currentTarget);
    const email = String(fd.get('email') || '').trim();
    const password = String(fd.get('password') || '');

    const { data, error: loginError } =
      await supabase.auth.signInWithPassword({ email, password });

    if (loginError) {
      setError(loginError.message);
      setBusy(false);
      return;
    }

    await verifyAdmin(data.session);
    setBusy(false);
  }

  async function logout() {
    if (supabaseConfigured) {
      await supabase.auth.signOut();
    }

    setSession(null);
    setProfile(null);
    setReports([]);
    setSelected(null);
    setAdminMode(false);
    setPage('home');
    setMessage('Admin berhasil keluar.');
    setError('');
  }

  async function loadReports() {
    if (!session || profile?.role !== 'admin') return;

    setBusy(true);
    setError('');

    const { data, error: reportError } = await supabase
      .from('reports')
      .select('*')
      .order('created_at', { ascending: false });

    if (reportError) {
      setError(`Laporan gagal dimuat: ${reportError.message}`);
    } else {
      setReports(data || []);
    }

    setBusy(false);
  }

  async function submitReport(event) {
    event.preventDefault();

    if (!supabaseConfigured) {
      setError('Layanan laporan belum terhubung ke Supabase.');
      return;
    }

    const form = event.currentTarget;
    const fd = new FormData(form);
    const uploadedEvidencePaths = [];

    setBusy(true);
    setError('');
    setMessage('');

    try {
      const category = String(fd.get('category') || '').trim();
      const reportUrl = String(fd.get('report_url') || '').trim();
      const reportedPhone = String(fd.get('phone_number') || '').trim();
      const reporterPhone = String(fd.get('reporter_phone') || '').trim();
      const chronology = String(fd.get('chronology') || '').trim();
      const files = fd.getAll('evidence').filter(file => file && file.size > 0);

      if (!category || !chronology || !reporterPhone) {
        throw new Error('Lengkapi kategori, nomor telepon pelapor, dan kronologi.');
      }

      if (files.length > 10) {
        throw new Error('Maksimal 10 file bukti untuk setiap laporan.');
      }

      for (const file of files) {
        if (file.size > MAX_FILE_SIZE) {
          throw new Error(`Ukuran file "${file.name}" melebihi 10 MB.`);
        }
        if (!ALLOWED_FILES.includes(file.type)) {
          throw new Error(`Format file "${file.name}" tidak didukung. Gunakan JPG, PNG, WEBP, atau PDF.`);
        }
      }

      for (const file of files) {
        const extension = file.name.split('.').pop()?.toLowerCase() || 'bin';
        const evidencePath = `public-inbox/${makeId()}.${extension}`;
        const { error: uploadError } = await supabase.storage
          .from('report-evidence')
          .upload(evidencePath, file, {
            upsert: false,
            contentType: file.type
          });

        if (uploadError) {
          throw new Error(`Bukti "${file.name}" gagal diunggah: ${uploadError.message}`);
        }
        uploadedEvidencePaths.push(evidencePath);
      }

      // Kolom evidence_url lama tetap dipakai: satu file disimpan sebagai path biasa,
      // beberapa file disimpan sebagai JSON array agar tetap kompatibel dengan RPC lama.
      const evidenceValue = uploadedEvidencePaths.length > 1
        ? JSON.stringify(uploadedEvidencePaths)
        : (uploadedEvidencePaths[0] || null);

      const { data, error: submitError } = await supabase.rpc(
        'submit_public_report',
        {
          p_category: category,
          p_report_url: reportUrl || null,
          p_phone_number: reportedPhone || null,
          p_reporter_phone: reporterPhone,
          p_chronology: chronology,
          p_evidence_path: evidenceValue
        }
      );

      if (submitError) throw submitError;

      const result = Array.isArray(data) ? data[0] : data;
      const ticketNumber = result?.ticket_number;

      if (!ticketNumber) {
        throw new Error('Laporan terkirim, tetapi nomor tiket tidak diterima. Hubungi pengelola.');
      }

      form.reset();
      setMessage(`Laporan berhasil dikirim dengan ${uploadedEvidencePaths.length} file bukti. Simpan nomor tiket: ${ticketNumber}`);
      setStatusResult({ ticket_number: ticketNumber, status: 'menunggu' });
      setStatusChecked(false);
      setPage('status');

    } catch (err) {
      if (uploadedEvidencePaths.length) {
        await supabase.storage
          .from('report-evidence')
          .remove(uploadedEvidencePaths);
      }
      setError(err.message || 'Terjadi kesalahan saat mengirim laporan.');
    } finally {
      setBusy(false);
    }
  }

  async function checkStatus(event) {
    event.preventDefault();

    if (!supabaseConfigured) {
      setError('Layanan pengecekan belum terhubung ke Supabase.');
      return;
    }

    setBusy(true);
    setError('');
    setMessage('');
    setStatusResult(null);
    setStatusChecked(false);

    const fd = new FormData(event.currentTarget);
    const ticketNumber = String(fd.get('ticket_number') || '').trim();
    const reporterPhone = String(fd.get('reporter_phone') || '').trim();

    try {
      const { data, error: checkError } = await supabase.rpc(
        'check_public_report',
        {
          p_ticket_number: ticketNumber,
          p_reporter_phone: reporterPhone
        }
      );

      if (checkError) throw checkError;

      const result = Array.isArray(data) ? data[0] : data;

      if (!result || !result.ticket_number) {
        throw new Error('Laporan tidak ditemukan. Periksa nomor tiket dan nomor telepon pelapor.');
      }

      setStatusResult(result);
      setStatusChecked(true);

    } catch (err) {
      setError(err.message || 'Status laporan tidak dapat diperiksa.');
    } finally {
      setBusy(false);
    }
  }

  async function updateStatus(report, status) {
    if (profile?.role !== 'admin') return;

    let reason = '';

    if (status === 'ditolak') {
      reason = window.prompt('Masukkan alasan penolakan laporan:') || '';

      if (!reason.trim()) {
        setError('Alasan penolakan wajib diisi.');
        return;
      }
    }

    setBusy(true);
    setError('');
    setMessage('');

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

  async function viewEvidence(value) {
    if (!value) {
      setError('Bukti laporan tidak ditemukan.');
      return;
    }

    setError('');
    setPreviewItems([]);
    setPreviewIndex(0);
    setPreviewLoading(true);

    try {
      let paths;
      const rawValue = String(value).trim();
      try {
        const parsed = JSON.parse(rawValue);
        paths = Array.isArray(parsed) ? parsed : [rawValue];
      } catch {
        paths = [rawValue];
      }

      paths = paths.filter(item => typeof item === 'string' && item.trim());
      if (!paths.length) throw new Error('Daftar file bukti kosong atau tidak valid.');

      const items = await Promise.all(paths.map(async (rawPath, index) => {
        let filePath = rawPath.trim();

        if (/^https?:\/\//i.test(filePath)) {
          const bucketMarker = '/report-evidence/';
          const bucketIndex = filePath.indexOf(bucketMarker);
          if (bucketIndex !== -1) {
            filePath = filePath.slice(bucketIndex + bucketMarker.length).split('?')[0];
          } else {
            throw new Error(`URL bukti nomor ${index + 1} tidak mengarah ke bucket report-evidence.`);
          }
        }

        try { filePath = decodeURIComponent(filePath); } catch { /* keep original path */ }
        filePath = filePath.replace(/^\/+/, '');
        if (!filePath) throw new Error(`Lokasi file bukti nomor ${index + 1} kosong.`);

        const { data, error: evidenceError } = await supabase.storage
          .from('report-evidence')
          .createSignedUrl(filePath, 300);
        if (evidenceError) throw new Error(`Bukti nomor ${index + 1}: ${evidenceError.message}`);
        if (!data?.signedUrl) throw new Error(`Link pratinjau bukti nomor ${index + 1} gagal dibuat.`);

        const fileName = filePath.split('/').pop() || `Bukti ${index + 1}`;
        return {
          path: filePath,
          url: data.signedUrl,
          name: fileName,
          type: filePath.toLowerCase().split('?')[0].endsWith('.pdf') ? 'pdf' : 'image'
        };
      }));

      setPreviewItems(items);
      setPreviewIndex(0);
    } catch (err) {
      setError(`Bukti tidak dapat dibuka: ${err.message || 'Kesalahan tidak diketahui.'}`);
    } finally {
      setPreviewLoading(false);
    }
  }

  function closeEvidencePreview() {
    setPreviewItems([]);
    setPreviewIndex(0);
    setPreviewLoading(false);
  }


  const filteredReports = useMemo(() => {
    const keyword = search.toLowerCase();

    return reports.filter(report =>
      [
        report.ticket_number,
        report.category,
        report.report_url,
        report.phone_number,
        report.status,
        report.chronology
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(keyword)
    );
  }, [reports, search]);

  if (!supabaseConfigured) {
    return (
      <>
        <PublicHome
          setPage={setPage}
          setAdminMode={setAdminMode}
        />
        <Notice type="error">
          Supabase belum dikonfigurasi. Fitur pengiriman dan pengecekan laporan belum dapat digunakan.
        </Notice>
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

  if (adminMode && !session) {
    return (
      <AdminLogin
        onSubmit={handleAdminLogin}
        onBack={() => {
          setAdminMode(false);
          setError('');
          setMessage('');
        }}
        busy={busy}
        error={error}
        message={message}
      />
    );
  }

  if (session && profile?.role === 'admin') {
    return (
      <AdminDashboard
        reports={filteredReports}
        total={reports.length}
        search={search}
        setSearch={setSearch}
        busy={busy}
        error={error}
        message={message}
        selected={selected}
        setSelected={setSelected}
        onRefresh={loadReports}
        onLogout={logout}
        onStatus={updateStatus}
        onEvidence={viewEvidence}
        previewItems={previewItems}
        previewIndex={previewIndex}
        setPreviewIndex={setPreviewIndex}
        previewLoading={previewLoading}
        onClosePreview={closeEvidencePreview}
      />
    );
  }

  return (
    <PublicHome
      page={page}
      setPage={next => {
        setPage(next);
        setError('');
        setMessage('');
      }}
      setAdminMode={setAdminMode}
      onSubmitReport={submitReport}
      onCheckStatus={checkStatus}
      busy={busy}
      error={error}
      message={message}
      statusResult={statusResult}
      statusChecked={statusChecked}
    />
  );
}

/* =========================================
   PUBLIC HOME
   ========================================= */

function PublicHome({
  page = 'home',
  setPage = () => {},
  setAdminMode = () => {},
  onSubmitReport,
  onCheckStatus,
  busy,
  error,
  message,
  statusResult,
  statusChecked
}) {
  return (
    <div className="public-app">
      <header className="public-header">
        <a
          href="#beranda"
          className="public-brand"
          onClick={e => {
            e.preventDefault();
            setPage('home');
          }}
        >
          <div className="brand-mark">
            <ShieldCheck size={24} />
          </div>
          <div>
            <b>BERANTAS</b>
            <span>JUDOL</span>
          </div>
        </a>

        <nav className="public-nav">
          <button
            className={page === 'home' ? 'active' : ''}
            onClick={() => setPage('home')}
          >
            Beranda
          </button>
          <button
            className={page === 'report' ? 'active' : ''}
            onClick={() => setPage('report')}
          >
            Buat Laporan
          </button>
          <button
            className={page === 'status' ? 'active' : ''}
            onClick={() => setPage('status')}
          >
            Cek Status
          </button>
          <button
            className={page === 'help' ? 'active' : ''}
            onClick={() => setPage('help')}
          >
            Cari Bantuan
          </button>
        </nav>

        <button
          className="btn secondary"
          onClick={() => setAdminMode(true)}
        >
          <LockKeyhole size={16} />
          Login Admin
        </button>
      </header>

      <main className="public-main">
        {error && <Notice type="error">{error}</Notice>}

        {message && (
          <div className="notice success">
            <CheckCircle2 size={17} />
            <span>{message}</span>
          </div>
        )}

        {page === 'home' && (
          <section className="public-hero" id="beranda">
            <div className="hero-content">
              <span className="eyebrow">BERSAMA LAWAN JUDI ONLINE</span>
              <h1>
                STOP JUDI ONLINE,
                <br />
                <em>SELAMATKAN MASA DEPAN!</em>
              </h1>
              <p>
                Kenali bahaya judi online, dapatkan informasi, dan laporkan
                aktivitas yang merugikan. Mari bersama membangun ruang digital
                yang lebih aman.
              </p>

              <div className="hero-actions">
                <button
                  className="btn primary"
                  onClick={() => setPage('report')}
                >
                  <PlusCircle size={17} />
                  Buat Laporan
                </button>
                <button
                  className="btn secondary"
                  onClick={() => setPage('status')}
                >
                  <Search size={17} />
                  Cek Status Laporan
                </button>
              </div>

              <div className="hero-note">
                <ShieldCheck size={17} />
                Pelaporan dapat dilakukan tanpa membuat akun.
              </div>
            </div>

            <div className="hero-art">
              <div className="hero-shield">
                <ShieldCheck size={100} />
              </div>
              <div className="hero-art-label">
                <b>BERANTAS JUDOL</b>
                <span>STOP • REPORT • RECOVER</span>
              </div>
            </div>
          </section>
        )}

        {page === 'home' && (
          <>
            <section className="public-features">
              <article className="panel">
                <div className="feature-icon"><MessageCircle /></div>
                <h3>Konsultasi Informasi</h3>
                <p className="muted">
                  Gunakan chatbot untuk bertanya mengenai judi online,
                  dampak, dan langkah mencari bantuan.
                </p>
              </article>

              <article className="panel">
                <div className="feature-icon"><FileText /></div>
                <h3>Laporkan Aktivitas</h3>
                <p className="muted">
                  Sampaikan informasi mengenai situs, akun, iklan, atau
                  aktivitas yang diduga berkaitan dengan judi online.
                </p>
              </article>

              <article className="panel">
                <div className="feature-icon"><Search /></div>
                <h3>Pantau Laporan</h3>
                <p className="muted">
                  Periksa perkembangan laporan dengan nomor tiket dan
                  nomor telepon pelapor.
                </p>
              </article>
            </section>

            <section className="public-chat-section">
              <div>
                <span className="eyebrow">ASISTEN DIGITAL</span>
                <h2>Butuh informasi atau bantuan?</h2>
                <p className="muted">
                  Chatbot BERANTAS JUDOL siap membantu menjawab pertanyaan
                  seputar judi online.
                </p>
              </div>
              <ChatWidget standalone />
            </section>
          </>
        )}

        {page === 'report' && (
          <NewReport
            onSubmit={onSubmitReport}
            loading={busy}
          />
        )}

        {page === 'status' && (
          <StatusLookup
            onSubmit={onCheckStatus}
            loading={busy}
            result={statusResult}
            checked={statusChecked}
          />
        )}

        {page === 'help' && <HelpPage />}
      </main>

      <footer className="public-footer">
        <div className="brand">
          <div className="brand-mark">
            <ShieldCheck size={21} />
          </div>
          <div><b>BERANTAS</b><span>JUDOL</span></div>
        </div>
        <p>
          Platform edukasi dan pelaporan independen. Gunakan layanan ini
          secara bertanggung jawab.
        </p>
        <span>© {new Date().getFullYear()} BERANTAS JUDOL</span>
      </footer>

      {page !== 'home' && (
        <ChatWidget />
      )}
    </div>
  );
}

/* =========================================
   ADMIN LOGIN
   ========================================= */

function AdminLogin({ onSubmit, onBack, busy, error, message }) {
  return (
    <div className="auth-page">
      <div className="auth-visual">
        <div className="visual-grid" />
        <div className="hero-shield">
          <ShieldCheck size={100} />
        </div>
        <p className="eyebrow">PANEL PENGELOLA</p>
        <h1>
          BERANTAS JUDOL
          <br />
          <em>ADMINISTRATOR</em>
        </h1>
        <p className="visual-copy">
          Halaman khusus pengelola untuk memantau dan menindaklanjuti
          laporan masyarakat.
        </p>
        <div className="visual-foot">AKSES TERBATAS • ADMIN ONLY</div>
      </div>

      <div className="auth-side">
        <div className="auth-card">
          <div className="brand">
            <div className="brand-mark">
              <ShieldCheck size={24} />
            </div>
            <div><b>BERANTAS</b><span>JUDOL</span></div>
          </div>

          <p className="eyebrow">AKSES ADMINISTRATOR</p>
          <h2>Login Admin</h2>
          <p className="muted">
            Masukkan akun administrator yang telah dibuat oleh pengelola.
          </p>

          {error && <Notice type="error">{error}</Notice>}
          {message && <Notice type="success">{message}</Notice>}

          <form onSubmit={onSubmit}>
            <label>Email Admin</label>
            <div className="field">
              <Mail size={17} />
              <input
                name="email"
                type="email"
                placeholder="admin@email.com"
                required
                autoComplete="username"
              />
            </div>

            <label>Kata sandi</label>
            <div className="field">
              <LockKeyhole size={17} />
              <input
                name="password"
                type="password"
                placeholder="Masukkan kata sandi"
                required
                autoComplete="current-password"
              />
            </div>

            <button
              className="btn primary full"
              type="submit"
              disabled={busy}
            >
              {busy ? 'Memeriksa...' : 'Masuk sebagai Admin'}
            </button>
          </form>

          <button
            className="btn secondary full"
            style={{ marginTop: 12 }}
            type="button"
            onClick={onBack}
          >
            Kembali ke Halaman Utama
          </button>

          <p className="auth-note">
            Pendaftaran akun publik tidak tersedia. Akses ini hanya
            diperuntukkan bagi administrator.
          </p>
        </div>
      </div>
    </div>
  );
}

/* =========================================
   ADMIN DASHBOARD
   ========================================= */

function AdminDashboard({
  reports,
  total,
  search,
  setSearch,
  busy,
  error,
  message,
  selected,
  setSelected,
  onRefresh,
  onLogout,
  onStatus,
  onEvidence,
  previewItems,
  previewIndex,
  setPreviewIndex,
  previewLoading,
  onClosePreview
}) {
  const [activeView, setActiveView] = useState('dashboard');

  return (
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

        <div className="side-label">PANEL ADMIN</div>

        <button
          type="button"
          className={`nav-item ${activeView === 'dashboard' ? 'active' : ''}`}
          onClick={() => setActiveView('dashboard')}
        >
          <LayoutDashboard size={18} />
          Dashboard
        </button>

        <button
          type="button"
          className={`nav-item ${activeView === 'reports' ? 'active' : ''}`}
          onClick={() => setActiveView('reports')}
        >
          <FileText size={18} />
          Data Laporan
        </button>

        <div className="sidebar-bottom">
          <div className="user-mini">
            <div className="avatar">A</div>
            <div className="user-copy">
              <b>Administrator</b>
              <span>Pengelola sistem</span>
            </div>
          </div>

          <button
            type="button"
            className="nav-item logout"
            onClick={onLogout}
          >
            <LogOut size={18} />
            Keluar
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <span className="eyebrow">PANEL PENGELOLA</span>
            <h1>
              {activeView === 'dashboard'
                ? 'Dashboard Admin'
                : 'Data Laporan'}
            </h1>
          </div>
          <span className="role-tag">ADMINISTRATOR</span>
        </header>

        <div className="content">
          {error && <Notice type="error">{error}</Notice>}
          {message && <Notice type="success">{message}</Notice>}

          {activeView === 'dashboard' && (
            <section className="stats-grid">
              <Stat
                title="Total Laporan"
                value={total}
                icon={<FileText />}
              />

              <Stat
                title="Menunggu"
                value={reports.filter(
                  r => r.status === 'menunggu'
                ).length}
                icon={<Clock3 />}
              />

              <Stat
                title="Diproses"
                value={reports.filter(
                  r => r.status === 'diproses'
                ).length}
                icon={<RefreshCw />}
              />

              <Stat
                title="Selesai"
                value={reports.filter(
                  r => r.status === 'selesai'
                ).length}
                icon={<CheckCircle2 />}
              />
            </section>
          )}

          {activeView === 'reports' && (
            <section className="panel">
              <div className="panel-head">
                <div>
                  <h2>Seluruh Laporan</h2>
                  <p className="muted">
                    Periksa laporan masuk dan tindak lanjuti statusnya.
                  </p>
                </div>

                <div className="panel-actions">
                  <div className="searchbox">
                    <Search size={16} />
                    <input
                      value={search}
                      onChange={e => setSearch(e.target.value)}
                      placeholder="Cari nomor tiket..."
                    />
                  </div>

                  <button
                    type="button"
                    className="btn icon-btn"
                    onClick={onRefresh}
                    disabled={busy}
                    title="Muat ulang"
                  >
                    <RefreshCw size={17} />
                  </button>
                </div>
              </div>

              {busy && (
                <p className="muted small">
                  Memuat data laporan...
                </p>
              )}

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Nomor Tiket</th>
                      <th>Tanggal</th>
                      <th>Kategori</th>
                      <th>Nomor Terkait</th>
                      <th>Status</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>

                  <tbody>
                    {reports.map(report => (
                      <tr key={report.id}>
                        <td>
                          <b className="ticket">
                            {report.ticket_number}
                          </b>
                        </td>

                        <td>{dateText(report.created_at)}</td>
                        <td>{report.category}</td>
                        <td>{report.phone_number || '-'}</td>
                        <td>
                          <StatusPill status={report.status} />
                        </td>

                        <td>
                          <button
                            type="button"
                            className="text-btn"
                            onClick={() => setSelected(report)}
                          >
                            <Eye size={15} />
                            Detail
                          </button>
                        </td>
                      </tr>
                    ))}

                    {!reports.length && (
                      <tr>
                        <td colSpan="6" className="empty">
                          Belum ada laporan masuk.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>

        <footer>
          BERANTAS JUDOL <span>•</span> Panel Administrator
        </footer>
      </main>

      {selected && (
        <ReportDetail
          report={selected}
          onClose={() => setSelected(null)}
          onStatus={onStatus}
          onEvidence={onEvidence}
          busy={busy}
        />
      )}

      {(previewLoading || previewItems.length > 0) && (
        <div
          className="detail-modal evidence-preview-modal"
          style={{ zIndex: 10020 }}
          onClick={closeEvidencePreview}
          role="presentation"
        >
          <section
            className="modal-content evidence-preview-content"
            style={{ width: 'min(960px, 94vw)', maxHeight: '90vh', overflow: 'hidden' }}
            onClick={event => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Pratinjau bukti laporan"
          >
            <div className="modal-head">
              <div>
                <h2>Pratinjau Bukti Laporan</h2>
                <p className="muted">
                  {previewLoading ? 'Memuat bukti laporan...' : `Bukti ${previewIndex + 1} dari ${previewItems.length}`}
                </p>
              </div>
              <button className="btn secondary" type="button" onClick={closeEvidencePreview} aria-label="Tutup pratinjau">
                <X size={18} />
              </button>
            </div>

            {previewLoading ? (
              <div className="center-screen" style={{ minHeight: 260 }}>
                <div className="spinner" />
                <p>Memuat bukti laporan...</p>
              </div>
            ) : previewItems[previewIndex]?.type === 'pdf' ? (
              <iframe
                title={`Bukti laporan PDF ${previewIndex + 1}`}
                src={previewItems[previewIndex].url}
                style={{ width: '100%', height: '65vh', border: 0, borderRadius: 10, background: '#fff' }}
              />
            ) : (
              <div style={{ minHeight: 220, maxHeight: '65vh', overflow: 'auto', display: 'grid', placeItems: 'center', padding: 12 }}>
                <img
                  src={previewItems[previewIndex]?.url}
                  alt={`Bukti laporan ${previewIndex + 1}`}
                  style={{ display: 'block', maxWidth: '100%', maxHeight: '63vh', objectFit: 'contain', borderRadius: 10 }}
                />
              </div>
            )}

            {!previewLoading && previewItems.length > 1 && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 14 }}>
                <button
                  className="btn secondary"
                  type="button"
                  disabled={previewIndex === 0}
                  onClick={() => setPreviewIndex(index => Math.max(0, index - 1))}
                >
                  Sebelumnya
                </button>
                <span className="muted small">{previewIndex + 1} / {previewItems.length}</span>
                <button
                  className="btn secondary"
                  type="button"
                  disabled={previewIndex === previewItems.length - 1}
                  onClick={() => setPreviewIndex(index => Math.min(previewItems.length - 1, index + 1))}
                >
                  Berikutnya
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
/* =========================================
   PUBLIC REPORT FORM
   ========================================= */

function NewReport({ onSubmit, loading }) {
  const [previews, setPreviews] = useState([]);
  const [fileSize, setFileSize] = useState('');

  function handleFileChange(event) {
    const files = Array.from(event.target.files || []);
    if (files.length > 10) {
      alert('Maksimal 10 file bukti untuk setiap laporan.');
      event.target.value = '';
      setPreviews([]);
      setFileSize('');
      return;
    }

    for (const file of files) {
      if (!ALLOWED_FILES.includes(file.type)) {
        alert(`Format file "${file.name}" tidak didukung. Gunakan JPG, PNG, WEBP, atau PDF.`);
        event.target.value = '';
        setPreviews([]);
        setFileSize('');
        return;
      }
      if (file.size > MAX_FILE_SIZE) {
        alert(`Ukuran file "${file.name}" melebihi 10 MB.`);
        event.target.value = '';
        setPreviews([]);
        setFileSize('');
        return;
      }
    }

    const nextPreviews = files.map(file => ({
      name: file.name,
      type: file.type === 'application/pdf' ? 'pdf' : 'image',
      url: file.type.startsWith('image/') ? URL.createObjectURL(file) : ''
    }));
    setPreviews(nextPreviews);
    const totalSize = files.reduce((sum, file) => sum + file.size, 0);
    setFileSize(`${files.length} file • ${(totalSize / 1024 / 1024).toFixed(2)} MB total`);
  }

  useEffect(() => {
    return () => {
      previews.forEach(item => {
        if (item.url) URL.revokeObjectURL(item.url);
      });
    };
  }, [previews]);

  return (
    <section className="form-panel">
      <div className="panel-head">
        <div>
          <span className="eyebrow">PELAPORAN PUBLIK</span>
          <h2>Buat Laporan</h2>
          <p className="muted">
            Isi informasi berikut dengan benar. Kamu tidak perlu membuat akun.
          </p>
        </div>
        <FileText size={25} />
      </div>

      <form className="report-form" onSubmit={onSubmit}>
        <div className="form-grid">
          <label>
            Kategori laporan
            <select name="category" required defaultValue="">
              <option value="" disabled>Pilih kategori</option>
              {categories.map(category => (
                <option key={category} value={category}>{category}</option>
              ))}
            </select>
          </label>

          <label>
            Tautan situs atau akun terkait
            <input name="report_url" type="text" placeholder="https:// atau nama akun" />
          </label>

          <label>
            Nomor telepon terkait
            <input name="phone_number" type="tel" placeholder="Nomor pihak yang dilaporkan (jika ada)" />
          </label>

          <label>
            Nomor telepon pelapor
            <input name="reporter_phone" type="tel" placeholder="Nomor telepon aktif milikmu" required />
            <small className="muted">Nomor ini digunakan untuk memeriksa status laporan.</small>
          </label>

          <label className="full-width">
            Kronologi laporan
            <textarea name="chronology" rows="6" placeholder="Jelaskan kejadian, waktu, dan informasi pendukung secara lengkap..." required />
          </label>

          <label className="full-width">
            Bukti pendukung (bisa lebih dari satu)
            <div className="upload">
              <Upload size={22} />
              <span>Pilih beberapa file bukti</span>
              <small>JPG, PNG, WEBP, atau PDF • Maksimal 10 file • Maksimal 10 MB per file.</small>
              <input
                name="evidence"
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.pdf"
                multiple
                onChange={handleFileChange}
              />
            </div>

            {fileSize && <p className="small muted">{fileSize}</p>}

            {previews.length > 0 && (
              <div className="evidence-preview" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 12, marginTop: 12 }}>
                {previews.map((item, index) => (
                  <div key={`${item.name}-${index}`} className="panel" style={{ padding: 10, minWidth: 0 }}>
                    {item.type === 'pdf' ? (
                      <div style={{ height: 100, display: 'grid', placeItems: 'center' }}><FileText size={32} /></div>
                    ) : (
                      <img src={item.url} alt={`Pratinjau ${item.name}`} style={{ width: '100%', height: 100, objectFit: 'contain', borderRadius: 8 }} />
                    )}
                    <small className="muted" style={{ display: 'block', overflowWrap: 'anywhere', marginTop: 6 }}>{item.name}</small>
                  </div>
                ))}
              </div>
            )}
          </label>
        </div>

        <div className="notice" style={{ marginTop: 20 }}>
          <ShieldCheck size={18} />
          <span>Simpan nomor tiket yang akan diberikan setelah laporan berhasil dikirim. Jangan membagikan nomor telepon pelapor kepada pihak lain.</span>
        </div>

        <div className="form-actions">
          <button className="btn primary" type="submit" disabled={loading}>
            {loading ? 'Mengirim laporan...' : 'Kirim Laporan'}
          </button>
        </div>
      </form>
    </section>
  );
}

/* =========================================
   PUBLIC STATUS CHECK
   ========================================= */

function StatusLookup({ onSubmit, loading, result, checked }) {
  return (
    <section className="form-panel status-lookup">
      <div className="panel-head">
        <div>
          <span className="eyebrow">PELACAKAN LAPORAN</span>
          <h2>Cek Status Laporan</h2>
          <p className="muted">
            Masukkan nomor tiket dan nomor telepon yang digunakan saat
            mengirim laporan.
          </p>
        </div>
        <Search size={25} />
      </div>

      <form className="report-form" onSubmit={onSubmit}>
        <div className="form-grid">
          <label className="full-width">
            Nomor tiket laporan
            <input
              name="ticket_number"
              placeholder="Contoh: BJ-2026-XXXXXXXX"
              required
            />
          </label>

          <label className="full-width">
            Nomor telepon pelapor
            <input
              name="reporter_phone"
              type="tel"
              placeholder="Masukkan nomor telepon yang digunakan saat melapor"
              required
            />
          </label>
        </div>

        <div className="form-actions">
          <button className="btn primary" disabled={loading}>
            {loading ? 'Memeriksa...' : 'Periksa Status'}
          </button>
        </div>
      </form>

      {checked && result && (
        <div className="status-result">
          <div className="result-head">
            <div>
              <span className="eyebrow">HASIL PELACAKAN</span>
              <h3>{result.ticket_number}</h3>
            </div>
            <StatusPill status={result.status} />
          </div>

          <div className="detail-grid">
            <div>
              <span className="muted small">Kategori</span>
              <strong>{result.category || '-'}</strong>
            </div>
            <div>
              <span className="muted small">Tanggal laporan</span>
              <strong>{dateText(result.created_at)}</strong>
            </div>
            <div className="full-width">
              <span className="muted small">Status saat ini</span>
              <strong>{STATUS[result.status]?.label || 'Menunggu'}</strong>
            </div>
            {result.rejection_reason && (
              <div className="full-width">
                <span className="muted small">Alasan penolakan</span>
                <p>{result.rejection_reason}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/* =========================================
   STATISTICS
   ========================================= */

function Stat({ title, value, icon }) {
  return (
    <div className="stat-card">
      <div className="stat-info">
        <span className="muted">{title}</span>
        <strong>{value}</strong>
      </div>
      {icon}
    </div>
  );
}
/* =========================================
   REPORT DETAIL
   ========================================= */

function ReportDetail({
  report,
  onClose,
  onStatus,
  onEvidence,
  busy
}) {
  if (!report) return null;

  return (
    <div className="detail-modal">
      <div className="modal-content">
        <div className="modal-head">
          <div>
            <h2>Detail Laporan</h2>
            <p className="muted">
              Nomor tiket: {report.ticket_number}
            </p>
          </div>

          <button
            className="btn secondary"
            type="button"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="detail-grid">
          <div>
            <span className="muted small">Kategori</span>
            <strong>{report.category || '-'}</strong>
          </div>

          <div>
            <span className="muted small">Status</span>
            <strong><StatusPill status={report.status} /></strong>
          </div>

          <div>
            <span className="muted small">Tanggal laporan</span>
            <strong>{dateText(report.created_at)}</strong>
          </div>

          <div>
            <span className="muted small">Nomor telepon terkait</span>
            <strong>{report.phone_number || '-'}</strong>
          </div>

          <div className="full-width">
            <span className="muted small">Tautan terkait</span>
            <p>{report.report_url || '-'}</p>
          </div>

          <div className="full-width">
            <span className="muted small">Kronologi</span>
            <p className="report-chronology">
              {report.chronology || '-'}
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
                className="btn secondary evidence-btn"
                type="button"
                onClick={() => onEvidence(report.evidence_url)}
              >
                <Eye size={17} />
                Lihat {(() => { try { const parsed = JSON.parse(report.evidence_url); return Array.isArray(parsed) ? `${parsed.length} Bukti` : 'Bukti'; } catch { return 'Bukti'; } })()}
              </button>
            </div>
          )}
        </div>

        <div className="admin-actions">
          <h3>Kelola Status Laporan</h3>
          <p className="muted small">
            Pilih status terbaru untuk laporan ini.
          </p>

          <div className="status-actions">
            {['menunggu', 'diproses', 'selesai', 'ditolak'].map(status => (
              <button
                key={status}
                type="button"
                className={`btn ${
                  report.status === status ? 'primary' : 'secondary'
                }`}
                disabled={busy || report.status === status}
                onClick={() => onStatus(report, status)}
              >
                {STATUS[status].label}
              </button>
            ))}
          </div>
        </div>

        <div className="form-actions">
          <button
            className="btn secondary"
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

/* =========================================
   HELP PAGE
   ========================================= */

function HelpPage() {
  const [location, setLocation] = useState('');

  const services = [
    {
      name: 'Rumah Sakit Jiwa',
      description: 'Cari rumah sakit khusus layanan kesehatan jiwa.',
      query: 'Rumah Sakit Jiwa'
    },
    {
      name: 'Psikolog',
      description: 'Cari psikolog untuk konsultasi dan pendampingan.',
      query: 'Psikolog'
    },
    {
      name: 'Psikiater',
      description: 'Cari dokter spesialis kejiwaan.',
      query: 'Dokter Psikiater'
    },
    {
      name: 'Klinik Kesehatan Jiwa',
      description: 'Cari klinik yang menyediakan layanan kesehatan jiwa.',
      query: 'Klinik Kesehatan Jiwa'
    },
    {
      name: 'Puskesmas',
      description: 'Cari puskesmas dengan layanan kesehatan jiwa.',
      query: 'Puskesmas Layanan Kesehatan Jiwa'
    },
    {
      name: 'Pusat Rehabilitasi',
      description: 'Cari layanan rehabilitasi dan pendampingan.',
      query: 'Pusat Rehabilitasi Kesehatan Mental'
    },
    {
      name: 'Konseling Kesehatan Mental',
      description: 'Cari layanan konseling dan pendampingan psikologis.',
      query: 'Konseling Kesehatan Mental'
    },
    {
      name: 'Rehabilitasi Kecanduan Judi Online',
      description: 'Cari layanan pendampingan terkait kecanduan judi online.',
      query: 'Rehabilitasi Kecanduan Judi Online'
    }
  ];

  function mapsUrl(query, directions = false) {
    const searchText = [query, location.trim()].filter(Boolean).join(' ');
    const encoded = encodeURIComponent(searchText);

    return directions
      ? `https://www.google.com/maps/dir/?api=1&destination=${encoded}`
      : `https://www.google.com/maps/search/?api=1&query=${encoded}`;
  }

  return (
    <section style={{ maxWidth: 1100, margin: '0 auto' }}>
      <div className="panel" style={{ padding: 25, marginBottom: 22 }}>
        <span className="eyebrow">RUANG BANTUAN</span>
        <h2 style={{ marginTop: 10 }}>
          Kamu Tidak Harus Menghadapi Ini Sendirian
        </h2>
        <p className="muted">
          Temukan layanan kesehatan jiwa dan pendampingan profesional
          untuk membantu pemulihan dari dampak judi online.
        </p>

        <label
          htmlFor="help-location"
          style={{ display: 'block', marginTop: 20, marginBottom: 8 }}
        >
          Masukkan kota atau daerah pencarian
        </label>

        <div className="searchbox" style={{ maxWidth: 550 }}>
          <MapPin size={18} />
          <input
            id="help-location"
            value={location}
            onChange={e => setLocation(e.target.value)}
            placeholder="Contoh: Yogyakarta, Sleman, Jakarta..."
          />
        </div>
      </div>

      <div className="help-grid">
        {services.map(service => (
          <article key={service.name} className="panel help-card">
            <div className="feature-icon"><MapPin size={22} /></div>
            <h3>{service.name}</h3>
            <p className="muted small">{service.description}</p>

            <a
              className="btn primary full"
              href={mapsUrl(service.query)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Search size={16} />
              Cari Lokasi
            </a>

            <a
              className="btn secondary full"
              href={mapsUrl(service.query, true)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Navigation size={16} />
              Petunjuk Arah
            </a>
          </article>
        ))}
      </div>

      <div className="notice" style={{ marginTop: 22 }}>
        <AlertCircle size={18} />
        <span>
          Hasil pencarian berasal dari Google Maps. Periksa kembali alamat,
          nomor kontak, dan ketersediaan layanan sebelum berkunjung.
        </span>
      </div>

      <div className="panel" style={{ padding: 22, marginTop: 24 }}>
        <span className="eyebrow">ASISTEN DIGITAL</span>
        <h2 style={{ marginTop: 8 }}>Chatbot AI BERANTAS JUDOL</h2>
        <p className="muted">
          Tanyakan seputar dampak judi online, tanda kecanduan,
          langkah pemulihan, atau cara mendapatkan bantuan.
        </p>
        <ChatWidget standalone />
      </div>
    </section>
  );
}

/* =========================================
   CHATBOT
   API CHAT TETAP MENGGUNAKAN /api/chat
   ========================================= */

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
          data.error || data.message ||
          `Permintaan gagal (${response.status}).`
        );
      }

      const answer =
        data.reply ||
        data.response ||
        data.answer ||
        data.text ||
        data.candidates?.[0]?.content?.parts
          ?.map(part => part.text || '')
          .join('\n');

      if (!answer) {
        throw new Error('Jawaban AI kosong. Coba lagi.');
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
    utterance.pitch = 0.95;

    const voices = window.speechSynthesis.getVoices();
    const indo = voices.filter(v =>
      v.lang && v.lang.toLowerCase().startsWith('id')
    );

    utterance.voice = indo[0] || null;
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
            <div className="bj-chat-avatar"><Bot size={19} /></div>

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
            {messages.map((item, index) => (
              <div className={`bj-chat-row ${item.role}`} key={index}>
                <div className="bj-chat-bubble">
                  {item.content}

                  {item.role === 'assistant' && (
                    <button
                      className="bj-chat-read"
                      onClick={() => readAloud(item.content)}
                      title="Bacakan jawaban"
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
          onClick={() => setOpen(value => !value)}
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

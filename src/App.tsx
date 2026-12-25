import { Link, Route, Routes } from "react-router-dom";
import { RequireAuth, useAuth } from "./auth";
import { supabase } from "./lib/supabase";
import { useConfig } from "./lib/config";
import Home from "./pages/Home";
import AuthPage from "./pages/Auth";
import Checkout from "./pages/Checkout";
import Invoices from "./pages/Invoices";
import Materi from "./pages/Materi";
import Kuis from "./pages/Kuis";
import Kerjakan from "./pages/Kerjakan";
import Admin from "./pages/Admin";
import Akademik from "./pages/Akademik";
import TransferManual from "./pages/TransferManual";
import Kuitansi from "./pages/Kuitansi";
import { Faq, Jadwal, Kontak, Privasi, Syarat, Testimoni, Tutor } from "./pages/Publik";

export default function App() {
  const { session, role } = useAuth();
  const cfg = useConfig();
  return (
    <>
      <header>
        <Link to="/">{cfg.nama}</Link>
        <nav>
          {session ? (
            <>
              <Link to="/materi">Materi</Link>
              <Link to="/kuis">Kuis</Link>
              <Link to="/akademik">Nilai</Link>
              <Link to="/tagihan">Tagihan</Link>
              {(role === "admin" || role === "tutor") && <Link to="/admin">Admin</Link>}
              <button onClick={() => supabase.auth.signOut()}>Keluar</button>
            </>
          ) : (
            <>
              <Link to="/masuk">Masuk</Link>
              <Link to="/daftar">Daftar</Link>
            </>
          )}
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/masuk" element={<AuthPage mode="masuk" />} />
          <Route path="/daftar" element={<AuthPage mode="daftar" />} />
          <Route path="/pendaftaran/:programId" element={<RequireAuth><Checkout /></RequireAuth>} />
          <Route path="/tagihan" element={<RequireAuth><Invoices /></RequireAuth>} />
          <Route path="/materi" element={<RequireAuth><Materi /></RequireAuth>} />
          <Route path="/kuis" element={<RequireAuth><Kuis /></RequireAuth>} />
          <Route path="/kuis/:quizId" element={<RequireAuth><Kerjakan /></RequireAuth>} />
          <Route path="/admin" element={<RequireAuth roles={["admin", "tutor"]}><Admin /></RequireAuth>} />
          <Route path="/akademik" element={<RequireAuth><Akademik /></RequireAuth>} />
          <Route path="/transfer/:programId" element={<RequireAuth><TransferManual /></RequireAuth>} />
          <Route path="/kuitansi/:invoiceId" element={<RequireAuth><Kuitansi /></RequireAuth>} />
          <Route path="/jadwal" element={<Jadwal />} />
          <Route path="/tutor" element={<Tutor />} />
          <Route path="/faq" element={<Faq />} />
          <Route path="/testimoni" element={<Testimoni />} />
          <Route path="/kontak" element={<Kontak />} />
          <Route path="/privasi" element={<Privasi />} />
          <Route path="/syarat" element={<Syarat />} />
          <Route path="*" element={<h1>404 - Halaman tidak ditemukan</h1>} />
        </Routes>
      </main>
      <footer>
        {[["jadwal", "Jadwal"], ["tutor", "Tutor"], ["faq", "FAQ"], ["testimoni", "Testimoni"], ["kontak", "Kontak"], ["privasi", "Privasi"], ["syarat", "Syarat"]].map(([p, l]) => <Link key={p} to={"/" + p}>{l}</Link>)}
      </footer>
      {cfg.whatsapp && <a className="wa" href={`https://wa.me/${cfg.whatsapp}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
    </>
  );
}

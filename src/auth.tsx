import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";

type Ctx = { session: Session | null; role: string | null; loading: boolean };
const AuthCtx = createContext<Ctx>({ session: null, role: null, loading: true });
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!session) { setRole(null); return; }
    supabase.from("profiles").select("role").eq("id", session.user.id).maybeSingle()
      .then(({ data }) => setRole(data?.role ?? null));
  }, [session?.user.id]);
  return <AuthCtx.Provider value={{ session, role, loading }}>{children}</AuthCtx.Provider>;
}

// `roles` hanya untuk tampilan; keamanan sebenarnya ada di RLS dan RPC server.
export function RequireAuth({ children, roles }: { children: ReactNode; roles?: string[] }) {
  const { session, role, loading } = useAuth();
  const loc = useLocation();
  if (loading || (session && roles && role === null)) return <p>Memuat…</p>;
  if (!session) return <Navigate to="/masuk" state={{ from: loc.pathname }} replace />;
  if (roles && !roles.includes(role!)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

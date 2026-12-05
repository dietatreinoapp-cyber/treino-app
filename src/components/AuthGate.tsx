import { useEffect, useRef, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { BrandSignature } from "@/components/BrandSignature";
import { Button } from "@/components/ui/button";

export function AuthGate({ children }: { children: (user: User) => ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [blocked,setBlocked] = useState(false);
  const [allowedUser,setAllowedUser]=useState("");
  const [ssoState, setSsoState] = useState<"idle" | "pending" | "error">("idle");
  const bootstrap = useRef<Promise<void> | null>(null);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setUser(s?.user ?? null));
    if (!bootstrap.current) {
      bootstrap.current = (async () => {
        const hash = new URLSearchParams(window.location.hash.slice(1));
        if (hash.has("sso")) {
          const token = hash.get("sso") ?? "";
          // Remove the bearer immediately, before any network request.
          window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
          setSsoState("pending");
          setAllowedUser("");
          try {
            const response = await fetch("/api/public/nutrition-sso", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ token }), signal: AbortSignal.timeout(15000),
            });
            if (!response.ok) throw new Error("SSO denied");
            const payload: unknown = await response.json();
            if (!payload || typeof payload !== "object" || !("hashed_token" in payload) || typeof payload.hashed_token !== "string") throw new Error("SSO denied");
            const result = await supabase.auth.verifyOtp({ token_hash: payload.hashed_token, type: "magiclink" });
            if (result.error || !result.data.user || !result.data.session) throw new Error("SSO denied");
            setUser(result.data.user);
            setSsoState("idle");
          } catch { setSsoState("error"); }
        } else {
          const result = await supabase.auth.getUser();
          setUser(result.data.user ?? null);
        }
      })();
    }
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if(!user || ssoState!=="idle")return;
    let cancelled=false;
    const check=async () => {
      const result=await supabase.rpc("student_login_allowed");
      if(cancelled)return;
      // Só desloga quando o banco confirma o bloqueio; erros de rede/transitórios mantêm a sessão.
      if(!result.error && result.data === false){setAllowedUser("");setBlocked(true);await supabase.auth.signOut();}
      else if(!result.error && result.data === true){setAllowedUser(user.id);setBlocked(false);}
    };
    void check();const timer=setInterval(check,15000);window.addEventListener("focus",check);
    return () => {cancelled=true;clearInterval(timer);window.removeEventListener("focus",check);};
  },[user?.id,ssoState]);
  if (ssoState === "error") return <div className="flex min-h-screen items-center justify-center px-6"><p role="alert" className="text-center text-foreground">Você ainda não tem cadastro no app de treino. Fale com seu treinador.</p></div>;
  if (ssoState === "pending") return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Abrindo seu treino…</div>;
  if (user === undefined) return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Carregando…</div>;
  if (!user) return <Login blocked={blocked}/>;
  if(allowedUser!==user.id)return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Verificando acesso…</div>;
  return <>{children(user)}</>;
}

function Login({blocked}:{blocked:boolean}) {
  const [msg, setMsg] = useState<string | null>(null);
  const google = async () => {
    setMsg(null);
    let framed = false;
    try { framed = window.self !== window.top; } catch { framed = true; }
    // Google refuses to render its sign-in page inside an iframe (403), so break out to a top-level tab.
    const r = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin, skipBrowserRedirect: framed },
    });
    if (r.error) { setMsg("Não foi possível entrar com Google."); return; }
    if (framed && r.data?.url) {
      const opened = window.open(r.data.url, "_blank", "noopener");
      if (!opened) setMsg("Permita pop-ups ou abra o app em uma nova aba para entrar com Google.");
    }
  };

  return (
    <div className="login-screen flex min-h-screen items-center justify-center px-6 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-10"><BrandSignature /></div>
        <p className="login-heading text-xs uppercase tracking-normal text-muted-foreground">Diário de musculação</p>
        <h1 className="font-display mt-2 text-4xl leading-tight">FICHA DE TREINO</h1>
        {blocked && <p role="alert" className="mt-3 text-sm text-accent">Acesso bloqueado ou indisponível. Fale com seu treinador.</p>}
        <p className="mt-3 text-sm text-muted-foreground">Entre para acessar seus treinos em qualquer aparelho.</p>
        <Button variant="workout" size="content" onClick={google} className="mt-8 w-full rounded-lg border border-border bg-background py-3 font-semibold text-foreground hover:bg-secondary">Continuar com Google</Button>
        {msg && <p role="alert" className="mt-3 text-sm text-accent">{msg}</p>}
      </div>
    </div>
  );
}

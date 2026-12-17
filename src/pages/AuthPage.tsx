import { FormEvent, useState } from "react";
import {
  ArrowRight,
  CalendarCheck,
  CalendarDays,
  ClipboardList,
  Eye,
  EyeOff,
  LayoutDashboard,
  Lock,
  Mail,
  Settings,
  Sparkles,
  TrendingUp,
  UserRound,
  Users,
  UsersRound,
  Wallet
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

type Props = {
  mode: "login" | "register";
};

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function AuthPage({ mode }: Props) {
  const navigate = useNavigate();
  const { login, register } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const isLogin = mode === "login";

  const validate = () => {
    if (!isLogin && !name.trim()) return "Informe seu nome completo.";
    if (!email.trim()) return "Informe seu e-mail.";
    if (!isValidEmail(email.trim())) return "Informe um e-mail válido.";
    if (!password) return "Informe sua senha.";
    if (password.length < 6) return "A senha deve ter pelo menos 6 caracteres.";
    if (!isLogin && password !== confirmPassword) return "As senhas não conferem.";
    return null;
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validationError = validate();
    if (validationError) {
      setFeedback({ type: "error", message: validationError });
      return;
    }

    setIsSubmitting(true);
    setFeedback(null);

    try {
      const result = isLogin
        ? await login(email.trim(), password)
        : await register(name.trim(), email.trim(), password);

      if (!result.ok) {
        setFeedback({ type: "error", message: result.message ?? "Não foi possível concluir a operação." });
        return;
      }

      if (!isLogin) setFeedback({ type: "success", message: result.message ?? "Cadastro realizado com sucesso." });
      navigate("/", { replace: true });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-card" aria-label={isLogin ? "Login" : "Cadastro"}>
        <aside className="auth-brand-panel">
          <img src="/stetic-soft-logo.png" alt="SteticSoft" className="auth-logo" />
          <div className="auth-brand-copy">
            <h1>
              Gestão inteligente para sua <span className="auth-highlight">clínica</span>
            </h1>
            <p>Organize agendamentos, pacientes, procedimentos, profissionais e muito mais em um só lugar.</p>
          </div>
          <div className="auth-showcase" aria-hidden="true">
            <div className="auth-laptop-screen">
              <div className="auth-dash">
                <div className="auth-dash-sidebar">
                  <span className="is-active"><LayoutDashboard size={12} /></span>
                  <span><CalendarDays size={12} /></span>
                  <span><Users size={12} /></span>
                  <span><ClipboardList size={12} /></span>
                  <span><Wallet size={12} /></span>
                  <span><Settings size={12} /></span>
                </div>
                <div className="auth-dash-main">
                  <div className="auth-dash-top">
                    <i />
                    <b />
                  </div>
                  <div className="auth-dash-tiles">
                    <div><CalendarDays size={13} /><i /></div>
                    <div><Users size={13} /><i /></div>
                    <div><Sparkles size={13} /><i /></div>
                  </div>
                  <div className="auth-dash-chart">
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                  </div>
                </div>
              </div>
            </div>
            <div className="auth-laptop-base" />
            <div className="auth-float auth-float-top">
              <span><CalendarCheck size={16} /></span>
              <div><i /><i /></div>
            </div>
            <div className="auth-float auth-float-bottom">
              <span><TrendingUp size={16} /></span>
              <div><i /><i /></div>
            </div>
          </div>
        </aside>

        <div className="auth-form-panel">
          <div className="auth-form-header">
            <h2>{isLogin ? "Entrar no SteticSoft" : "Criar conta"}</h2>
            <p>
              {isLogin
                ? "Acesse sua conta para gerenciar sua clínica."
                : "Cadastre-se para começar a usar o SteticSoft."}
            </p>
          </div>

          <form className="auth-form" onSubmit={submit}>
            {!isLogin ? (
              <label>
                <span>Nome completo</span>
                <div className="auth-input-shell">
                  <UserRound aria-hidden="true" size={20} />
                  <input
                    autoComplete="name"
                    disabled={isSubmitting}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Seu nome completo"
                  />
                </div>
              </label>
            ) : null}

            <label>
              <span>E-mail</span>
              <div className="auth-input-shell">
                <Mail aria-hidden="true" size={20} />
                <input
                  autoComplete="email"
                  disabled={isSubmitting}
                  inputMode="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="seu@email.com"
                />
              </div>
            </label>

            <label>
              <span>Senha</span>
              <div className="auth-input-shell">
                <Lock aria-hidden="true" size={20} />
                <input
                  autoComplete={isLogin ? "current-password" : "new-password"}
                  disabled={isSubmitting}
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Sua senha"
                />
                <button
                  className="auth-password-toggle"
                  type="button"
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((current) => !current)}
                >
                  {showPassword ? <EyeOff aria-hidden="true" size={20} /> : <Eye aria-hidden="true" size={20} />}
                </button>
              </div>
            </label>

            {!isLogin ? (
              <label>
                <span>Confirmar senha</span>
                <div className="auth-input-shell">
                  <Lock aria-hidden="true" size={20} />
                  <input
                    autoComplete="new-password"
                    disabled={isSubmitting}
                    type="password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    placeholder="Confirme sua senha"
                  />
                </div>
              </label>
            ) : null}

            {feedback ? <div className={`auth-feedback auth-feedback-${feedback.type}`}>{feedback.message}</div> : null}

            <button className="auth-submit" type="submit" disabled={isSubmitting}>
              {isSubmitting ? (isLogin ? "Entrando..." : "Criando conta...") : isLogin ? "Entrar" : "Criar conta"}
              {!isSubmitting ? <ArrowRight aria-hidden="true" size={20} /> : null}
            </button>
            {isLogin ? <p className="auth-switch"><Link to="/esqueci-senha">Esqueci minha senha</Link></p> : null}
          </form>

          {isLogin ? (
            <div className="auth-access-note">
              <span><UsersRound aria-hidden="true" size={20} /></span>
              <p>Ainda não tem acesso? Solicite ao administrador da clínica.</p>
            </div>
          ) : null}
        </div>
      </section>
      <footer className="auth-footer">© 2026 SteticSoft. Todos os direitos reservados.</footer>
    </main>
  );
}

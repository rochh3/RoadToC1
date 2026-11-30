import { useEffect, useState } from "react";
import { NavLink, Outlet, Link, useLocation } from "react-router";
import type { ChannelStatus } from "@roadtoc1/shared";
import { useQuery } from "../lib/api.ts";
import { useTheme } from "../lib/theme.ts";
import { Icon } from "./Icon.tsx";

export function Wordmark() {
  return (
    <Link to="/" className="wordmark" aria-label="RoadToC1 — home">
      <span className="wordmark-mark" aria-hidden>
        R
      </span>
      <span className="wordmark-text">
        RoadTo<span className="wordmark-level">C1</span>
      </span>
    </Link>
  );
}

export function TutorStatus() {
  const { data } = useQuery<ChannelStatus>("/channel/status", 5000);
  const on = !!data?.connected;
  return (
    <Link
      to="/import"
      className={`status ${on ? "status-on" : "status-off"}`}
      title={on ? "Claude Code is connected to RoadToC1" : "Start Claude Code with: npm run claude"}
    >
      <span className="status-dot" aria-hidden />
      Tutor {on ? "online" : "offline"}
    </Link>
  );
}

export function Layout() {
  const { theme, toggle } = useTheme();
  return (
    <div className="shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Wordmark />
          <nav className="nav" aria-label="Main">
            <NavLink to="/" end className="nav-link">
              Practice
            </NavLink>
            <NavLink to="/review" className="nav-link">
              Review
            </NavLink>
            <NavLink to="/vocab" className="nav-link">
              Vocabulary
            </NavLink>
            <NavLink to="/mock" className="nav-link">
              Mock exam
            </NavLink>
            <NavLink to="/progress" className="nav-link">
              Progress
            </NavLink>
            <NavLink to="/score" className="nav-link">
              Score
            </NavLink>
            <NavLink to="/notes" className="nav-link">
              Notes
            </NavLink>
            <NavLink to="/import" className="nav-link">
              Import
            </NavLink>
          </nav>
          <div className="topbar-tools">
            <TutorStatus />
            <button className="btn btn-ghost icon-btn" onClick={toggle} aria-label="Toggle dark mode">
              <Icon name={theme === "dark" ? "sun" : "moon"} />
            </button>
          </div>
        </div>
      </header>
      <main className="page">
        <Outlet />
      </main>
      <TabBar />
      <footer className="colophon">
        <span>RoadToC1</span>
        <span className="muted">Practice material for the C1 Advanced level. Runs locally on this computer.</span>
        <Link to="/phone" className="colophon-link">
          Use it on your phone
        </Link>
      </footer>
    </div>
  );
}

const MORE = [
  { to: "/mock", label: "Mock exam", icon: "clock" },
  { to: "/progress", label: "Progress", icon: "chart" },
  { to: "/score", label: "Score", icon: "gauge" },
  { to: "/import", label: "Import", icon: "upload" },
  { to: "/phone", label: "Use on phone", icon: "phone" },
] as const;

/** Móvil: barra inferior con lo principal y «More» para el resto. */
function TabBar() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const { theme, toggle } = useTheme();
  const { data } = useQuery<ChannelStatus>("/channel/status", 15000);
  useEffect(() => setOpen(false), [pathname]);
  const moreActive = MORE.some((m) => pathname.startsWith(m.to));

  return (
    <>
      {open && <div className="sheet-backdrop" onClick={() => setOpen(false)} aria-hidden />}
      {open && (
        <div className="sheet" role="dialog" aria-label="More">
          {MORE.map((m) => (
            <NavLink key={m.to} to={m.to} className="sheet-link">
              <Icon name={m.icon} size={20} /> {m.label}
            </NavLink>
          ))}
          <button className="sheet-link" onClick={toggle}>
            <Icon name={theme === "dark" ? "sun" : "moon"} size={20} /> {theme === "dark" ? "Light mode" : "Dark mode"}
          </button>
          <p className={`sheet-status ${data?.connected ? "status-on" : "status-off"}`}>
            <span className="status-dot" aria-hidden /> Tutor {data?.connected ? "online" : "offline"}
          </p>
        </div>
      )}
      <nav className="tabbar" aria-label="Main">
        <NavLink to="/" end className={({ isActive }) => `tab ${isActive || pathname.startsWith("/part/") ? "active" : ""}`}>
          <Icon name="book" size={20} />
          <span>Practice</span>
        </NavLink>
        <NavLink to="/review" className={({ isActive }) => `tab ${isActive || pathname.startsWith("/drill/") ? "active" : ""}`}>
          <Icon name="repeat" size={20} />
          <span>Review</span>
        </NavLink>
        <NavLink to="/vocab" className="tab">
          <Icon name="cards" size={20} />
          <span>Vocab</span>
        </NavLink>
        <NavLink to="/notes" className="tab">
          <Icon name="file" size={20} />
          <span>Notes</span>
        </NavLink>
        <button className={`tab ${moreActive || open ? "active" : ""}`} onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          <Icon name={open ? "close" : "menu"} size={20} />
          <span>More</span>
        </button>
      </nav>
    </>
  );
}

import { useState, useEffect, useRef, useCallback } from "react";
import { api, connectEvents, getToken, getStoredUser, storeSession, clearSession } from "./api.js";

const FONT_LINK = document.createElement("link");
FONT_LINK.rel = "stylesheet";
FONT_LINK.href = "https://fonts.googleapis.com/css2?family=Space+Mono:wght@400;700&family=DM+Sans:wght@300;400;500;600;700&display=swap";
document.head.appendChild(FONT_LINK);

const css = `
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  :root {
    --bg:#050F0A; --surface:#0A1A10; --panel:#0F2418; --border:#163320;
    --muted:#5E6661; --text:#F1F3F2; --dim:#A7ADA9; --accent:#10B981; --tx-accent:#FFFFFF;
    --bright:#34D399; --green2:#6EE7B7; --red:#F87171; --orange:#FB923C;
    --yellow:#FCD34D; --teal:#2DD4BF; --lime:#A3E635;
    --font-mono:'Space Mono',monospace; --font-body:'DM Sans',sans-serif;
  }
  /* ── LIGHT THEME — background goes light, every text token darkened for contrast ── */
  body[data-theme="light"] {
    --bg:#F6FAF7; --surface:#FFFFFF; --panel:#EEF4F0; --border:#D3E2D8;
    --muted:#9A9A9A; --text:#000000; --dim:#3D3D3D; --accent:#059669; --tx-accent:#000000;
    --bright:#047857; --green2:#0D9488; --red:#DC2626; --orange:#C2410C;
    --yellow:#A16207; --teal:#0F766E; --lime:#4D7C0F;
  }
  html,body,#root { height:100%; background:var(--bg); color:var(--text); font-family:var(--font-body); transition:background .2s ease,color .2s ease; }
  ::-webkit-scrollbar { width:4px; }
  ::-webkit-scrollbar-thumb { background:var(--muted); border-radius:4px; }

  @keyframes pulse    { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:.25;transform:scale(1.5)} }
  @keyframes glow     { 0%,100%{box-shadow:0 0 0 0 rgba(16,185,129,.6)} 50%{box-shadow:0 0 0 10px rgba(16,185,129,0)} }
  @keyframes redGlow  { 0%,100%{box-shadow:0 0 0 0 rgba(248,113,113,.6)} 50%{box-shadow:0 0 0 10px rgba(248,113,113,0)} }
  @keyframes slideDown{ from{transform:translateY(-110%);opacity:0} to{transform:none;opacity:1} }
  @keyframes fadeIn   { from{opacity:0;transform:translateX(-6px)} to{opacity:1;transform:none} }
  @keyframes fadeUp   { from{opacity:0;transform:translateY(20px)} to{opacity:1;transform:none} }
  @keyframes shake    { 0%,100%{transform:translateX(0)} 25%{transform:translateX(-4px)} 75%{transform:translateX(4px)} }
  @keyframes flash    { 0%,100%{opacity:1} 50%{opacity:.2} }
  @keyframes spin     { to{transform:rotate(360deg)} }
  @keyframes scanline { 0%{transform:translateY(-100%)} 100%{transform:translateY(400%)} }

  /* ─── LANDING ── */
  .landing { min-height:100vh; display:flex; flex-direction:column; background:var(--bg); overflow-x:hidden; position:relative; }
  .land-bg { position:fixed; inset:0; pointer-events:none; z-index:0;
    background: radial-gradient(ellipse 60% 50% at 20% 20%, rgba(16,185,129,.07) 0%, transparent 70%),
                radial-gradient(ellipse 40% 60% at 80% 70%, rgba(45,212,191,.05) 0%, transparent 70%); }
  .grid-ov { position:fixed; inset:0; pointer-events:none; z-index:0;
    background-image: linear-gradient(rgba(16,185,129,.04) 1px,transparent 1px),
                      linear-gradient(90deg,rgba(16,185,129,.04) 1px,transparent 1px);
    background-size:40px 40px; }
  .scan-bar { position:fixed; left:0; right:0; height:3px;
    background:linear-gradient(90deg,transparent,rgba(16,185,129,.3),transparent);
    animation:scanline 6s linear infinite; pointer-events:none; z-index:1; }
  .land-nav { position:relative; z-index:10; display:flex; align-items:center; justify-content:space-between;
    padding:20px 40px; border-bottom:1px solid rgba(22,51,32,.6);
    background:rgba(5,15,10,.8); backdrop-filter:blur(10px); }
  body[data-theme="light"] .land-nav { background:rgba(255,255,255,.85); }
  .land-brand { font-family:var(--font-mono); font-size:16px; font-weight:700; color:var(--tx-accent);
    letter-spacing:4px; display:flex; align-items:center; gap:10px; }
  .land-btns { display:flex; gap:8px; align-items:center; }
  .lbtn { padding:9px 20px; border-radius:8px; font-size:14px; font-weight:600;
    cursor:pointer; transition:all .2s; font-family:var(--font-body); border:1px solid; }
  .lbtn-ghost { background:transparent; border-color:var(--border); color:var(--dim); }
  .lbtn-ghost:hover { border-color:var(--accent); color:var(--tx-accent); background:rgba(16,185,129,.05); }
  .lbtn-solid { background:var(--accent); border-color:var(--accent); color:#000; }
  .lbtn-solid:hover { background:var(--bright); }
  .land-hero { position:relative; z-index:5; flex:1; display:flex; flex-direction:column;
    align-items:center; justify-content:center; text-align:center; padding:80px 24px 60px; gap:28px; }
  .eyebrow { display:inline-flex; align-items:center; gap:8px; padding:5px 16px; border-radius:20px;
    background:rgba(16,185,129,.08); border:1px solid rgba(16,185,129,.2);
    font-family:var(--font-mono); font-size:11px; letter-spacing:2.5px;
    color:var(--tx-accent); text-transform:uppercase; animation:fadeUp .6s ease both; }
  .hero-title { font-size:clamp(42px,8vw,80px); font-weight:700; line-height:1.05;
    letter-spacing:-2px; color:var(--text); animation:fadeUp .7s .1s ease both; }
  .hero-title span { color:var(--tx-accent); }
  .hero-sub { font-size:clamp(14px,2.5vw,17px); color:var(--dim); max-width:520px;
    line-height:1.7; animation:fadeUp .7s .2s ease both; }
  .hero-cta { display:flex; gap:12px; flex-wrap:wrap; justify-content:center; animation:fadeUp .7s .3s ease both; }
  .cta-p { padding:14px 32px; border-radius:9px; font-size:15px; font-weight:700;
    background:var(--accent); border:none; color:#000; cursor:pointer; transition:all .2s;
    font-family:var(--font-body); box-shadow:0 0 30px rgba(16,185,129,.25); }
  .cta-p:hover { background:var(--bright); transform:translateY(-2px); box-shadow:0 0 40px rgba(16,185,129,.4); }
  .hero-device { width:min(480px,90vw); background:var(--surface); border:1px solid var(--border);
    border-radius:16px; padding:20px; box-shadow:0 30px 80px rgba(0,0,0,.5);
    position:relative; overflow:hidden; animation:fadeUp .8s .4s ease both; margin-top:10px; }
  .hero-device::before { content:''; position:absolute; top:0; left:0; right:0; height:1px;
    background:linear-gradient(90deg,transparent,rgba(16,185,129,.5),transparent); }
  .hd-bar  { display:flex; align-items:center; justify-content:space-between; margin-bottom:14px; }
  .hd-ttl  { font-family:var(--font-mono); font-size:10px; letter-spacing:2px; color:var(--dim); }
  .hd-dots { display:flex; gap:5px; }
  .hd-dot  { width:8px; height:8px; border-radius:50%; }
  .hd-stats{ display:grid; grid-template-columns:repeat(3,1fr); gap:8px; margin-bottom:14px; }
  .hd-stat { background:var(--panel); border-radius:8px; padding:10px; border:1px solid var(--border); }
  .hd-sval { font-family:var(--font-mono); font-size:19px; font-weight:700; }
  .hd-slbl { font-size:10px; color:var(--dim); margin-top:3px; }
  .hd-seq  { display:flex; gap:6px; justify-content:center; flex-wrap:wrap; }
  .hd-si   { padding:5px 12px; border-radius:5px; font-size:11px; font-family:var(--font-mono); border:1px solid var(--border); color:var(--dim); }
  .hd-si.a { background:rgba(16,185,129,.15); color:var(--tx-accent); border-color:var(--accent); }
  .hd-si.f { background:rgba(248,113,113,.15); color:var(--red); border-color:var(--red); animation:flash .5s infinite; }
  .land-feats { position:relative; z-index:5; display:grid;
    grid-template-columns:repeat(auto-fit,minmax(240px,1fr));
    gap:16px; padding:40px; max-width:1100px; margin:0 auto 60px; width:100%; }
  .feat { background:var(--surface); border:1px solid var(--border); border-radius:12px;
    padding:24px; transition:all .25s; animation:fadeUp .7s ease both; }
  .feat:hover { border-color:var(--muted); transform:translateY(-3px); background:var(--panel); }
  .feat-icon  { font-size:29px; margin-bottom:12px; display:block; }
  .feat-title { font-size:16px; font-weight:700; margin-bottom:8px; color:var(--text); }
  .feat-desc  { font-size:14px; color:var(--dim); line-height:1.6; }
  .land-foot  { position:relative; z-index:5; border-top:1px solid var(--border); padding:24px 40px;
    display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px;
    background:rgba(5,15,10,.6); font-family:var(--font-mono); font-size:12px; }
  body[data-theme="light"] .land-foot { background:rgba(238,244,240,.6); }
  .land-foot-brand { color:var(--dim); letter-spacing:2px; }
  .land-foot-copy  { color:var(--muted); }
  .land-foot-links { display:flex; gap:16px; }
  .land-menu { display:flex; gap:18px; font-size:14px; }
  .land-menu a, .land-link { color:var(--text); text-decoration:none; }
  .land-menu a:hover, .land-link:hover { text-decoration:underline; }
  .land-link { display:inline-block; margin-top:10px; font-size:14px; }
  .land-brand { text-decoration:none; }
  .land-burger { display:none; background:none; border:1px solid var(--border); border-radius:8px; padding:6px 10px; font-size:16px; color:var(--text); cursor:pointer; }
  .hero-tag { font-size:clamp(16px,2.6vw,21px); font-weight:600; color:var(--text); max-width:640px; margin-top:-12px; }
  .land-a0 { text-decoration:none; display:inline-flex; align-items:center; }
  .hero-shot { width:min(1000px,94vw); border:1px solid var(--border); border-radius:12px; overflow:hidden; background:var(--surface); box-shadow:0 30px 80px rgba(0,0,0,.18); }
  .hs-bar { display:flex; align-items:center; gap:6px; padding:8px 12px; border-bottom:1px solid var(--border); background:var(--panel); }
  .hs-bar span { width:9px; height:9px; border-radius:50%; background:var(--muted); }
  .hs-bar em { margin-left:10px; font-size:12px; color:var(--dim); font-style:normal; font-family:var(--font-mono); }
  .hero-shot img { display:block; width:100%; height:auto; }
  .shot-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(240px,1fr)); gap:14px; }
  .shot-card { text-align:left; background:var(--surface); border:1px solid var(--border); border-radius:10px; padding:0; overflow:hidden; cursor:zoom-in; font:inherit; color:var(--text); }
  .shot-card img { width:100%; height:150px; object-fit:cover; object-position:top left; display:block; border-bottom:1px solid var(--border); }
  .shot-t { display:block; font-weight:700; font-size:14px; padding:10px 12px 2px; }
  .shot-d { display:block; font-size:12.5px; color:var(--dim); padding:0 12px 12px; line-height:1.45; }
  .shot-modal { max-width:min(1200px,96vw); max-height:94vh; overflow:auto; background:var(--surface); border-radius:12px; padding:12px; display:flex; flex-direction:column; gap:10px; align-items:flex-end; }
  .shot-modal img { width:100%; height:auto; border-radius:6px; }
  .shot-cap { align-self:flex-start; font-size:14px; color:var(--text); }
  .demo-wrap { display:flex; flex-direction:column; align-items:flex-start; }
  .demo-video { width:100%; max-width:1000px; border-radius:12px; border:1px solid var(--border); background:#000; }
  .req-table { border:1px solid var(--border); border-radius:12px; overflow:hidden; background:var(--surface); }
  .req-table > div { display:grid; grid-template-columns:240px 1fr; gap:16px; padding:12px 16px; border-bottom:1px solid var(--border); font-size:14px; }
  .req-table > div:last-child { border-bottom:none; }
  .req-table b { color:var(--text); } .req-table span { color:var(--text); }
  .land-steps { margin:10px 0 0 18px; font-size:14px; line-height:1.6; color:var(--text); }
  .land-foot-copy a { color:var(--text); }
  @media (max-width: 1100px) {
    .land-menu { display:none; position:absolute; top:100%; left:0; right:0; flex-direction:column; gap:0; background:var(--surface); border-bottom:1px solid var(--border); }
    .land-menu.open { display:flex; }
    .land-menu a { padding:12px 20px; border-top:1px solid var(--border); }
    .land-burger { display:inline-block; }
  }
  @media (max-width: 640px) {
    .req-table > div { grid-template-columns:1fr; gap:4px; }
    .land-btns .theme-toggle { display:none; }
    .land-foot-links { flex-wrap:wrap; }
  }
  .land-foot-links a { color:var(--dim); text-decoration:none; }
  .land-foot-links a:hover { color:var(--tx-accent); }
  .land-sec { position:relative; z-index:5; max-width:1100px; margin:0 auto 48px; padding:0 40px; width:100%; }
  .land-sec-lbl { font-family:var(--font-mono); font-size:12px; letter-spacing:2px; text-transform:uppercase; color:var(--tx-accent); margin-bottom:14px; }
  .land-about { display:grid; grid-template-columns:repeat(auto-fit,minmax(240px,1fr)); gap:16px; }
  .land-a { display:inline-block; margin-top:14px; text-decoration:none; }
  .land-inst { margin-top:14px; font-size:13px; color:var(--dim); }
  @media (max-width: 640px) { .land-sec { padding:0 16px; } }

  /* ─── LOGIN ── */
  .login-wrap { min-height:100vh; display:flex; align-items:center; justify-content:center;
    background:var(--bg); position:relative; padding:24px; }
  .login-bg { position:fixed; inset:0; pointer-events:none;
    background:radial-gradient(ellipse 50% 60% at 50% 40%,rgba(16,185,129,.06) 0%,transparent 70%); }
  .login-card { position:relative; z-index:5; width:100%; max-width:420px;
    background:var(--surface); border:1px solid var(--border); border-radius:16px;
    padding:40px 36px; box-shadow:0 40px 100px rgba(0,0,0,.3); animation:fadeUp .5s ease; }
  .login-card::before { content:''; position:absolute; top:0; left:0; right:0; height:2px;
    border-radius:16px 16px 0 0; background:linear-gradient(90deg,transparent,var(--accent),transparent); }
  .login-brand { display:flex; align-items:center; gap:10px; margin-bottom:8px;
    font-family:var(--font-mono); font-size:17px; font-weight:700; color:var(--tx-accent); letter-spacing:3px; }
  .login-sub  { font-size:13px; color:var(--dim); margin-bottom:28px; font-family:var(--font-mono); }
  .login-field { margin-bottom:16px; }
  .login-lbl  { display:block; font-size:11px; letter-spacing:1.5px; text-transform:uppercase;
    color:var(--dim); font-family:var(--font-mono); margin-bottom:7px; }
  .login-in   { width:100%; padding:11px 14px; border-radius:8px; border:1px solid var(--border);
    background:var(--panel); color:var(--text); font-size:14px; font-family:var(--font-body);
    outline:none; transition:all .2s; }
  .login-in:focus { border-color:var(--accent); box-shadow:0 0 0 3px rgba(16,185,129,.1); }
  .login-in::placeholder { color:var(--muted); }
  .login-in.err { border-color:var(--red); }
  .login-err  { display:flex; align-items:center; gap:6px;
    background:rgba(248,113,113,.08); border:1px solid rgba(248,113,113,.2);
    border-radius:7px; padding:10px 14px; margin-bottom:16px;
    font-size:13px; color:var(--red); font-family:var(--font-mono); animation:fadeIn .3s ease; }
  .login-btn  { width:100%; padding:13px; border-radius:8px;
    background:var(--accent); border:none; color:#000;
    font-size:15px; font-weight:700; font-family:var(--font-body);
    cursor:pointer; transition:all .2s; margin-top:6px;
    display:flex; align-items:center; justify-content:center; gap:8px; }
  .login-btn:hover:not(:disabled) { background:var(--bright); transform:translateY(-1px); box-shadow:0 8px 24px rgba(16,185,129,.3); }
  .login-btn:disabled { opacity:.6; cursor:not-allowed; }
  .login-hint { background:rgba(16,185,129,.06); border:1px solid rgba(16,185,129,.15);
    border-radius:7px; padding:10px 14px; margin-top:14px;
    font-size:12px; color:var(--dim); font-family:var(--font-mono); line-height:1.8; }
  .login-hint span { color:var(--tx-accent); }
  .login-back { display:flex; align-items:center; gap:6px; margin-top:24px;
    font-size:13px; color:var(--muted); font-family:var(--font-mono);
    cursor:pointer; transition:color .2s; justify-content:center;
    background:none; border:none; }
  .login-back:hover { color:var(--tx-accent); }
  .spin { width:16px; height:16px; border:2px solid rgba(5,15,10,.3);
    border-top-color:var(--bg); border-radius:50%; animation:spin .7s linear infinite; }

  /* ─── PASSWORD FIELD (with reveal toggle) ── */
  .pwd-wrap { position:relative; display:flex; align-items:center; }
  .pwd-wrap .login-in { padding-right:40px; }
  .pwd-eye { position:absolute; right:8px; top:50%; transform:translateY(-50%);
    background:none; border:none; padding:6px; cursor:pointer; color:var(--dim);
    display:flex; align-items:center; justify-content:center; border-radius:6px; transition:color .15s; }
  .pwd-eye:hover { color:var(--tx-accent); }
  .pwd-eye svg { width:16px; height:16px; }

  /* ─── THEME TOGGLE ── */
  .theme-toggle { display:flex; align-items:center; gap:6px; padding:6px 12px; border-radius:20px;
    background:var(--panel); border:1px solid var(--border); cursor:pointer;
    font-family:var(--font-mono); font-size:12px; color:var(--dim); transition:all .15s; }
  .theme-toggle:hover { border-color:var(--accent); color:var(--tx-accent); }

  /* ─── NAVBAR ── */
  .navbar { height:56px;
    background:linear-gradient(90deg,var(--surface),var(--bg));
    border-bottom:1px solid var(--border);
    display:flex; align-items:center; padding:0 16px; gap:0;
    position:sticky; top:0; z-index:100; flex-shrink:0;
    box-shadow:0 2px 20px rgba(16,185,129,.08); }
  .nav-brand { font-family:var(--font-mono); font-size:15px; font-weight:700;
    color:var(--tx-accent); letter-spacing:3px;
    display:flex; align-items:center; gap:10px; margin-right:16px; flex-shrink:0; }
  .brand-dot { width:10px; height:10px; border-radius:50%; background:var(--accent);
    animation:pulse 2s infinite; box-shadow:0 0 12px var(--accent); }
  .nav-right { display:flex; align-items:center; gap:6px; margin-left:auto; flex-shrink:0; }
  .nb { padding:4px 10px; border-radius:6px; font-size:11px; font-weight:600;
    font-family:var(--font-mono); white-space:nowrap; }
  .nb-live  { background:rgba(16,185,129,.12); color:var(--tx-accent); border:1px solid rgba(16,185,129,.3); }
  .nb-rat   { background:rgba(248,113,113,.12); color:var(--red);    border:1px solid rgba(248,113,113,.3); }
  .nb-rpi   { background:rgba(52,211,153,.12);  color:var(--tx-accent); border:1px solid rgba(52,211,153,.3); }
  .notif-wrap { position:relative; }
  .notif-btn { cursor:pointer; display:flex; align-items:center; gap:7px; }
  .notif-dot { background:var(--red); color:#fff; border-radius:9px; padding:0 6px; font-size:10px; line-height:16px; }
  .notif-panel { position:absolute; top:calc(100% + 8px); right:0; width:340px; max-height:380px; overflow-y:auto;
    background:var(--surface); border:1px solid var(--border); border-radius:10px; z-index:300;
    box-shadow:0 10px 30px rgba(0,0,0,.35); }
  .notif-hdr { padding:12px 14px; font-family:var(--font-mono); font-size:11px; letter-spacing:1.5px;
    text-transform:uppercase; color:var(--dim); border-bottom:1px solid var(--border); }
  .notif-item { padding:11px 14px; border-bottom:1px solid var(--border); cursor:pointer; }
  .notif-item:hover { background:rgba(16,185,129,.08); }
  .notif-item:last-child { border-bottom:none; }
  .notif-title { font-size:13px; font-weight:700; color:var(--red); }
  .notif-meta { font-size:12px; color:var(--dim); margin-top:3px; font-family:var(--font-mono); }
  .notif-empty { padding:24px 14px; text-align:center; color:var(--dim); font-size:13px; }
  .nb-admin { background:rgba(16,185,129,.12);  color:var(--tx-accent); border:1px solid rgba(16,185,129,.3); }
  .nb-user  { background:rgba(45,212,191,.12);  color:var(--tx-accent);   border:1px solid rgba(45,212,191,.3); }
  .nb-off   { background:rgba(90,158,111,.1);   color:var(--dim);    border:1px solid var(--border); }
  .nav-time { font-family:var(--font-mono); font-size:13px; color:var(--tx-accent); }
  .nav-user { display:flex; align-items:center; gap:7px; padding:5px 10px; border-radius:6px;
    background:var(--panel); border:1px solid var(--border);
    font-size:12px; font-family:var(--font-mono); color:var(--dim); }
  .nav-out  { padding:5px 10px; border-radius:6px; font-size:11px; font-weight:600;
    font-family:var(--font-mono); background:rgba(248,113,113,.08);
    border:1px solid rgba(248,113,113,.2); color:var(--red); cursor:pointer; transition:all .2s; }
  .nav-out:hover { background:rgba(248,113,113,.15); }

  /* ─── LAYOUT ── */
  .app  { display:flex; flex-direction:column; height:100vh; overflow:hidden; }
  .body { display:flex; flex:1; overflow:hidden; }

  /* ─── SIDEBAR — always visible on desktop ── */
  .sidebar {
    width:220px; min-width:220px; flex-shrink:0;
    background:var(--surface); border-right:1px solid var(--border);
    display:flex; flex-direction:column; padding:14px 0; overflow-y:auto;
  }
  .sb-section { padding:0 10px; margin-bottom:4px; }
  .sb-label { font-size:10px; letter-spacing:2.5px; color:var(--muted); text-transform:uppercase;
    padding:8px 8px 4px; font-family:var(--font-mono); display:flex; align-items:center; gap:6px; }
  .sb-label.admin-lbl { color:var(--tx-accent); }
  .sb-item { display:flex; align-items:center; gap:9px; padding:9px 10px; border-radius:7px;
    cursor:pointer; font-size:14px; font-weight:500; color:var(--dim); transition:all .18s;
    margin-bottom:1px; border:1px solid transparent; }
  .sb-item:hover { background:var(--panel); color:var(--text); }
  .sb-item.active { background:rgba(16,185,129,.1); color:var(--tx-accent);
    border-color:rgba(16,185,129,.2); box-shadow:inset 3px 0 0 var(--accent); }
  .sb-icon { font-size:16px; width:20px; text-align:center; }
  .sb-divider { height:1px; background:var(--border); margin:8px 10px; }
  .admin-zone { margin:2px 6px 6px; padding:6px; border-radius:10px; border:1px solid rgba(16,185,129,.16); background:rgba(16,185,129,.03); }

  /* ADMIN PANEL bar (consolidated System Config / User Management / Detection Analytics) */
  .admin-panel-bar { display:flex; align-items:center; justify-content:space-between; gap:14px;
    flex-wrap:wrap; margin-bottom:18px; padding:12px 16px; border-radius:10px;
    background:rgba(16,185,129,.05); border:1px solid rgba(16,185,129,.18); }
  .admin-panel-lbl { font-family:var(--font-mono); font-size:12px; letter-spacing:2px; color:var(--tx-accent);
    display:flex; align-items:center; gap:8px; text-transform:uppercase; }
  .admin-panel-sub { color:var(--dim); letter-spacing:0.5px; text-transform:none; font-size:12px; }
  .admin-panel-tabs { display:flex; gap:8px; flex-wrap:wrap; }
  .admin-tab { display:flex; align-items:center; gap:7px; padding:9px 18px; border-radius:20px;
    border:1px solid var(--border); background:var(--panel); color:var(--dim);
    font-size:13px; font-weight:600; font-family:var(--font-body); cursor:pointer; transition:all .18s; }
  .admin-tab:hover { border-color:var(--muted); color:var(--text); }
  .admin-tab.active { background:rgba(16,185,129,.14); border-color:var(--accent); color:var(--tx-accent);
    box-shadow:0 0 0 1px rgba(16,185,129,.25) inset; }
  .rpi-panel { margin:8px 10px; border-radius:8px; background:rgba(16,185,129,.06);
    border:1px solid rgba(16,185,129,.2); padding:11px; }
  .rpi-panel.offline { background:rgba(248,113,113,.05); border-color:rgba(248,113,113,.2); }
  .rpi-lbl  { font-size:10px; font-family:var(--font-mono); color:var(--tx-accent); letter-spacing:2px; margin-bottom:5px; }
  .rpi-stat { font-size:12px; font-family:var(--font-mono); display:flex; align-items:center; gap:6px; }
  .rpi-ip   { font-size:11px; color:var(--dim); margin-top:4px; font-family:var(--font-mono); }
  .det-panel { margin:6px 10px 0; border-radius:8px; background:rgba(248,113,113,.05);
    border:1px solid rgba(248,113,113,.15); padding:11px; }
  .det-panel.active { animation:redGlow 2.5s infinite; }
  .det-lbl  { font-size:10px; font-family:var(--font-mono); color:var(--red); letter-spacing:2px; margin-bottom:5px; }
  .det-stat { font-size:12px; font-family:var(--font-mono); display:flex; align-items:center; gap:6px; }
  .det-cnt  { font-size:11px; color:var(--dim); margin-top:4px; }
  .pdot { display:inline-block; width:7px; height:7px; border-radius:50%; animation:pulse 1.2s infinite; }
  .sb-footer { margin-top:auto; padding:12px 16px; border-top:1px solid var(--border);
    font-size:11px; color:var(--dim); font-family:var(--font-mono); }

  /* ─── MAIN ── */
  .main { flex:1; display:flex; flex-direction:column; overflow:hidden; min-width:0; }
  .rat-alert { background:linear-gradient(90deg,rgba(248,113,113,.14),rgba(251,146,60,.06));
    border-bottom:1px solid rgba(248,113,113,.3); padding:10px 16px;
    display:flex; align-items:center; gap:10px;
    animation:slideDown .35s ease; flex-shrink:0; flex-wrap:wrap; }
  .rat-icon { font-size:21px; animation:shake .6s infinite; }
  .rat-msg  { font-family:var(--font-mono); font-size:12px; color:var(--red);
    letter-spacing:1px; flex:1; font-weight:700; min-width:160px; }
  .seq-row  { display:flex; gap:5px; flex-wrap:wrap; }
  .ss { padding:3px 8px; border-radius:4px; font-size:11px; font-family:var(--font-mono);
    border:1px solid; transition:all .3s; }
  .ss.done { background:rgba(16,185,129,.15); color:var(--tx-accent); border-color:var(--accent); }
  .ss.now  { background:rgba(248,113,113,.18); color:var(--red); border-color:var(--red); animation:flash .5s infinite; }
  .ss.wait { color:var(--muted); border-color:var(--muted); }
  .ss.last-now { background:rgba(251,146,60,.18); color:var(--orange); border-color:var(--orange); animation:flash .4s infinite; }
  .dismiss { padding:5px 11px; border-radius:5px; border:1px solid var(--red);
    background:transparent; color:var(--red); font-size:12px; cursor:pointer; font-family:var(--font-mono); }
  .dismiss:hover { background:rgba(248,113,113,.12); }
  .content { flex:1; overflow-y:auto; padding:18px 20px; }

  /* TOAST */
  .toast { position:fixed; bottom:20px; right:20px; z-index:300; background:var(--surface);
    border:1px solid var(--red); color:var(--red); padding:12px 18px; border-radius:8px;
    font-family:var(--font-mono); font-size:13px; box-shadow:0 12px 30px rgba(0,0,0,.35);
    animation:fadeUp .25s ease; max-width:320px; }

  /* ACCESS DENIED */
  .access-denied { display:flex; flex-direction:column; align-items:center; justify-content:center;
    height:60vh; gap:16px; text-align:center; }
  .ad-icon  { font-size:49px; }
  .ad-title { font-family:var(--font-mono); font-size:19px; color:var(--red); letter-spacing:2px; }
  .ad-sub   { font-size:14px; color:var(--dim); }

  /* STATUS BAR */
  .status-bar { display:grid; grid-template-columns:repeat(5,1fr); gap:10px;
    background:var(--surface); border:1px solid var(--border);
    border-radius:10px; padding:14px; margin-bottom:16px; }
  .si-label { font-size:10px; letter-spacing:2px; text-transform:uppercase; color:var(--dim);
    font-family:var(--font-mono); margin-bottom:4px; }
  .si-val   { font-family:var(--font-mono); font-size:15px; font-weight:700; }
  .si-sub   { font-size:11px; color:var(--dim); margin-top:3px; }

  /* METRICS */
  .metrics { display:grid; grid-template-columns:repeat(4,1fr); gap:12px; margin-bottom:16px; }
  .mc { background:var(--surface); border:1px solid var(--border);
    border-radius:10px; padding:16px; position:relative; overflow:hidden; transition:all .2s; }
  .mc:hover { border-color:var(--muted); transform:translateY(-1px); }
  .mc::before { content:''; position:absolute; top:0; left:0; right:0; height:3px; border-radius:10px 10px 0 0; }
  .mc1::before { background:linear-gradient(90deg,#10B981,#34D399); }
  .mc2::before { background:linear-gradient(90deg,#2DD4BF,#6EE7B7); }
  .mc3::before { background:linear-gradient(90deg,#FCD34D,#FB923C); }
  .mc4::before { background:linear-gradient(90deg,#F87171,#F472B6); }
  .mc-lbl { font-size:10px; letter-spacing:1.5px; text-transform:uppercase; color:var(--dim);
    font-family:var(--font-mono); margin-bottom:9px; }
  .mc-val { font-family:var(--font-mono); font-size:29px; font-weight:700; line-height:1; }
  .mc-sub { font-size:12px; color:var(--dim); margin-top:7px; }
  .badge { display:inline-flex; align-items:center; gap:3px; font-size:11px;
    padding:2px 7px; border-radius:4px; font-family:var(--font-mono); }
  .bg { background:rgba(16,185,129,.12); color:var(--tx-accent); }
  .br { background:rgba(248,113,113,.12); color:var(--red); }
  .bt { background:rgba(45,212,191,.12);  color:var(--tx-accent); }

  /* CHARTS */
  .charts-row { display:grid; grid-template-columns:1fr 260px; gap:12px; margin-bottom:16px; }
  .cc { background:var(--surface); border:1px solid var(--border); border-radius:10px; padding:16px; }
  .cc-hdr { display:flex; align-items:center; justify-content:space-between; margin-bottom:14px; flex-wrap:wrap; gap:8px; }
  .cc-title { font-family:var(--font-mono); font-size:11px; letter-spacing:1.5px; text-transform:uppercase; color:var(--dim); }
  .cc-canvas { width:100%; height:145px; }
  .donut-ring { width:90px; height:90px; margin:0 auto 12px; }
  svg.donut { transform:rotate(-90deg); }

  /* TRIGGERS */
  .tgrid { display:grid; grid-template-columns:repeat(4,1fr); gap:12px; margin-bottom:16px; }
  .tcard { background:var(--surface); border:1px solid var(--border);
    border-radius:10px; padding:16px; transition:all .25s; position:relative; overflow:hidden; }
  .tcard.armed   { border-color:rgba(16,185,129,.35); background:rgba(16,185,129,.04); }
  .tcard.firing  { border-color:var(--accent); animation:glow .6s infinite; }
  .tcard.d-armed { border-color:rgba(248,113,113,.3); background:rgba(248,113,113,.04); }
  .tcard.d-fire  { border-color:var(--red); animation:redGlow .4s infinite; }
  .t-icon { font-size:25px; margin-bottom:8px; display:block; }
  .t-name { font-size:14px; font-weight:600; color:var(--text); margin-bottom:2px; }
  .t-desc { font-size:11px; color:var(--dim); font-family:var(--font-mono); margin-bottom:12px; }
  .chip { display:inline-flex; align-items:center; gap:3px; font-size:10px;
    padding:2px 7px; border-radius:10px; font-family:var(--font-mono); margin-bottom:8px; }
  .chip-auto { background:rgba(251,146,60,.1); color:var(--orange); border:1px solid rgba(251,146,60,.2); }
  .chip-rpi  { background:rgba(45,212,191,.1); color:var(--tx-accent);   border:1px solid rgba(45,212,191,.2); }
  .trow { display:flex; align-items:center; justify-content:space-between; margin-bottom:10px; }
  .tlbl { font-size:12px; color:var(--dim); }
  .tog { width:35px; height:18px; border-radius:9px; border:1px solid var(--muted);
    background:var(--muted); cursor:pointer; position:relative; transition:all .2s; }
  .tog.on  { background:var(--accent); border-color:var(--accent); box-shadow:0 0 8px rgba(16,185,129,.5); }
  .tog.red.on { background:var(--red); border-color:var(--red); box-shadow:0 0 8px rgba(248,113,113,.5); }
  .tog::after { content:''; position:absolute; top:2px; left:2px; width:12px; height:12px;
    border-radius:50%; background:#fff; transition:transform .2s; }
  .tog.on::after { transform:translateX(16px); }
  .tbtn { width:100%; padding:7px; border-radius:6px; border:1px solid var(--muted);
    background:transparent; color:var(--dim); font-size:12px; cursor:pointer;
    font-family:var(--font-mono); transition:all .15s; }
  .tbtn:hover { background:var(--panel); color:var(--text); }
  .tbtn.ac  { border-color:var(--accent); color:var(--tx-accent); }
  .tbtn.ac:hover { background:rgba(16,185,129,.1); }
  .tbtn.rd  { border-color:var(--red); color:var(--red); }
  .tbtn.rd:hover { background:rgba(248,113,113,.1); }
  .tbtn.now { background:rgba(16,185,129,.18); color:var(--tx-accent); border-color:var(--accent); animation:flash .4s infinite; }
  .tlast { font-size:11px; color:var(--dim); font-family:var(--font-mono); margin-top:7px; }

  /* TABS (Activity: Log / Photos) */
  .tabbar { display:flex; gap:6px; margin-bottom:14px; }
  .tabbtn { padding:8px 18px; border-radius:8px; border:1px solid var(--border); background:var(--surface);
    color:var(--dim); font-size:14px; font-weight:600; cursor:pointer; transition:all .15s; display:flex; align-items:center; gap:6px; }
  .tabbtn.active { background:rgba(16,185,129,.1); color:var(--tx-accent); border-color:rgba(16,185,129,.3); }
  .tabbtn:hover:not(.active) { background:var(--panel); color:var(--text); }

  /* LOG */
  .lcard { background:var(--surface); border:1px solid var(--border); border-radius:10px; padding:16px; }
  .lhdr  { display:flex; align-items:center; justify-content:space-between; margin-bottom:12px; flex-wrap:wrap; gap:8px; }
  .lsearch { padding:6px 11px; border-radius:6px; border:1px solid var(--border);
    background:var(--panel); color:var(--text); font-size:13px; outline:none;
    font-family:var(--font-body); width:180px; }
  .lsearch:focus { border-color:var(--accent); }
  .lfilters { display:flex; gap:5px; flex-wrap:wrap; }
  .fb { padding:4px 9px; border-radius:5px; border:1px solid var(--border);
    background:transparent; color:var(--dim); font-size:11px; cursor:pointer;
    font-family:var(--font-mono); transition:all .15s; }
  .fb:hover,.fb.on { background:var(--panel); color:var(--text); border-color:var(--muted); }
  .ltable { width:100%; border-collapse:collapse; }
  .ltable th { text-align:left; font-size:10px; letter-spacing:2px; text-transform:uppercase;
    color:var(--dim); padding:7px 9px; border-bottom:1px solid var(--border); font-family:var(--font-mono); }
  .ltable td { padding:9px; font-size:13px; border-bottom:1px solid var(--border); }
  .ltable tr:last-child td { border-bottom:none; }
  .ltable tr:hover td { background:rgba(16,185,129,.03); }
  .ts { font-family:var(--font-mono); font-size:11px; color:var(--dim); }
  .tbadge { display:inline-flex; align-items:center; gap:4px; padding:2px 7px; border-radius:4px;
    font-size:11px; font-family:var(--font-mono); font-weight:700; }
  .tbl  { background:rgba(16,185,129,.1);  color:var(--tx-accent); }
  .tba  { background:rgba(252,211,77,.1);  color:var(--yellow); }
  .tbp  { background:rgba(110,231,183,.1); color:var(--tx-accent); }
  .tblr { background:rgba(248,113,113,.1); color:var(--red); }
  .tbv  { background:rgba(167,139,250,.1); color:#A78BFA; }
  .tbd  { background:rgba(251,146,60,.1);  color:var(--orange); }
  .tbc  { background:rgba(56,189,248,.1);  color:#38BDF8; }
  .sok  { color:var(--tx-accent); font-size:11px; font-family:var(--font-mono); }
  .sfail{ color:var(--red);    font-size:11px; font-family:var(--font-mono); }
  .spending{ color:var(--yellow); font-size:11px; font-family:var(--font-mono); }
  .new-r td { animation:fadeIn .4s ease; }
  .rat-r td { background:rgba(248,113,113,.025); }
  .lst-r td { background:rgba(251,146,60,.025); }
  .pgbtn { padding:3px 9px; border-radius:4px; border:1px solid var(--border);
    background:transparent; color:var(--dim); font-family:var(--font-mono); font-size:11px; cursor:pointer; }
  .pgbtn.on { background:var(--accent); color:#000; border-color:var(--accent); }
  .photo-link-btn { background:transparent; border:1px solid var(--border); color:var(--dim);
    padding:3px 9px; border-radius:4px; font-family:var(--font-mono); font-size:10px; cursor:pointer; }
  .photo-link-btn:hover { border-color:var(--teal); color:var(--tx-accent); }

  /* GALLERY */
  .gallery-toolbar { display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:16px; flex-wrap:wrap; }
  .gallery-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(180px,1fr)); gap:14px; }
  .gallery-card { background:var(--surface); border:1px solid var(--border); border-radius:10px; overflow:hidden; transition:all .2s; }
  .gallery-card:hover { border-color:var(--accent); transform:translateY(-2px); }
  .gallery-card { cursor:pointer; }
  .pm-back { position:fixed; inset:0; z-index:300; background:rgba(0,0,0,.72); display:flex; align-items:center; justify-content:center; padding:16px; }
  .pm-box { background:var(--surface); border:1px solid var(--border); border-radius:14px; width:min(980px,100%); max-height:92vh; overflow:auto; padding:18px; display:grid; grid-template-columns:minmax(0,1.1fr) minmax(0,1fr); gap:18px; }
  .pm-left { display:flex; flex-direction:column; gap:14px; min-width:0; }
  .pm-img { width:100%; aspect-ratio:4/3; object-fit:cover; border-radius:10px; border:1px solid var(--border); background:var(--bg); display:block; }
  .pm-more { border:1px solid var(--border); border-radius:14px; padding:12px 14px; background:rgba(16,185,129,.04); }
  .pm-more-t { font-family:var(--font-mono); font-size:10px; letter-spacing:1.5px; text-transform:uppercase; color:var(--dim); margin-bottom:8px; }
  .pm-kv { display:flex; justify-content:space-between; gap:12px; font-size:13px; padding:3px 0; }
  .pm-kv span:first-child { color:var(--dim); }
  .pm-kv span:last-child { text-align:right; word-break:break-word; }
  .pm-right { display:flex; flex-direction:column; gap:10px; min-width:0; }
  .pm-h { font-family:var(--font-mono); font-size:11px; letter-spacing:1.5px; text-transform:uppercase; color:var(--dim); }
  .pm-row { display:grid; grid-template-columns:auto auto auto 1fr; gap:6px 12px; align-items:center; padding:10px 0; border-bottom:1px solid var(--border); font-size:12px; }
  .pm-row .pm-d { grid-column:1 / -1; color:var(--dim); }
  .pm-foot { margin-top:auto; display:flex; justify-content:flex-end; padding-top:8px; }
  .pm-btn { background:transparent; border:1px solid var(--accent); color:var(--tx-accent); border-radius:6px; padding:8px 16px; font-family:var(--font-mono); font-size:12px; cursor:pointer; }
  .pm-btn:hover { background:rgba(16,185,129,.1); }
  @media (max-width:760px) { .pm-box { grid-template-columns:1fr; } }
  .gallery-thumb { width:100%; aspect-ratio:4/3; display:block; background:var(--panel); object-fit:cover; }
  .gallery-meta { padding:10px 12px; }
  .gallery-time { font-family:var(--font-mono); font-size:11px; color:var(--dim); }
  .gallery-type { font-size:13px; font-weight:600; margin-top:3px; }
  .gallery-empty { text-align:center; padding:60px 20px; color:var(--dim); background:var(--surface);
    border:1px solid var(--border); border-radius:10px; font-size:14px; line-height:1.7; }

  /* IOT / DEVICE (within Settings) */
  .iot-card { background:var(--surface); border:1px solid var(--border); border-radius:10px; padding:18px; }
  .iot-title { font-family:var(--font-mono); font-size:11px; letter-spacing:2px;
    text-transform:uppercase; color:var(--dim); margin-bottom:14px; }
  .input-iot { padding:8px 12px; border-radius:6px; border:1px solid var(--border);
    background:var(--panel); color:var(--text); font-size:14px; font-family:var(--font-mono);
    outline:none; flex:1; min-width:180px; }
  .input-iot:focus { border-color:var(--accent); }
  .input-iot:disabled { opacity:.5; cursor:not-allowed; }
  .iot-btn { padding:9px 18px; border-radius:6px; border:1px solid; font-family:var(--font-body);
    font-weight:600; font-size:14px; cursor:pointer; transition:all .15s; }
  .iot-btn.prim { border-color:var(--accent); color:var(--tx-accent); background:rgba(16,185,129,.08); }
  .iot-btn.prim:hover { background:rgba(16,185,129,.18); }
  .iot-btn.ghost { border-color:var(--border); color:var(--dim); background:transparent; }
  .iot-btn.ghost:hover { border-color:var(--red); color:var(--red); }
  .iot-btn:disabled { opacity:.4; cursor:not-allowed; }
  .locked-banner { display:flex; align-items:center; gap:10px; padding:12px 16px; border-radius:8px;
    background:rgba(252,211,77,.08); border:1px solid rgba(252,211,77,.25); color:var(--yellow);
    font-size:14px; margin-bottom:14px; }
  .owner-pill { display:inline-flex; align-items:center; gap:6px; padding:6px 14px; border-radius:6px;
    background:rgba(16,185,129,.08); border:1px solid rgba(16,185,129,.25); color:var(--tx-accent);
    font-family:var(--font-mono); font-size:13px; }
  .setup-wizard { display:grid; grid-template-columns:repeat(3,1fr); gap:12px; margin-bottom:14px; }
  .setup-step { background:var(--surface); border:1px solid var(--border); border-radius:10px; padding:16px; position:relative; }
  .setup-step.done { border-color:rgba(16,185,129,.35); background:rgba(16,185,129,.03); }
  .setup-step-num { width:24px; height:24px; border-radius:50%; background:var(--panel); border:1px solid var(--border);
    display:flex; align-items:center; justify-content:center; font-family:var(--font-mono); font-weight:700; font-size:12px; color:var(--dim); margin-bottom:8px; }
  .setup-step.done .setup-step-num { background:var(--accent); border-color:var(--accent); color:#000; }
  .setup-step-title { font-size:13px; font-weight:700; margin-bottom:4px; }
  .setup-step-desc { font-size:11px; color:var(--dim); line-height:1.5; }
  .command-box { background:var(--panel); border:1px solid var(--border); border-radius:8px;
    padding:14px 16px; font-family:var(--font-mono); font-size:13px; color:var(--tx-accent);
    display:flex; align-items:center; justify-content:space-between; gap:10px; overflow-x:auto; }
  .copy-btn { flex-shrink:0; padding:5px 12px; border-radius:5px; background:transparent;
    border:1px solid var(--border); color:var(--dim); cursor:pointer; font-family:var(--font-mono); font-size:11px; }
  .copy-btn:hover { border-color:var(--accent); color:var(--tx-accent); }
  .pin-grid { display:grid; grid-template-columns:repeat(4,1fr); gap:10px; margin-top:4px; }
  .pin-item { background:var(--panel); border-radius:7px; padding:12px;
    border:1px solid var(--border); text-align:center; }
  .pin-num  { font-family:var(--font-mono); font-size:18px; font-weight:700; }
  .pin-name { font-size:12px; color:var(--dim); margin-top:3px; }

  /* SETTINGS */
  .sg { display:grid; grid-template-columns:1fr 1fr; gap:14px; }
  .sg-col { display:flex; flex-direction:column; gap:14px; width:100%; }
  .scard { background:var(--surface); border:1px solid var(--border); border-radius:10px; padding:18px; }
  .scard.full { grid-column:span 2; }
  .sc-title { font-family:var(--font-mono); font-size:11px; letter-spacing:2px;
    text-transform:uppercase; color:var(--dim); margin-bottom:14px; }
  .srow { display:flex; align-items:center; justify-content:space-between;
    padding:9px 0; border-bottom:1px solid var(--border); }
  .srow:last-child { border-bottom:none; }
  .sn { font-size:14px; font-weight:500; }
  .sd { font-size:12px; color:var(--dim); margin-top:2px; }
  .sin { padding:5px 9px; border-radius:5px; border:1px solid var(--border);
    background:var(--panel); color:var(--text); font-size:13px; font-family:var(--font-mono);
    outline:none; width:70px; text-align:right; }
  .sin:focus { border-color:var(--accent); }

  /* ACCOUNTS PAGE */
  .acct-toolbar { display:flex; align-items:center; justify-content:space-between; margin-bottom:14px; flex-wrap:wrap; gap:10px; }
  .acct-add-form { background:var(--surface); border:1px solid var(--border); border-radius:10px; padding:16px;
    display:flex; gap:10px; flex-wrap:wrap; align-items:flex-end; margin-bottom:16px; }
  .af-field { display:flex; flex-direction:column; gap:5px; }
  .af-lbl { font-size:11px; color:var(--dim); font-family:var(--font-mono); letter-spacing:1px; }
  .af-in { padding:8px 11px; border-radius:6px; border:1px solid var(--border); background:var(--panel);
    color:var(--text); font-size:14px; outline:none; width:150px; }
  .af-in:focus { border-color:var(--accent); }
  .af-sel { padding:8px 11px; border-radius:6px; border:1px solid var(--border); background:var(--panel);
    color:var(--text); font-size:14px; outline:none; cursor:pointer; }
  .af-btn { padding:9px 20px; border-radius:6px; border:1px solid var(--accent); background:rgba(16,185,129,.1);
    color:var(--tx-accent); font-weight:600; font-size:14px; cursor:pointer; transition:all .15s; }
  .af-btn:hover { background:rgba(16,185,129,.2); }
  .acct-list { display:flex; flex-direction:column; gap:10px; }
  .acct-row { background:var(--surface); border:1px solid var(--border); border-radius:10px; padding:16px 18px;
    display:flex; align-items:center; gap:16px; flex-wrap:wrap; transition:all .15s; }
  .acct-row.inactive { opacity:.55; }
  .acct-avatar { width:38px; height:38px; border-radius:50%; background:rgba(16,185,129,.12);
    display:flex; align-items:center; justify-content:center; font-weight:700; color:var(--tx-accent); flex-shrink:0; }
  .acct-info { flex:1; min-width:140px; }
  .acct-name { font-size:15px; font-weight:700; display:flex; align-items:center; gap:8px; }
  .acct-meta { font-size:12px; color:var(--dim); font-family:var(--font-mono); margin-top:2px; }
  .acct-stats { display:flex; gap:14px; font-size:12px; color:var(--dim); font-family:var(--font-mono); }
  .acct-stats b { color:var(--text); }
  .acct-actions { display:flex; gap:6px; align-items:center; flex-wrap:wrap; }
  .role-sel { padding:5px 9px; border-radius:5px; border:1px solid var(--border); background:var(--panel);
    color:var(--text); font-size:12px; font-family:var(--font-mono); cursor:pointer; }
  .status-pill { font-size:11px; font-family:var(--font-mono); padding:3px 9px; border-radius:10px; font-weight:700; }
  .status-pill.active { background:rgba(16,185,129,.12); color:var(--tx-accent); }
  .status-pill.inactive { background:rgba(248,113,113,.12); color:var(--red); }
  .deact-btn { padding:6px 12px; border-radius:5px; border:1px solid var(--border); background:transparent;
    color:var(--dim); font-size:12px; cursor:pointer; font-family:var(--font-mono); }
  .deact-btn:hover { border-color:var(--red); color:var(--red); }
  .react-btn { padding:6px 12px; border-radius:5px; border:1px solid var(--accent); background:rgba(16,185,129,.08);
    color:var(--tx-accent); font-size:12px; cursor:pointer; font-family:var(--font-mono); }
  .react-btn:hover { background:rgba(16,185,129,.16); }
   .del-btn { padding:6px 12px; border-radius:5px; border:1px solid var(--red); background:transparent;
    color:var(--red); font-size:12px; cursor:pointer; font-family:var(--font-mono); }
  .del-btn:hover:not(:disabled) { background:rgba(248,113,113,.12); }
  .del-btn:disabled { opacity:.35; cursor:not-allowed; }
  .del-btn.solid { background:var(--red); color:#fff; }
  .del-btn.solid:hover:not(:disabled) { background:var(--red); opacity:.85; }
  .modal-back { position:fixed; inset:0; background:rgba(0,0,0,.6); display:flex; align-items:center; justify-content:center; z-index:1000; padding:16px; }
  .modal-box { width:100%; max-width:420px; background:var(--surface); border:1px solid var(--border); border-radius:12px; padding:22px; }
  .modal-title { font-family:var(--font-mono); font-size:13px; letter-spacing:1.5px; text-transform:uppercase; color:var(--red); margin-bottom:12px; }
  .modal-text { font-size:14px; line-height:1.55; color:var(--text); margin-bottom:16px; }
  .modal-err { margin-top:10px; font-family:var(--font-mono); font-size:12px; color:var(--red); }
  .modal-actions { display:flex; justify-content:flex-end; gap:10px; margin-top:16px; }

  /* ANALYTICS PAGE */
  .an-grid { display:grid; grid-template-columns:repeat(4,1fr); gap:12px; margin-bottom:16px; }
  .an-stat { background:var(--surface); border:1px solid var(--border); border-radius:10px; padding:16px; }
  .an-stat-lbl { font-size:10px; letter-spacing:1.5px; text-transform:uppercase; color:var(--dim); font-family:var(--font-mono); margin-bottom:8px; }
  .an-stat-val { font-family:var(--font-mono); font-size:27px; font-weight:700; }
  .an-stat-sub { font-size:12px; color:var(--dim); margin-top:6px; }
  .an-row { display:grid; grid-template-columns:1.4fr 1fr; gap:12px; margin-bottom:16px; }
  .conf-bars { display:flex; align-items:flex-end; gap:8px; height:120px; padding-top:10px; }
  .conf-col { flex:1; display:flex; flex-direction:column; align-items:center; gap:6px; justify-content:flex-end; height:100%; }
  .conf-fill { width:100%; border-radius:4px 4px 0 0; background:var(--accent); transition:height .4s ease; min-height:2px; }
  .conf-lbl { font-size:10px; color:var(--dim); font-family:var(--font-mono); }
  .conf-count { font-size:11px; color:var(--text); font-weight:700; }
  .eff-bar-track { height:14px; background:var(--panel); border-radius:7px; overflow:hidden; display:flex; margin:10px 0; }
  .eff-bar-resolved { background:var(--accent); }
  .eff-bar-escalated { background:var(--red); }
  .eff-legend { display:flex; gap:16px; font-size:12px; color:var(--dim); flex-wrap:wrap; }
  .eff-legend b { color:var(--text); }
  .export-btn { padding:9px 18px; border-radius:6px; border:1px solid var(--accent); background:rgba(16,185,129,.1);
    color:var(--tx-accent); font-weight:600; font-size:14px; cursor:pointer; transition:all .15s; display:flex; align-items:center; gap:8px; }
  .export-btn:hover { background:rgba(16,185,129,.2); }

  /* DAILY REPORT — card summary + weekly bar chart + horizontal distributions */
  .ds-cards { display:grid; grid-template-columns:repeat(3,1fr); gap:14px; margin-bottom:16px; }
  .ds-card { background:var(--surface); border:1px solid var(--border); border-radius:12px; padding:22px 16px; text-align:center; }
  .ds-val { font-family:var(--font-mono); font-size:33px; font-weight:700; line-height:1; }
  .ds-lbl { font-size:13px; color:var(--dim); margin-top:8px; }
  .ds-trend { font-size:12px; margin-top:9px; font-family:var(--font-mono); }
  .ds-trend.up { color:var(--tx-accent); }
  .ds-trend.down { color:var(--red); }
  .ds-trend.flat { color:var(--dim); }
  .week-row { display:grid; grid-template-columns:1.4fr 1fr; gap:12px; margin-bottom:16px; }
  .week-bars { display:flex; align-items:flex-end; gap:12px; height:150px; padding-top:10px; }
  .week-col { flex:1; display:flex; flex-direction:column; align-items:center; justify-content:flex-end; height:100%; }
  .week-bar-pair { display:flex; gap:3px; align-items:flex-end; flex:1; width:100%; justify-content:center; }
  .week-bar { width:11px; border-radius:3px 3px 0 0; min-height:2px; transition:height .4s ease; }
  .week-lbl { font-size:10px; color:var(--dim); font-family:var(--font-mono); margin-top:6px; }
  .hbar-list { display:flex; flex-direction:column; gap:13px; }
  .hbar-row { display:flex; align-items:center; gap:10px; }
  .hbar-icon-lbl { width:92px; font-size:13px; color:var(--dim); display:flex; align-items:center; gap:6px; flex-shrink:0; }
  .hbar-track { flex:1; height:10px; background:var(--panel); border-radius:6px; overflow:hidden; }
  .hbar-fill { height:100%; border-radius:6px; transition:width .4s ease; }
  .hbar-val { width:34px; text-align:right; font-family:var(--font-mono); font-size:12px; color:var(--text); flex-shrink:0; }

  /* DEVICE REPORTS — weekly / monthly toggle */
  .dr-tabs { display:flex; gap:6px; margin-bottom:14px; }
  .dr-tab { padding:8px 18px; border-radius:8px; border:1px solid var(--border); background:var(--surface);
    color:var(--dim); font-size:14px; font-weight:600; cursor:pointer; transition:all .15s; }
  .dr-tab.active { background:rgba(16,185,129,.1); color:var(--tx-accent); border-color:rgba(16,185,129,.3); }
  .dr-tab:hover:not(.active) { background:var(--panel); color:var(--text); }
  .dr-btn { padding:8px 16px; border-radius:8px; border:1px solid var(--border); background:var(--panel);
    color:var(--dim); font-size:13px; font-weight:600; cursor:pointer; transition:all .15s; font-family:var(--font-body); }
  .dr-btn:hover:not(:disabled) { border-color:var(--accent); color:var(--tx-accent); background:rgba(16,185,129,.08); }
  .dr-btn:disabled { opacity:.5; cursor:not-allowed; }

  .nav-burger { display:none; width:36px; height:36px; margin-right:10px; border-radius:6px; flex-shrink:0;
    background:var(--panel); border:1px solid var(--border); color:var(--tx-accent); font-size:18px; cursor:pointer; }
  .notif-ico { display:none; }
  .sb-backdrop { display:none; }
  @media (max-width:900px) {
    .app { height:100vh; height:100dvh; }
    .nav-burger { display:inline-flex; align-items:center; justify-content:center; }
    .sidebar { position:fixed; top:56px; bottom:0; left:0; z-index:150; width:260px; min-width:260px;
      transform:translateX(-102%); transition:transform .22s ease; box-shadow:0 0 40px rgba(0,0,0,.45); }
    .sidebar.open { transform:translateX(0); }
    .sb-backdrop { display:block; position:fixed; inset:56px 0 0 0; z-index:140; background:rgba(0,0,0,.55); }
    .content { padding:14px 12px; }
    .nav-user { display:none; }
    .notif-panel { position:fixed; top:62px; right:8px; left:8px; width:auto; max-height:70vh; }
    .toast { left:12px; right:12px; bottom:12px; max-width:none; }
    .status-bar { grid-template-columns:repeat(3,1fr); }
    .metrics    { grid-template-columns:repeat(2,1fr); }
    .tgrid      { grid-template-columns:repeat(2,1fr); }
    .charts-row { grid-template-columns:1fr; }
    .sg         { grid-template-columns:1fr; }
    .scard.full { grid-column:span 1; }
    .setup-wizard { grid-template-columns:1fr; }
    .an-grid    { grid-template-columns:repeat(2,1fr); }
    .an-row     { grid-template-columns:1fr; }
  }
  @media (max-width:420px) {
    .nav-brand-t { display:none; }
    .tt-lbl { display:none; }
    .nav-burger { margin-right:6px; }
    .nb, .nav-out { padding:4px 7px; }
    .notif-lbl { display:none; }
    .notif-ico { display:inline; }
  }
  .lb-short { display:none; }
  @media (max-width:380px) {
    .land-nav { padding:10px 10px; }
    .land-brand { font-size:12px; letter-spacing:1px; gap:6px; }
    .land-btns { gap:4px; }
    .land-nav .land-btns .lbtn { padding:7px 8px; font-size:12px; }
    .land-nav .land-btns .theme-toggle { font-size:11px; padding:5px 6px; }
    .land-nav .land-brand { font-size:12px; letter-spacing:1px; }
  }
  @media (max-width:600px) {
    .land-nav { padding:12px 14px; gap:8px; }
    .land-brand { letter-spacing:2px; font-size:14px; }
    .land-btns { gap:6px; }
    .land-btns .lbtn { padding:8px 12px; font-size:13px; white-space:nowrap; }
    .lb-long { display:none; } .lb-short { display:inline; }
    .land-btns .theme-toggle { padding:6px 8px; }
    .acct-add-form { flex-direction:column; align-items:stretch; }
    .acct-add-form .af-field, .af-in, .af-sel, .af-btn { width:100%; box-sizing:border-box; }
    .acct-row { padding:14px; }
    .acct-actions { width:100%; }
    .dr-tab { padding:8px 14px; }
    .ltable thead { display:none; }
    .ltable, .ltable tbody { display:block; width:100%; }
    .ltable tr { display:flex; flex-wrap:wrap; align-items:center; gap:4px 10px; padding:10px 2px; border-bottom:1px solid var(--border); }
    .ltable tr:last-child { border-bottom:none; }
    .ltable td { border:none; padding:0; }
    .ltable td.td-detail { flex-basis:100%; }
    .navbar { padding:0 10px; }
    .nav-brand { margin-right:6px; letter-spacing:2px; font-size:13px; }
    .nav-time { display:none; }
    .nav-right { gap:4px; }
    .theme-toggle { padding:4px 8px; font-size:11px; }
    .metrics    { grid-template-columns:1fr; }
    .tgrid      { grid-template-columns:1fr; }
    .status-bar { grid-template-columns:repeat(2,1fr); }
    .an-grid    { grid-template-columns:1fr; }
  }
  /* ── Final-requirements additions: auth, notifications, audit log ── */
  .acct-row.self { margin-bottom:14px; }
  .acct-row.nodev { background:var(--panel); border:1.5px dashed var(--accent); }
  .status-pill.nodev { background:transparent; border:1px solid var(--accent); color:var(--tx-accent); }
  .role-plain { font-family:var(--font-mono); font-size:13px; letter-spacing:1px; color:var(--text); padding:6px 12px; }
  .acct-filters { display:flex; flex-wrap:wrap; gap:10px; align-items:center; padding:12px 14px; margin-bottom:12px; border:1px solid var(--border); border-radius:12px; background:var(--surface); }
  .acct-search { flex:1 1 220px; min-width:180px; }
  .acct-chips { display:flex; gap:6px; flex-wrap:wrap; }
  .acct-chip { font:inherit; font-size:13px; padding:7px 12px; border-radius:8px; border:1px solid var(--border); background:transparent; color:var(--text); cursor:pointer; }
  .acct-chip b { margin-left:4px; }
  .acct-chip.nd { border-style:dashed; border-color:var(--accent); background:var(--panel); }
  .acct-chip.on { background:var(--accent); border-color:var(--accent); border-style:solid; color:#000; }
  .acct-sort { min-width:210px; }
  .acct-empty { padding:24px; text-align:center; color:var(--dim); font-size:14px; border:1px dashed var(--border); border-radius:12px; }
  .link-btn { font:inherit; font-size:13px; padding:7px 14px; border-radius:8px; border:1px solid var(--accent); background:var(--accent); color:#000; cursor:pointer; font-weight:600; }
  .acct-menu-wrap { position:relative; }
  .kebab { font:inherit; font-size:18px; line-height:1; width:38px; height:34px; border-radius:8px; border:1px solid var(--border); background:var(--surface); color:var(--text); cursor:pointer; }
  .acct-menu { position:absolute; right:0; top:calc(100% + 6px); z-index:30; min-width:200px; display:flex; flex-direction:column; padding:6px; border:1px solid var(--border); border-radius:10px; background:var(--surface); box-shadow:0 12px 30px rgba(0,0,0,.18); }
  .acct-menu button { font:inherit; font-size:14px; text-align:left; padding:9px 12px; border:none; border-radius:6px; background:transparent; color:var(--text); cursor:pointer; }
  .acct-menu button:hover:not(:disabled) { background:var(--panel); }
  .acct-menu button:disabled { color:var(--muted); cursor:not-allowed; }
  .acct-menu button.danger { color:var(--red); }
  .dev-dot { display:inline-block; width:8px; height:8px; border-radius:50%; background:var(--muted); margin-right:6px; vertical-align:middle; }
  .dev-dot.on { background:var(--accent); }
  .link-list { display:flex; flex-direction:column; gap:6px; margin-bottom:12px; }
  .link-opt { display:flex; align-items:center; gap:8px; padding:10px 12px; border:1px solid var(--border); border-radius:8px; cursor:pointer; font-size:14px; color:var(--text); }
  .link-opt.on { border-color:var(--accent); background:var(--panel); }
  .nodev-card { margin-bottom:16px; padding:14px 16px; border:1.5px dashed var(--accent); border-radius:12px; background:var(--panel); color:var(--text); font-size:14px; line-height:1.5; }
  .login-ok { padding:10px 12px; border-radius:8px; margin-bottom:16px; font-size:13px;
    background:rgba(16,185,129,.1); border:1px solid rgba(16,185,129,.35); color:var(--tx-accent); }
  .auth-info { font-size:14px; line-height:1.55; color:var(--text); margin-bottom:16px; }
  .auth-row-end { display:flex; justify-content:flex-end; margin:-6px 0 14px; }
  .auth-link { background:none; border:none; color:var(--tx-accent); cursor:pointer; font:inherit; font-size:13px; padding:0; text-decoration:underline; }
  .auth-link:disabled { color:var(--dim); cursor:default; text-decoration:none; }
  .auth-alt { margin-top:16px; text-align:center; font-size:13px; color:var(--dim); }
  .code-in { font-family:var(--font-mono); font-size:22px; letter-spacing:8px; text-align:center; }
  .notif-panel { width:380px; max-height:480px; }
  .notif-hdr { display:flex; justify-content:space-between; align-items:center; gap:8px; position:sticky; top:0; background:var(--surface); z-index:1; }
  .notif-tabs button { background:none; border:1px solid var(--border); color:var(--dim); border-radius:5px; padding:2px 8px; margin-left:4px; cursor:pointer; font-family:var(--font-mono); font-size:10px; }
  .notif-tabs button.on { border-color:var(--accent); color:var(--tx-accent); }
  .notif-readall { display:block; width:100%; text-align:left; padding:8px 14px; background:none; border:none; border-bottom:1px solid var(--border); color:var(--tx-accent); cursor:pointer; font-size:12px; font-family:var(--font-mono); }
  .notif-item { display:flex; gap:8px; align-items:flex-start; cursor:default; }
  .notif-item.unread { background:rgba(16,185,129,.06); }
  .notif-item.read .notif-title { color:var(--dim); font-weight:600; }
  .notif-main { flex:1; cursor:pointer; min-width:0; }
  .notif-title { color:var(--text); }
  .notif-item.nt-detection .notif-title, .notif-item.nt-alert .notif-title { color:var(--red); }
  .notif-msg { font-size:13px; color:var(--text); margin-top:3px; line-height:1.4; }
  .unread-dot { display:inline-block; width:7px; height:7px; border-radius:50%; background:var(--accent); margin-right:6px; vertical-align:middle; }
  .notif-toggle { flex-shrink:0; background:none; border:1px solid var(--border); color:var(--dim); border-radius:5px; padding:3px 7px; font-size:10px; font-family:var(--font-mono); cursor:pointer; }
  .notif-toggle:hover { border-color:var(--accent); color:var(--tx-accent); }
  .acct-note { font-size:12px; color:var(--dim); margin:-6px 0 14px; }
  .acct-result { position:relative; padding:12px 36px 12px 14px; margin-bottom:14px; border-radius:8px; font-size:13px; line-height:1.5;
    background:rgba(16,185,129,.08); border:1px solid rgba(16,185,129,.35); color:var(--text); }
  .acct-result.warn { background:rgba(251,146,60,.08); border-color:rgba(251,146,60,.4); }
  .acct-result-x { position:absolute; top:8px; right:10px; background:none; border:none; color:var(--dim); cursor:pointer; }
  .temp-pw { font-family:var(--font-mono); background:var(--panel); padding:2px 6px; border-radius:4px; color:var(--tx-accent); }
  .mini-pill { display:inline-block; margin-left:6px; font-size:9px; letter-spacing:1px; padding:1px 6px; border-radius:4px; font-family:var(--font-mono); }
  .mini-pill.warn { color:var(--orange); border:1px solid var(--orange); }
  .acct-mini-btn { margin-left:8px; background:none; border:none; color:var(--tx-accent); cursor:pointer; font-size:11px; text-decoration:underline; }
  .log-filters { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-bottom:14px; }
  .lf-q { flex:1 1 260px; }
  .lf-date { display:flex; align-items:center; gap:6px; font-size:11px; color:var(--dim); font-family:var(--font-mono); }
  .audit-table td.mono { font-family:var(--font-mono); font-size:12px; white-space:nowrap; }
  .audit-table td.desc { min-width:240px; color:var(--text); }
  .audit-table th, .audit-table td { padding-left:12px; }
  .role-chip, .st-chip { font-family:var(--font-mono); font-size:10px; letter-spacing:1px; padding:2px 7px; border-radius:4px; border:1px solid var(--border); text-transform:uppercase; white-space:nowrap; }
  .rc-admin { color:var(--yellow); border-color:var(--yellow); }
  .rc-user { color:var(--tx-accent); border-color:var(--teal); }
  .rc-device { color:var(--tx-accent); border-color:var(--accent); }
  .st-success { color:var(--tx-accent); border-color:var(--accent); }
  .st-failed { color:var(--red); border-color:var(--red); }
  .st-warning, .st-pending { color:var(--orange); border-color:var(--orange); }
  .log-pager { display:flex; align-items:center; justify-content:flex-end; gap:10px; margin-top:12px; font-size:12px; color:var(--dim); font-family:var(--font-mono); }
  @media (max-width: 640px) {
    .notif-panel { width:auto; }
    .log-filters > * { flex:1 1 100%; }
  }
`;

const stEl = document.createElement("style");
stEl.textContent = css;
document.head.appendChild(stEl);

// ── Constants ─────────────────────────────────────────────────────────────────
const TRIGGER_TYPES = ["lights", "audio", "pepper", "last", "vibrate"];
const TYPE_META = {
  lights: { label: "Lights",     icon: "💡", cls: "tbl",  color: "#10B981" },
  audio:  { label: "Ultrasonic", icon: "📡", cls: "tba",  color: "#FCD34D" },
  pepper: { label: "Diffuser",   icon: "💨", cls: "tbp",  color: "#6EE7B7" },
  last:   { label: "Horn",       icon: "📢", cls: "tblr", color: "#F87171" },
  vibrate:{ label: "Vibrate",    icon: "📳", cls: "tbv",  color: "#A78BFA" },
  capture:{ label: "Test Capture",icon: "📸", cls: "tbc", color: "#38BDF8" },
};
const AUTO_SEQ = ["lights", "audio", "pepper"];

const APP_TZ = "Asia/Manila";
function fmtT(d) { return new Date(d).toLocaleTimeString("en-US", { timeZone: APP_TZ, hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true }); }
function fmtD(d) { return new Date(d).toLocaleDateString("en-GB", { timeZone: APP_TZ, day: "2-digit", month: "short" }); }
function fmtDT(d) { return new Date(d).toLocaleString("en-US", { timeZone: APP_TZ, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }); }
function statusBadge(status) {
  if (status === "ok") return <span className="sok">● OK</span>;
  if (status === "fail") return <span className="sfail">✕ FAIL</span>;
  return <span className="spending">◌ PENDING</span>;
}

// ── Eye / Eye-off icons (inline SVG, no new dependencies) ───────────────────
function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
function EyeOffIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-7 0-11-7-11-7a18.6 18.6 0 0 1 5.06-5.94M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 7 11 7a18.6 18.6 0 0 1-2.16 3.19M14.12 14.12a3 3 0 1 1-4.24-4.24" />
      <path d="M1 1l22 22" />
    </svg>
  );
}

// ── Password input with reveal toggle (used for every password field) ──────
function PasswordField({ value, onChange, placeholder, onKeyDown, className = "login-in", error }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="pwd-wrap">
      <input
        className={`${className} ${error ? "err" : ""}`}
        type={visible ? "text" : "password"}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        onKeyDown={onKeyDown}
      />
      <button
        type="button"
        className="pwd-eye"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        tabIndex={-1}
      >
        {visible ? <EyeOffIcon /> : <EyeIcon />}
      </button>
    </div>
  );
}

// ── Landing ───────────────────────────────────────────────────────────────────
function LandingPage({ onLogin, onRegister, theme, onToggleTheme }) {
  const [shot, setShot] = useState(null);
  const [navOpen, setNavOpen] = useState(false);
  const NAV = [["about", "About"], ["features", "Features"], ["screenshots", "Screenshots"], ["demo", "Demo"], ["requirements", "Requirements"], ["get-started", "Get Started"], ["team", "Team"]];
  const SHOTS = [
    { src: "/screens/dashboard.jpg", t: "Dashboard", d: "User view: detection status, counters, 24-hour trigger chart, recent activity" },
    { src: "/screens/notifications.jpg", t: "Real-time notifications", d: "User view: alerts arrive without refreshing; mark read or unread" },
    { src: "/screens/triggers.jpg", t: "Triggers", d: "User view: arm or disarm each deterrent and test-fire it" },
    { src: "/screens/activity-photos.jpg", t: "Detection photos", d: "User view: every detection photographed with time and confidence" },
    { src: "/screens/analytics.jpg", t: "Analytics", d: "User view: detection frequency, confidence, deterrent distribution, CSV export" },
    { src: "/screens/admin-panel.jpg", t: "Admin Panel", d: "Administrator view: search, filter and sort accounts, link devices, temporary passwords" },
    { src: "/screens/activity-logs.jpg", t: "Activity Logs", d: "Administrator view: searchable, read-only audit trail" },
    { src: "/screens/device-reports.jpg", t: "Device Reports", d: "Administrator view: weekly device report snapshots" },
  ];
  const FEATURES = [
    { i: "🎯", t: "YOLOv8 Detection", d: "A YOLOv8n model trained on rat images runs real-time inference on the Raspberry Pi camera." },
    { i: "🔊", t: "Multi-Sensory Deterrence", d: "Lights, 40 kHz ultrasonic sound, a peppermint diffuser, a horn, and vibration — no chemicals or poison." },
    { i: "🔀", t: "Randomized Response", d: "Each detection fires a different deterrent from the last one, so rats cannot adapt to a pattern." },
    { i: "📸", t: "Photo Capture", d: "Every detection is photographed and stored with its time and confidence score." },
    { i: "🔔", t: "Real-Time Notifications", d: "Detections, device status, and account events appear instantly, with read and unread tracking." },
    { i: "📊", t: "Reports & Analytics", d: "Detection trends, deterrence results, CSV exports, and weekly device reports." },
    { i: "🔐", t: "Secure Accounts", d: "Email verification, temporary passwords for new accounts, and password reset by email." },
    { i: "📝", t: "Audit Trail", d: "Every important action is logged with user, role, module, time, and status, and cannot be edited." },
    { i: "🔗", t: "Device Pairing", d: "Link your Raspberry Pi to your account with its device code when you register." },
  ];
  return (
    <div className="landing">
      <div className="land-bg" /><div className="grid-ov" />
      <nav className="land-nav">
        <a className="land-brand" href="#top"><span className="pdot" style={{ background: "var(--accent)" }} /> RATAVERT</a>
        <div className={`land-menu ${navOpen ? "open" : ""}`}>
          {NAV.map(([id, l]) => <a key={id} href={`#${id}`} onClick={() => setNavOpen(false)}>{l}</a>)}
        </div>
        <div className="land-btns">
          <button className="theme-toggle" onClick={onToggleTheme}>{theme === "dark" ? "☀ Light" : "☾ Dark"}</button>
          <button className="lbtn lbtn-ghost" onClick={onLogin}>Sign In</button>
          <button className="lbtn lbtn-solid" onClick={onRegister}>Get Started</button>
          <button className="land-burger" aria-label="Menu" onClick={() => setNavOpen((o) => !o)}>{navOpen ? "✕" : "☰"}</button>
        </div>
      </nav>

      <section className="land-hero" id="top">
        <div className="eyebrow"><span className="pdot" />IoT · YOLOv8 · Raspberry Pi</div>
        <h1 className="hero-title">RatAvert</h1>
        <p className="hero-tag">An IoT-Powered Smart Rat Deterrence and Prevention System</p>
        <p className="hero-sub">Detects rats in real time with a camera and AI, drives them away with a randomized, chemical-free deterrent, and shows every detection on your dashboard the moment it happens.</p>
        <div className="hero-cta">
          <button className="cta-p" onClick={onRegister}>Open RatAvert — create a free account</button>
          <a className="lbtn lbtn-ghost land-a0" href="#demo">▶ Watch the demo</a>
        </div>
        <div className="hero-shot">
          <div className="hs-bar"><span /><span /><span /><em>ratavert.me — Dashboard</em></div>
          <img src="/screens/dashboard.jpg" alt="RatAvert dashboard screenshot" loading="eager" />
        </div>
      </section>

      <section className="land-sec" id="about">
        <div className="land-sec-lbl">About the system</div>
        <div className="land-about">
          <div className="feat"><div className="feat-title">The problem</div>
            <div className="feat-desc">Rats spread leptospirosis and other zoonotic diseases and damage food and property. Traps and poisons need constant checking and pose risks to people, pets, and other animals.</div></div>
          <div className="feat"><div className="feat-title">Purpose and objectives</div>
            <div className="feat-desc">To detect rats automatically within a 0.5–2 m range, respond with a deterrent in about two seconds, and record every detection and response so owners can see what happens and when.</div></div>
          <div className="feat"><div className="feat-title">Intended users and beneficiaries</div>
            <div className="feat-desc">Households, stores, and food establishments in Davao del Norte that want chemical-free rat prevention, and administrators who manage accounts and monitor devices.</div></div>
        </div>
      </section>

      <section className="land-sec" id="features">
        <div className="land-sec-lbl">System features</div>
        <div className="land-about">
          {FEATURES.map((f) => (
            <div className="feat" key={f.t}><span className="feat-icon" aria-hidden="true">{f.i}</span><div className="feat-title">{f.t}</div><div className="feat-desc">{f.d}</div></div>
          ))}
        </div>
      </section>

      <section className="land-sec" id="screenshots">
        <div className="land-sec-lbl">Application screenshots</div>
        <div className="shot-grid">
          {SHOTS.map((s) => (
            <button className="shot-card" key={s.src} onClick={() => setShot(s)}>
              <img src={s.src} alt={`${s.t} screenshot`} loading="lazy" />
              <span className="shot-t">{s.t}</span><span className="shot-d">{s.d}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="land-sec" id="demo">
        <div className="land-sec-lbl">System demo video</div>
        <div className="demo-wrap">
          <video className="demo-video" controls preload="metadata" poster="/screens/dashboard.jpg">
            <source src="/RatAvert_DemoVideo.mp4" type="video/mp4" />
          </video>
          <a className="land-link" href="/RatAvert_DemoVideo.mp4" target="_blank" rel="noopener noreferrer">Open the video in a new tab ↗</a>
        </div>
      </section>

      <section className="land-sec" id="requirements">
        <div className="land-sec-lbl">System requirements</div>
        <div className="req-table">
          <div><b>Supported systems</b><span>Windows 10 or 11, macOS 12 or later, Linux, Android 10 or later, iOS/iPadOS 15 or later</span></div>
          <div><b>Supported browsers</b><span>Current Google Chrome, Microsoft Edge, Mozilla Firefox, or Safari with JavaScript enabled</span></div>
          <div><b>Hardware (to use the website)</b><span>Any desktop, laptop, tablet, or phone with at least 2 GB RAM and a 360 px or wider screen; no storage or installation needed</span></div>
          <div><b>Internet</b><span>A stable connection; live updates use a secure WebSocket connection</span></div>
          <div><b>Email</b><span>A working email address for verification codes and password resets</span></div>
          <div><b>RatAvert device</b><span>Raspberry Pi 4 (8 GB) with 64-bit Raspberry Pi OS and camera, ESP32-S3 deterrent unit, Wi-Fi or Ethernet internet access</span></div>
        </div>
      </section>

      <section className="land-sec" id="get-started">
        <div className="land-sec-lbl">Access and installation</div>
        <div className="land-about">
          <div className="feat">
            <div className="feat-title">Open RatAvert — Version 1.0 (December 2026)</div>
            <div className="feat-desc">RatAvert runs in your browser, so there is nothing to download or install.</div>
            <ol className="land-steps">
              <li>Select <b>Get Started</b> and enter a username, email, and password.</li>
              <li>Type the 6-digit code sent to your email to verify it.</li>
              <li>You are signed in to your dashboard. Next time, select <b>Sign In</b>.</li>
              <li>Optional: on a phone, use your browser's <b>Add to Home Screen</b> for one-tap access.</li>
            </ol>
            <button className="cta-p" onClick={onRegister} style={{ marginTop: 12 }}>Open RatAvert</button>
          </div>
          <div className="feat">
            <div className="feat-title">User manual and guides</div>
            <div className="feat-desc">Step-by-step instructions for users and administrators, plus troubleshooting for common issues.</div>
            <a className="lbtn lbtn-ghost land-a" href="/RatAvert_UserManual.pdf" target="_blank" rel="noopener noreferrer">Download the user manual (PDF)</a>
            <a className="land-link" href="https://github.com/Denn88/ratavert2026#installation-and-configuration" target="_blank" rel="noopener noreferrer">Installation and setup guide (GitHub) ↗</a>
          </div>
          <div className="feat">
            <div className="feat-title">Source code</div>
            <div className="feat-desc">Frontend, backend, database schema, and Raspberry Pi client, with configuration instructions.</div>
            <a className="lbtn lbtn-ghost land-a" href="https://github.com/Denn88/ratavert2026" target="_blank" rel="noopener noreferrer">View on GitHub</a>
          </div>
        </div>
      </section>

      <section className="land-sec" id="team">
        <div className="land-sec-lbl">Development team</div>
        <div className="land-about">
          {[
            { n: "Vince Francis B. Quita", r: "Project Manager — plans and coordinates the project, documentation, and deployment" },
            { n: "Jamalee Qym Talento", r: "Programmer / Hardware Integration — Raspberry Pi, ESP32, and deterrent hardware" },
            { n: "Deniele Therese C. Lodovice", r: "Data Analyst — dataset, model evaluation, and reports" },
          ].map((m) => (
            <div className="feat" key={m.n}><div className="feat-title">{m.n}</div><div className="feat-desc">{m.r}</div></div>
          ))}
        </div>
        <div className="land-inst">Bachelor of Science in Information Technology · Institute of Computing · Davao del Norte State College, New Visayas, Panabo City</div>
      </section>

      <footer className="land-foot">
        <div className="land-foot-brand"><span className="pdot" style={{ background: "var(--accent)", marginRight: 8 }} />RATAVERT · DNSC · BSIT 2026</div>
        <div className="land-foot-links">
          {NAV.map(([id, l]) => <a key={id} href={`#${id}`}>{l}</a>)}
          <a href="/RatAvert_UserManual.pdf" target="_blank" rel="noopener noreferrer">Manual</a>
          <a href="https://github.com/Denn88/ratavert2026" target="_blank" rel="noopener noreferrer">GitHub</a>
        </div>
        <div className="land-foot-copy">© 2026 RatAvert. All rights reserved. · Support: <a href="https://github.com/Denn88/ratavert2026/issues" target="_blank" rel="noopener noreferrer">report an issue on GitHub</a> or contact your RatAvert administrator</div>
      </footer>

      {shot && (
        <div className="modal-back" onClick={() => setShot(null)}>
          <div className="shot-modal" onClick={(e) => e.stopPropagation()}>
            <img src={shot.src} alt={`${shot.t} screenshot`} />
            <div className="shot-cap"><b>{shot.t}</b> — {shot.d}</div>
            <button className="deact-btn" onClick={() => setShot(null)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Auth screens: shared frame ────────────────────────────────────────────────
function AuthFrame({ theme, onToggleTheme, subtitle, children }) {
  return (
    <div className="login-wrap">
      <div className="login-bg" /><div className="grid-ov" style={{ opacity: 0.4 }} />
      <button className="theme-toggle" style={{ position: "absolute", top: 24, right: 24, zIndex: 6 }} onClick={onToggleTheme}>{theme === "dark" ? "☀ Light" : "☾ Dark"}</button>
      <div className="login-card">
        <div className="login-brand"><span className="pdot" style={{ background: "var(--accent)" }} />RATAVERT</div>
        <div className="login-sub">{subtitle}</div>
        {children}
      </div>
    </div>
  );
}
const PW_RULE = "Min. 8 characters, letters + numbers";
function pwProblem(p) {
  if (p.length < 8) return "Password must be at least 8 characters.";
  if (!/[A-Za-z]/.test(p) || !/[0-9]/.test(p)) return "Password must contain both letters and numbers.";
  return "";
}

// ── Login ─────────────────────────────────────────────────────────────────────
function LoginPage({ onSuccess, onBack, onRegister, onForgot, onNeedVerify, notice, theme, onToggleTheme }) {
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  async function doLogin() {
    setErr("");
    if (!user || !pass) { setErr("Enter your username or email and your password."); return; }
    setLoading(true);
    try {
      const { token, user: acc } = await api.login(user.trim().toLowerCase(), pass);
      onSuccess(token, acc);
    } catch (e) {
      if (e.code === "EMAIL_NOT_VERIFIED" && e.data?.email) { onNeedVerify(e.data.email); return; }
      setErr(e.message || "Invalid credentials.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthFrame theme={theme} onToggleTheme={onToggleTheme} subtitle="// SECURE ACCESS · MONITORING SYSTEM">
      {notice && <div className="login-ok">{notice}</div>}
      {err && <div className="login-err">{err}</div>}
      <div className="login-field">
        <label className="login-lbl">Username or email</label>
        <input className={`login-in ${err ? "err" : ""}`} placeholder="Username or email" autoComplete="username"
          value={user} onChange={(e) => { setUser(e.target.value); setErr(""); }}
          onKeyDown={(e) => e.key === "Enter" && doLogin()} />
      </div>
      <div className="login-field">
        <label className="login-lbl">Password</label>
        <PasswordField value={pass} placeholder="Password" error={!!err}
          onChange={(e) => { setPass(e.target.value); setErr(""); }}
          onKeyDown={(e) => e.key === "Enter" && doLogin()} />
      </div>
      <div className="auth-row-end"><button className="auth-link" onClick={onForgot}>Forgot password?</button></div>
      <button className="login-btn" onClick={doLogin} disabled={loading}>
        {loading ? <><div className="spin" />Authenticating…</> : "→ Sign In"}
      </button>
      <div className="auth-alt">No account yet? <button className="auth-link" onClick={onRegister}>Create an account</button></div>
      <button className="login-back" onClick={onBack}>← Back to landing page</button>
    </AuthFrame>
  );
}

// ── Register ──────────────────────────────────────────────────────────────────
function RegisterPage({ onRegistered, onLogin, theme, onToggleTheme }) {
  const [f, setF] = useState({ username: "", email: "", password: "", confirm: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setErr(""); };

  async function submit() {
    const username = f.username.trim().toLowerCase();
    const email = f.email.trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) { setErr("Username must be 3–32 characters: letters, numbers, dot, dash or underscore."); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { setErr("Enter a valid email address."); return; }
    const p = pwProblem(f.password); if (p) { setErr(p); return; }
    if (f.password !== f.confirm) { setErr("Passwords don't match."); return; }
    setBusy(true);
    try {
      const r = await api.register({ username, email, password: f.password });
      onRegistered(r.email, r.emailSent);
    } catch (e) {
      setErr(e.message || "Registration failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthFrame theme={theme} onToggleTheme={onToggleTheme} subtitle="// CREATE ACCOUNT · EMAIL VERIFICATION REQUIRED">
      {err && <div className="login-err">{err}</div>}
      <div className="login-field"><label className="login-lbl">Username</label>
        <input className="login-in" placeholder="e.g. juandelacruz" value={f.username} onChange={set("username")} autoComplete="username" /></div>
      <div className="login-field"><label className="login-lbl">Email address</label>
        <input className="login-in" type="email" placeholder="you@example.com" value={f.email} onChange={set("email")} autoComplete="email" /></div>
      <div className="login-field"><label className="login-lbl">Password</label>
        <PasswordField value={f.password} placeholder={PW_RULE} onChange={set("password")} /></div>
      <div className="login-field"><label className="login-lbl">Confirm password</label>
        <PasswordField value={f.confirm} placeholder="Repeat password" onChange={set("confirm")} onKeyDown={(e) => e.key === "Enter" && submit()} /></div>
      <button className="login-btn" onClick={submit} disabled={busy}>{busy ? <><div className="spin" />Creating account…</> : "Create Account"}</button>
      <div className="auth-alt">Already registered? <button className="auth-link" onClick={onLogin}>Sign in</button></div>
    </AuthFrame>
  );
}

// ── Verify email (6-digit code) ───────────────────────────────────────────────
function useCooldown(seconds) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => { if (left <= 0) return; const t = setTimeout(() => setLeft((v) => v - 1), 1000); return () => clearTimeout(t); }, [left]);
  return [left, () => setLeft(seconds)];
}
function VerifyEmailPage({ email, sendFailed, onVerified, onLogin, theme, onToggleTheme }) {
  const [code, setCode] = useState("");
  const [err, setErr] = useState(sendFailed ? "We could not send the email. Select Resend code." : "");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [left, restart] = useCooldown(sendFailed ? 0 : 60);

  async function verify() {
    setErr(""); setMsg("");
    if (!/^\d{6}$/.test(code.trim())) { setErr("Enter the 6-digit code from the email."); return; }
    setBusy(true);
    try {
      const { token, user } = await api.verifyEmail(email, code.trim());
      onVerified(token, user);
    } catch (e) { setErr(e.message || "Verification failed."); }
    finally { setBusy(false); }
  }
  async function resend() {
    setErr(""); setMsg("");
    try { await api.resendVerification(email); setMsg("A new code was sent. Older codes no longer work."); restart(); }
    catch (e) { setErr(e.message); }
  }

  return (
    <AuthFrame theme={theme} onToggleTheme={onToggleTheme} subtitle="// VERIFY YOUR EMAIL ADDRESS">
      <div className="auth-info">We sent a 6-digit code to <b>{email}</b>. It expires in 15 minutes and works only once. Check your spam folder if it isn't in your inbox.</div>
      {msg && <div className="login-ok">{msg}</div>}
      {err && <div className="login-err">{err}</div>}
      <div className="login-field"><label className="login-lbl">Verification code</label>
        <input className="login-in code-in" inputMode="numeric" maxLength={6} placeholder="000000" value={code}
          onChange={(e) => { setCode(e.target.value.replace(/\D/g, "")); setErr(""); }} onKeyDown={(e) => e.key === "Enter" && verify()} /></div>
      <button className="login-btn" onClick={verify} disabled={busy}>{busy ? <><div className="spin" />Verifying…</> : "Verify Email"}</button>
      <div className="auth-alt">Didn't get it? <button className="auth-link" onClick={resend} disabled={left > 0}>{left > 0 ? `Resend code in ${left}s` : "Resend code"}</button></div>
      <button className="login-back" onClick={onLogin}>← Back to sign in</button>
    </AuthFrame>
  );
}

// ── Forgot / reset password ───────────────────────────────────────────────────
function ForgotPasswordPage({ onDone, onLogin, theme, onToggleTheme }) {
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [left, restart] = useCooldown(0);

  async function sendCode() {
    setErr(""); setMsg("");
    const e = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) { setErr("Enter the email address of your account."); return; }
    setBusy(true);
    try { const r = await api.forgotPassword(e); setMsg(r.message); setStep(2); restart(); }
    catch (x) { setErr(x.message); }
    finally { setBusy(false); }
  }
  async function reset() {
    setErr(""); setMsg("");
    if (!/^\d{6}$/.test(code.trim())) { setErr("Enter the 6-digit code from the email."); return; }
    const p = pwProblem(pw); if (p) { setErr(p); return; }
    if (pw !== pw2) { setErr("Passwords don't match."); return; }
    setBusy(true);
    try { await api.resetPassword(email.trim().toLowerCase(), code.trim(), pw); onDone(); }
    catch (x) { setErr(x.message); }
    finally { setBusy(false); }
  }

  return (
    <AuthFrame theme={theme} onToggleTheme={onToggleTheme} subtitle="// FORGOT PASSWORD · RESET BY EMAIL">
      {msg && <div className="login-ok">{msg}</div>}
      {err && <div className="login-err">{err}</div>}
      {step === 1 ? (
        <>
          <div className="auth-info">Enter the email address of your account. We will email you a 6-digit reset code.</div>
          <div className="login-field"><label className="login-lbl">Email address</label>
            <input className="login-in" type="email" placeholder="you@example.com" value={email} onChange={(e) => { setEmail(e.target.value); setErr(""); }} onKeyDown={(e) => e.key === "Enter" && sendCode()} /></div>
          <button className="login-btn" onClick={sendCode} disabled={busy}>{busy ? <><div className="spin" />Sending…</> : "Send Reset Code"}</button>
        </>
      ) : (
        <>
          <div className="login-field"><label className="login-lbl">Reset code</label>
            <input className="login-in code-in" inputMode="numeric" maxLength={6} placeholder="000000" value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, "")); setErr(""); }} /></div>
          <div className="login-field"><label className="login-lbl">New password</label>
            <PasswordField value={pw} placeholder={PW_RULE} onChange={(e) => { setPw(e.target.value); setErr(""); }} /></div>
          <div className="login-field"><label className="login-lbl">Confirm new password</label>
            <PasswordField value={pw2} placeholder="Repeat new password" onChange={(e) => { setPw2(e.target.value); setErr(""); }} onKeyDown={(e) => e.key === "Enter" && reset()} /></div>
          <button className="login-btn" onClick={reset} disabled={busy}>{busy ? <><div className="spin" />Saving…</> : "Reset Password"}</button>
          <div className="auth-alt">No email? <button className="auth-link" onClick={sendCode} disabled={left > 0 || busy}>{left > 0 ? `Resend code in ${left}s` : "Resend code"}</button></div>
        </>
      )}
      <button className="login-back" onClick={onLogin}>← Back to sign in</button>
    </AuthFrame>
  );
}

// ── Forced password change (administrator-created accounts, first sign-in) ──
function ForcePasswordChangePage({ username, onChanged, onSignOut, theme, onToggleTheme }) {
  const [cur, setCur] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit() {
    setErr("");
    if (!cur) { setErr("Enter the temporary password from your email."); return; }
    const p = pwProblem(pw); if (p) { setErr(p); return; }
    if (pw !== pw2) { setErr("Passwords don't match."); return; }
    setBusy(true);
    try { const r = await api.changePassword(cur, pw); onChanged(r.token, r.user); }
    catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  }
  return (
    <AuthFrame theme={theme} onToggleTheme={onToggleTheme} subtitle="// FIRST SIGN-IN · PASSWORD CHANGE REQUIRED">
      <div className="auth-info">Welcome, <b>{username}</b>. Your account was created by an administrator with a temporary password. Create your own password to continue; the temporary password will stop working.</div>
      {err && <div className="login-err">{err}</div>}
      <div className="login-field"><label className="login-lbl">Temporary password</label>
        <PasswordField value={cur} placeholder="From your email" onChange={(e) => { setCur(e.target.value); setErr(""); }} /></div>
      <div className="login-field"><label className="login-lbl">New password</label>
        <PasswordField value={pw} placeholder={PW_RULE} onChange={(e) => { setPw(e.target.value); setErr(""); }} /></div>
      <div className="login-field"><label className="login-lbl">Confirm new password</label>
        <PasswordField value={pw2} placeholder="Repeat new password" onChange={(e) => { setPw2(e.target.value); setErr(""); }} onKeyDown={(e) => e.key === "Enter" && submit()} /></div>
      <button className="login-btn" onClick={submit} disabled={busy}>{busy ? <><div className="spin" />Saving…</> : "Set My Password"}</button>
      <button className="login-back" onClick={onSignOut}>← Sign out</button>
    </AuthFrame>
  );
}

// ── Charts ────────────────────────────────────────────────────────────────────
function LineChart({ data }) {
  const W = 600, H = 140, p = { t: 8, r: 8, b: 26, l: 26 };
  const iW = W - p.l - p.r, iH = H - p.t - p.b, n = data.length;
  const mx = Math.max(...data.flatMap((d) => [d.lights, d.audio, d.pepper, d.last, d.vibrate || 0]), 1);
  const pts = (k) => data.map((d, i) => [p.l + (i / (n - 1)) * iW, p.t + iH - (d[k] / mx) * iH]);
  const path = (k) => pts(k).map((pt, i) => `${i === 0 ? "M" : "L"} ${pt[0].toFixed(1)} ${pt[1].toFixed(1)}`).join(" ");
  const area = (k) => { const pp = pts(k); return pp.map((pt, i) => `${i === 0 ? "M" : "L"} ${pt[0].toFixed(1)} ${pt[1].toFixed(1)}`).join(" ") + ` L ${(p.l + iW).toFixed(1)} ${(p.t + iH).toFixed(1)} L ${p.l.toFixed(1)} ${(p.t + iH).toFixed(1)} Z`; };
  if (n < 2) return <div style={{ color: "var(--dim)", fontSize: 13, textAlign: "center", padding: "50px 0" }}>Not enough data yet.</div>;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "100%", display: "block" }}>
      <defs>{Object.entries(TYPE_META).map(([k, m]) => (
        <linearGradient key={k} id={`lg${k}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={m.color} stopOpacity=".3" />
          <stop offset="100%" stopColor={m.color} stopOpacity="0" />
        </linearGradient>
      ))}</defs>
      {[.25, .5, .75, 1].map((f) => <line key={f} x1={p.l} y1={p.t + iH * (1 - f)} x2={p.l + iW} y2={p.t + iH * (1 - f)} stroke="var(--border)" strokeWidth="1" />)}
      {Object.keys(TYPE_META).map((k) => <path key={k} d={area(k)} fill={`url(#lg${k})`} />)}
      {Object.entries(TYPE_META).map(([k, m]) => <path key={k} d={path(k)} fill="none" stroke={m.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />)}
      {[0, 4, 8, 12, 16, 20, n - 1].map((i) => (
        <text key={i} x={p.l + (i / (n - 1)) * iW} y={H - 5} textAnchor="middle" fill="var(--dim)" fontSize="10" fontFamily="Space Mono,monospace">{data[i]?.label}</text>
      ))}
    </svg>
  );
}
function DonutChart({ totals }) {
  const total = Object.values(totals).reduce((a, b) => a + b, 0) || 1;
  const keys = Object.keys(totals); let cur = 0;
  const r = 36, cx = 46, cy = 46, circ = 2 * Math.PI * r;
  const segs = keys.map((k) => { const f = totals[k] / total; const s = { key: k, off: cur, dash: f * circ }; cur += f * circ; return s; });
  return (
    <div>
      <div className="donut-ring">
        <svg viewBox="0 0 92 92" className="donut" width="90" height="90">
          <circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--border)" strokeWidth="9" />
          {segs.map((s) => <circle key={s.key} cx={cx} cy={cy} r={r} fill="none" stroke={TYPE_META[s.key].color} strokeWidth="9" strokeDasharray={`${s.dash} ${circ - s.dash}`} strokeDashoffset={-s.off} />)}
        </svg>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
        {keys.map((k) => (
          <div key={k} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "13px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "7px" }}>
              <div style={{ width: "7px", height: "7px", borderRadius: "2px", background: TYPE_META[k].color }} />
              <span style={{ color: "var(--dim)" }}>{TYPE_META[k].label}</span>
            </div>
            <span style={{ fontFamily: "var(--font-mono)", fontWeight: 700, color: "var(--text)" }}>{totals[k]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function RatAlert({ onDismiss }) {
  return (
    <div className="rat-alert">
      <div className="rat-msg">⚠ RAT DETECTED — DETERRENT ACTIVATED</div>
      <button className="dismiss" onClick={onDismiss}>✕ CLEAR</button>
    </div>
  );
}

function AccessDenied() {
  return (
    <div className="access-denied">
      <div className="ad-title">ACCESS DENIED</div>
      <div className="ad-sub">You don't have permission to view this page.<br />Contact an administrator.</div>
    </div>
  );
}

// ── Dashboard Page ────────────────────────────────────────────────────────────
// Note: admin now sees the same full Dashboard (stats bar, metrics, charts,
// recent activity) as a regular user — Device Reports and Admin Panel remain
// available as separate sidebar items for account/device management.

// ── Device Reports (admin) ───────────────────────────────────────────────────
// This replaces the old single "Weekly Report" page. It keeps the existing
// weekly snapshots (weekly_reports table, generated every Sunday 00:00,
// fetched via api.getWeeklyReports()) as the WEEKLY tab exactly as before,
// and adds a MONTHLY tab that groups those same per-device weekly snapshots
// by calendar month — no backend/schema change needed since every field the
// monthly rollup needs (device_owner, device_ip, detections_total,
// detections_escalated, period_since/until, generated_at) is already stored
// per weekly snapshot.
function DeviceReportsPage() {
  const [range, setRange] = useState("weekly"); // "weekly" | "monthly"
  const [reports, setReports] = useState(null);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null); // null | "loading" | full report object
  const [detailError, setDetailError] = useState(null);
  const [generating, setGenerating] = useState(false);

  function loadList() {
    api.getWeeklyReports().then(setReports).catch((e) => setError(e.message || "Failed to load"));
  }
  useEffect(() => { loadList(); }, []);

  function openDetail(id) {
    setDetailError(null);
    setSelected("loading");
    api.getWeeklyReportDetail(id).then(setSelected).catch((e) => { setDetailError(e.message || "Failed to load"); setSelected(null); });
  }

  async function generateNow() {
    setGenerating(true);
    try { await api.generateWeeklyReportNow(); loadList(); }
    catch (e) { setError(e.message || "Failed to generate"); }
    finally { setGenerating(false); }
  }

  // Group the stored weekly snapshots by (device_owner, calendar month of
  // period_since) to produce a maintenance-friendly monthly rollup per device.
  function buildMonthlyRows(list) {
    const byKey = new Map();
    list.forEach((r) => {
      const d = new Date(r.period_since);
      const monthKey = `${r.device_owner || "—"}::${d.getFullYear()}-${d.getMonth()}`;
      if (!byKey.has(monthKey)) {
        byKey.set(monthKey, {
          key: monthKey,
          device_owner: r.device_owner,
          device_ip: r.device_ip,
          monthLabel: d.toLocaleDateString(undefined, { month: "long", year: "numeric" }),
          detections_total: 0,
          detections_escalated: 0,
          reportCount: 0,
          lastSeen: r.generated_at,
        });
      }
      const row = byKey.get(monthKey);
      row.detections_total += r.detections_total || 0;
      row.detections_escalated += r.detections_escalated || 0;
      row.reportCount += 1;
      row.device_ip = r.device_ip || row.device_ip;
      if (new Date(r.generated_at) > new Date(row.lastSeen)) row.lastSeen = r.generated_at;
    });
    return Array.from(byKey.values()).sort((a, b) => new Date(b.lastSeen) - new Date(a.lastSeen));
  }

  // ── Level 2: weekly report detail (unchanged) ────────────────────────────
  if (selected) {
    if (selected === "loading") return <div className="lcard" style={{ padding: 20, color: "var(--dim)" }}>Loading report…</div>;
    if (detailError) return <div className="lcard" style={{ padding: 20, color: "var(--red)" }}>⚠ {detailError}</div>;
    const r = selected;
    return (
      <>
        <div className="lcard" style={{ padding: "14px 18px", marginBottom: 16, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <button className="dr-btn" onClick={() => setSelected(null)}>← Back to reports</button>
          <button className="dr-btn" onClick={() => window.print()}>Print</button>
        </div>
        <div className="status-bar">
          {[
            { label: "Account",     val: r.device_owner || "—", sub: "IoT device owner" },
            { label: "Device IP",   val: r.device_ip || "—", sub: "at time of report" },
            { label: "Period",      val: `${new Date(r.period_since).toLocaleDateString()} – ${new Date(r.period_until).toLocaleDateString()}`, sub: "7-day window" },
            { label: "Detections",  val: r.detections_total, color: "var(--red)", sub: "rat events in this week" },
          ].map((s, i) => (
            <div key={i}><div className="si-label">{s.label}</div>
              <div className="si-val" style={{ color: s.color }}>{s.val}</div>
              <div className="si-sub">{s.sub}</div></div>
          ))}
        </div>
        <div className="lcard" style={{ marginTop: 16 }}>
          <div className="lhdr"><span style={{ fontFamily: "var(--font-mono)", fontSize: "11px", letterSpacing: "1.5px", textTransform: "uppercase", color: "var(--dim)" }}>Activity Log — This Report's Week</span></div>
          <table className="ltable">
            <thead><tr><th>Date</th><th>Time</th><th>Type</th><th>Status</th><th>Confidence</th><th>Detail</th></tr></thead>
            <tbody>
              {r.entries.length === 0 && <tr><td colSpan={6} style={{ textAlign: "center", color: "var(--dim)", padding: "26px", fontFamily: "var(--font-mono)", fontSize: "12px" }}>NO ACTIVITY THIS WEEK</td></tr>}
              {r.entries.map((l) => (
                <tr key={l.id}>
                  <td><span className="ts">{l.dateStr}</span></td>
                  <td><span className="ts">{l.tsStr}</span></td>
                  <td>{l.isRat ? <span className="tbadge tbd">RAT</span> : l.isLast ? <span className="tbadge tblr">HORN</span> : <span className={`tbadge ${TYPE_META[l.type]?.cls}`}>{TYPE_META[l.type]?.label || (l.type === "vibrate" ? "Vibrate" : l.type)}</span>}</td>
                  <td>{statusBadge(l.status)}</td>
                  <td style={{ fontSize: "12px", color: "var(--dim)" }}>{l.confidence != null ? Math.round(l.confidence * 100) + "%" : "—"}</td>
                  <td className="td-detail" style={{ fontSize: "12px", color: "var(--dim)" }}>{l.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    );
  }

  if (error) return <div className="lcard" style={{ padding: 20, color: "var(--red)" }}>⚠ Failed to load reports: {error}</div>;
  if (!reports) return <div className="lcard" style={{ padding: 20, color: "var(--dim)" }}>Loading device reports…</div>;

  const monthlyRows = buildMonthlyRows(reports);
  const rows = range === "weekly" ? reports : monthlyRows;

  const totalReports = rows.length;
  const totalDetections = rows.reduce((a, r) => a + (r.detections_total || 0), 0);
  const uniqueDevices = new Set(rows.map((r) => r.device_owner || "—")).size;
  const lastGenerated = rows.length
    ? rows.reduce((latest, r) => {
        const t = range === "weekly" ? r.generated_at : r.lastSeen;
        return !latest || new Date(t) > new Date(latest) ? t : latest;
      }, null)
    : null;
  const avgPerReport = totalReports ? Math.round(totalDetections / totalReports) : 0;

  // Chronological (oldest → newest), last 8 periods, for the bar chart.
  const chartRows = [...rows]
    .sort((a, b) => new Date(range === "weekly" ? a.generated_at : a.lastSeen) - new Date(range === "weekly" ? b.generated_at : b.lastSeen))
    .slice(-8);
  const chartMax = Math.max(...chartRows.map((r) => r.detections_total || 0), 1);
  const peakPeriod = Math.max(...rows.map((r) => r.detections_total || 0), 0);
  const latestPeriod = chartRows.length ? chartRows[chartRows.length - 1].detections_total || 0 : 0;
  const byAccount = new Map();
  rows.forEach((r) => { const k = r.device_owner || "—"; byAccount.set(k, (byAccount.get(k) || 0) + (r.detections_total || 0)); });
  const accountRows = Array.from(byAccount.entries()).sort((a, b) => b[1] - a[1]);
  const accountMax = Math.max(...accountRows.map((x) => x[1]), 1);

  return (
    <>
      <div className="dr-tabs">
        <button className={`dr-tab ${range === "weekly" ? "active" : ""}`} onClick={() => setRange("weekly")}>Weekly</button>
        <button className={`dr-tab ${range === "monthly" ? "active" : ""}`} onClick={() => setRange("monthly")}>Monthly</button>
      </div>

      <div className="status-bar">
        {[
          { label: "Report Type", val: range === "weekly" ? "WEEKLY" : "MONTHLY", color: "var(--tx-accent)", sub: range === "weekly" ? "7-day snapshots" : "grouped by month" },
          { label: "Total Detections", val: totalDetections, color: "var(--red)", sub: "across all periods" },
          { label: "Avg / Report", val: avgPerReport, color: "var(--orange)", sub: "detections" },
          { label: "Devices", val: uniqueDevices, color: "var(--tx-accent)", sub: "reporting accounts" },
          { label: "Last Generated", val: lastGenerated ? new Date(lastGenerated).toLocaleTimeString("en-US", { timeZone: APP_TZ, hour: "numeric", minute: "2-digit", hour12: true }) : "--:--", color: "var(--tx-accent)", sub: lastGenerated ? new Date(lastGenerated).toLocaleDateString() : "no reports yet" },
        ].map((s, i) => (
          <div key={i}><div className="si-label">{s.label}</div>
            <div className="si-val" style={{ color: s.color }}>{s.val}</div>
            <div className="si-sub">{s.sub}</div></div>
        ))}
      </div>

      <div className="metrics">
        {[
          { cls: "mc1", label: "Reports", val: totalReports, sub: <span className="badge bg">stored snapshots</span> },
          { cls: "mc2", label: "Latest Period", val: latestPeriod, sub: <span style={{ color: "var(--tx-accent)" }}>detections</span> },
          { cls: "mc3", label: "Peak Period", val: peakPeriod, sub: "most detections in one period" },
          { cls: "mc4", label: "Accounts", val: accountRows.length, sub: <span className="badge br">with a device</span> },
        ].map((m, i) => (
          <div key={i} className={`mc ${m.cls}`}>
            <div className="mc-lbl">{m.label}</div>
            <div className="mc-val">{m.val}</div>
            <div className="mc-sub">{m.sub}</div>
          </div>
        ))}
      </div>

      <div className="charts-row">
        <div className="cc">
          <div className="cc-hdr">
            <span className="cc-title">Detections — Recent {range === "weekly" ? "Weeks" : "Months"}</span>
            <div style={{ display: "flex", gap: "12px" }}>
              <span style={{ fontSize: "11px", fontFamily: "var(--font-mono)", color: "var(--red)", display: "flex", alignItems: "center", gap: "4px" }}><span style={{ width: 7, height: 7, borderRadius: 2, background: "var(--red)", display: "inline-block" }} />Detections</span>
            </div>
          </div>
          {chartRows.length === 0 ? (
            <div style={{ color: "var(--dim)", fontSize: 13, textAlign: "center", padding: "50px 0" }}>Not enough data yet.</div>
          ) : (
            <div className="week-bars">
              {chartRows.map((r, i) => (
                <div className="week-col" key={i}>
                  <div className="week-bar-pair">
                    <div className="week-bar" style={{ height: `${Math.round(((r.detections_total || 0) / chartMax) * 120) + 2}px`, background: "var(--red)" }} title={`${r.detections_total} detections`} />
                  </div>
                  <span className="week-lbl">
                    {range === "weekly" ? new Date(r.period_since).toLocaleDateString("en-GB", { day: "2-digit", month: "short" }) : (r.monthLabel || "").split(" ")[0].slice(0, 3)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="cc">
          <div className="cc-hdr"><span className="cc-title">Detections by Account</span></div>
          <div className="hbar-list">
            {accountRows.length === 0 && <div style={{ color: "var(--dim)", fontSize: 13, textAlign: "center", padding: "30px 0" }}>No reports yet.</div>}
            {accountRows.map(([name, val]) => (
              <div className="hbar-row" key={name}>
                <span className="hbar-icon-lbl">{name}</span>
                <div className="hbar-track"><div className="hbar-fill" style={{ width: `${Math.round((val / accountMax) * 100)}%`, background: "var(--accent)" }} /></div>
                <span className="hbar-val">{val}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="lcard">
        <div className="lhdr" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontFamily: "var(--font-mono)", fontSize: "11px", letterSpacing: "1.5px", textTransform: "uppercase", color: "var(--dim)" }}>{range === "weekly" ? "Weekly Device Reports" : "Monthly Device Reports"}</span>
          {range === "weekly" && <button className="dr-btn" onClick={generateNow} disabled={generating}>{generating ? "Generating…" : "+ Generate now"}</button>}
        </div>
        {range === "weekly" ? (
          <table className="ltable">
            <thead><tr><th>Account</th><th>Device</th><th>Period</th><th>Generated</th><th /></tr></thead>
            <tbody>
              {reports.length === 0 && <tr><td colSpan={5} style={{ textAlign: "center", color: "var(--dim)", padding: "26px", fontFamily: "var(--font-mono)", fontSize: "12px" }}>NO REPORTS YET — FIRST ONE GENERATES SUNDAY AT MIDNIGHT</td></tr>}
              {reports.map((r) => (
                <tr key={r.id}>
                  <td>{r.device_owner || "—"}</td>
                  <td style={{ fontSize: "12px", color: "var(--dim)" }}>{r.device_ip || "—"}</td>
                  <td style={{ fontSize: "12px", color: "var(--dim)" }}>{new Date(r.period_since).toLocaleDateString()} – {new Date(r.period_until).toLocaleDateString()}</td>
                  <td><span className="ts">{new Date(r.generated_at).toLocaleString()}</span></td>
                  <td><button className="dr-btn" onClick={() => openDetail(r.id)}>View Details →</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="ltable">
            <thead><tr><th>Account</th><th>Device</th><th>Month</th><th>Detections</th><th>Reports</th><th>Last Seen</th></tr></thead>
            <tbody>
              {monthlyRows.length === 0 && <tr><td colSpan={6} style={{ textAlign: "center", color: "var(--dim)", padding: "26px", fontFamily: "var(--font-mono)", fontSize: "12px" }}>NO MONTHLY DATA YET — ACCUMULATES FROM WEEKLY REPORTS</td></tr>}
              {monthlyRows.map((r) => (
                <tr key={r.key}>
                  <td>{r.device_owner || "—"}</td>
                  <td style={{ fontSize: "12px", color: "var(--dim)" }}>{r.device_ip || "—"}</td>
                  <td style={{ fontSize: "12px", color: "var(--dim)" }}>{r.monthLabel}</td>
                  <td style={{ color: "var(--red)", fontWeight: 700 }}>{r.detections_total}</td>
                  <td style={{ color: "var(--dim)" }}>{r.reportCount}</td>
                  <td><span className="ts">{new Date(r.lastSeen).toLocaleString()}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}

function Dashboard({ logs, chartData, enabled, counts, ratCount, detecting, rpiConnected, photoCount }) {
  const today = logs.filter((l) => { const d = new Date(); d.setHours(0, 0, 0, 0); return new Date(l.ts) >= d; }).length;
  const lastTs = logs[0];
  return (
    <>
      <div className="status-bar">
        {[
                    { label: "Detection",     val: !rpiConnected ? "INACTIVE" : detecting ? "SCANNING" : "STANDBY",   color: detecting && rpiConnected ? "var(--red)" : "var(--dim)",     sub: !rpiConnected ? "Pi offline" : detecting ? "Sensors active" : "Paused" },
          { label: "Rats Detected", val: ratCount,                                    color: "var(--red)",                                 sub: "total events" },
          { label: "Photos Saved",  val: photoCount,                                  color: "var(--tx-accent)",                                sub: "see Activity" },
          { label: "Raspberry Pi",  val: rpiConnected ? "ONLINE" : "OFFLINE",   color: rpiConnected ? "var(--tx-accent)" : "var(--red)",sub: rpiConnected ? "Reporting in" : "Not connected" },
          { label: "Last Update",  val: new Date().toLocaleTimeString("en-US", { timeZone: APP_TZ, hour: "numeric", minute: "2-digit", hour12: true }), color: "var(--tx-accent)", sub: "real-time" },
        ].map((s, i) => (
          <div key={i}><div className="si-label">{s.label}</div>
            <div className="si-val" style={{ color: s.color }}>{s.val}</div>
            <div className="si-sub">{s.sub}</div></div>
        ))}
      </div>
      <div className="metrics">
        {[
          { cls: "mc1", label: "Triggers Today", val: today, sub: <span className="badge bg">all sources</span> },
          { cls: "mc2", label: "Armed Devices",  val: Object.values(enabled).filter(Boolean).length, sub: <span style={{ color: "var(--tx-accent)" }}>of 5</span> },
          { cls: "mc3", label: "Last Trigger",   val: lastTs ? lastTs.tsStr : "--:--", sm: true, sub: lastTs ? (lastTs.isRat ? "Rat detected" : `${TYPE_META[lastTs.type]?.label || ""}`) : "—" },
          { cls: "mc4", label: "Rats Detected",  val: ratCount, sub: <span className="badge br">confirmed</span> },
        ].map((m, i) => (
          <div key={i} className={`mc ${m.cls}`}>
            <div className="mc-lbl">{m.label}</div>
            <div className="mc-val" style={{ fontSize: m.sm ? "18px" : undefined }}>{m.val}</div>
            <div className="mc-sub">{m.sub}</div>
          </div>
        ))}
      </div>
      <div className="charts-row">
        <div className="cc">
          <div className="cc-hdr">
            <span className="cc-title">Trigger Frequency — Last 24h</span>
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
              {Object.entries(TYPE_META).map(([k, m]) => (
               <span key={k} className={`tbadge ${m.cls}`}>
                  <span style={{ width: 7, height: 2, background: m.color, display: "inline-block", borderRadius: 1 }} />{m.label}
                </span>
              ))}
            </div>
          </div>
          <div className="cc-canvas"><LineChart data={chartData} /></div>
        </div>
        <div className="cc"><div className="cc-hdr"><span className="cc-title">Distribution</span></div><DonutChart totals={counts} /></div>
      </div>
      <div className="lcard">
        <div className="lhdr"><span style={{ fontFamily: "var(--font-mono)", fontSize: "11px", letterSpacing: "1.5px", textTransform: "uppercase", color: "var(--dim)" }}>Recent Activity</span></div>
        <table className="ltable">
          <thead><tr><th>Time</th><th>Type</th><th>By</th><th>Status</th><th>Detail</th></tr></thead>
          <tbody>
            {logs.length === 0 && <tr><td colSpan={5} style={{ textAlign: "center", color: "var(--dim)", padding: "26px", fontFamily: "var(--font-mono)", fontSize: "12px" }}>NO ACTIVITY YET — WAITING ON THE PI</td></tr>}
            {logs.slice(0, 8).map((l, i) => (
              <tr key={l.id} className={`${i === 0 ? "new-r" : ""} ${l.isRat ? "rat-r" : ""} ${l.isLast ? "lst-r" : ""}`}>
                <td><span className="ts">{l.dateStr} {l.tsStr}</span></td>
                <td>{l.isRat ? <span className="tbadge tbd">RAT</span> : l.isLast ? <span className="tbadge tblr">HORN</span> : <span className={`tbadge ${TYPE_META[l.type]?.cls}`}>{TYPE_META[l.type]?.label || (l.type === "vibrate" ? "Vibrate" : l.type)}</span>}</td>
                <td style={{ fontSize: "12px", color: "var(--dim)" }}>{l.user}</td>
                <td>{statusBadge(l.status)}</td>
                <td className="td-detail" style={{ fontSize: "12px", color: "var(--dim)" }}>{l.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Triggers({ enabled, setEnabled, logs, onFire, firingKey, rpiConnected, notice }) {
  const types = [
    { key: "lights", name: "Lights",      desc: "Strobe / illuminate", danger: false },
    { key: "audio",  name: "Ultrasonic",  desc: "Ultrasonic emitter",  danger: false },
    { key: "pepper", name: "Diffuser",    desc: "Release scent",       danger: false },
    { key: "last",   name: "Horn",        desc: "Alarm horn",          danger: false },
    { key: "vibrate", name: "Vibrate",    desc: "Vibration shaker",    danger: false },
  ];
  const lastFor = (k) => logs.find((l) => l.type === k && !l.isRat);
  return (
    <>
      <div style={{ marginBottom: "16px", padding: "12px 16px", background: "rgba(16,185,129,.06)", border: "1px solid rgba(16,185,129,.18)", borderRadius: "8px" }}>
        <div style={{ fontFamily: "var(--font-mono)", fontSize: "11px", color: "var(--tx-accent)", marginBottom: "3px", letterSpacing: "1px" }}>AUTOMATIC RESPONSE</div>
        <div style={{ fontSize: "13px", color: "var(--dim)" }}>When the Pi confirms a rat, it picks one deterrent (Lights, Ultrasonic, Diffuser, Horn or Vibrate), a different one each time. You can also test-fire any armed deterrent manually — the Pi is the one that actually performs the action and acknowledges it back here.</div>
      </div>
      {!rpiConnected && (
        <div style={{ marginBottom: 16, padding: "10px 16px", background: "rgba(248,113,113,.06)", border: "1px solid rgba(248,113,113,.2)", borderRadius: 8, color: "var(--red)", fontSize: 13, fontFamily: "var(--font-mono)" }}>
          Pi is offline — test-fires will be queued but won't run until it reconnects.
        </div>
      )}
      {notice && (
        <div style={{ marginBottom: 16, padding: "10px 16px", background: "rgba(252,211,77,.08)", border: "1px solid rgba(252,211,77,.25)", borderRadius: 8, color: "var(--yellow)", fontSize: 13, fontFamily: "var(--font-mono)" }}>
          {notice}
        </div>
      )}

      <div className="tgrid">
        {types.map((t) => {
          const on = enabled[t.key], firing = firingKey === t.key, last = lastFor(t.key);
          return (
            <div key={t.key} className={`tcard ${on && !t.danger ? "armed" : ""} ${firing && !t.danger ? "firing" : ""} ${on && t.danger ? "d-armed" : ""} ${firing && t.danger ? "d-fire" : ""}`}>
              <div className="t-name">{t.name}</div>
              <div className="t-desc">{t.desc}</div>
              <div style={{ display: "flex", gap: "4px", flexWrap: "wrap", marginBottom: "10px" }}>
                <span className="chip chip-auto">AUTO</span>
                {rpiConnected && <span className="chip chip-rpi">PI</span>}
              </div>
              <div className="trow">
                <span className="tlbl">Armed</span>
                <div className={`tog ${on ? "on" : ""} ${t.danger ? "red" : ""}`}
                  onClick={() => setEnabled(t.key, !on)}
                  style={{ cursor: "pointer" }} />
              </div>
              <button className={`tbtn ${on ? (t.danger ? "rd" : "ac") : ""} ${firing ? "now" : ""}`}
                onClick={() => on && onFire(t.key)}
                style={{ cursor: on ? "pointer" : "not-allowed", opacity: on ? 1 : 0.4 }}>
                {firing ? "FIRING..." : t.danger ? "TEST" : "TEST FIRE"}
              </button>
              {last && <div className="tlast">Last: {last.dateStr} {last.tsStr} · {last.status === "ok" ? "confirmed" : "failed"}</div>}
            </div>
          );
        })}
      </div>
    </>
  );
}

// ── Activity Log table ──────────────────────────────────────────────────────
function ActivityLogTable({ logs, onViewPhoto }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [pg, setPg] = useState(0); const PP = 12;
  const filtered = logs.filter((l) => {
    const mt = filter === "all" || l.type === filter || (filter === "rat" && l.isRat) || (filter === "last" && l.isLast);
    const ms = search === "" || (l.detail || "").toLowerCase().includes(search.toLowerCase()) || (l.user || "").includes(search);
    return mt && ms;
  });
  const pages = Math.ceil(filtered.length / PP);
  const visible = filtered.slice(pg * PP, (pg + 1) * PP);
  return (
    <div className="lcard">
      <div className="lhdr">
        <span style={{ fontFamily: "var(--font-mono)", fontSize: "11px", letterSpacing: "1.5px", textTransform: "uppercase", color: "var(--dim)" }}>Activity Log <span style={{ color: "var(--tx-accent)", marginLeft: 6 }}>{filtered.length}</span></span>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
          <input className="lsearch" placeholder="Search…" value={search} onChange={(e) => { setSearch(e.target.value); setPg(0); }} />
          <div className="lfilters">
            {["all", "rat", "lights", "audio", "pepper", "last", "vibrate"].map((f) => (
              <button key={f} className={`fb ${filter === f ? "on" : ""}`} onClick={() => { setFilter(f); setPg(0); }}>
                {f === "all" ? "ALL" : f === "rat" ? "RAT" : TYPE_META[f]?.label.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table className="ltable">
          <thead><tr><th>Date</th><th>Time</th><th>Type</th><th>By</th><th>Status</th><th>Detail</th><th>Photo</th></tr></thead>
          <tbody>
            {visible.map((l, i) => (
              <tr key={l.id} className={`${i === 0 && pg === 0 ? "new-r" : ""} ${l.isRat ? "rat-r" : ""} ${l.isLast ? "lst-r" : ""}`}>
                <td><span className="ts">{l.dateStr}</span></td>
                <td><span className="ts">{l.tsStr}</span></td>
                <td>{l.isRat ? <span className="tbadge tbd">RAT</span> : l.isLast ? <span className="tbadge tblr">HORN</span> : <span className={`tbadge ${TYPE_META[l.type]?.cls}`}>{TYPE_META[l.type]?.label || (l.type === "vibrate" ? "Vibrate" : l.type)}</span>}</td>
                <td style={{ fontSize: "12px", color: "var(--dim)" }}>{l.user}</td>
                <td>{statusBadge(l.status)}</td>
                <td className="td-detail" style={{ fontSize: "12px", color: "var(--dim)" }}>{l.detail}</td>
                <td>{l.photoId ? <button className="photo-link-btn" onClick={() => onViewPhoto && onViewPhoto(l.photoId)}>View</button> : <span style={{ color: "var(--muted)", fontSize: "11px" }}>—</span>}</td>
              </tr>
            ))}
            {visible.length === 0 && <tr><td colSpan={7} style={{ textAlign: "center", color: "var(--dim)", padding: "26px", fontFamily: "var(--font-mono)", fontSize: "12px" }}>NO RESULTS FOUND</td></tr>}
          </tbody>
        </table>
      </div>
      {pages > 1 && <div style={{ display: "flex", justifyContent: "center", gap: "6px", marginTop: "12px", flexWrap: "wrap" }}>{Array.from({ length: pages }, (_, i) => <button key={i} className={`pgbtn ${i === pg ? "on" : ""}`} onClick={() => setPg(i)}>{i + 1}</button>)}</div>}
    </div>
  );
}

// ── Photo detail pop-up ──────────────────────────────────────────────────────
function PhotoModal({ photo, logs, deviceLabel, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const related = logs.filter((l) => l.photoId && l.photoId === photo.url).sort((a, b) => new Date(a.ts) - new Date(b.ts));
  const rows = related.length ? related : [{
    id: "self", dateStr: photo.dateStr, tsStr: photo.tsStr, isRat: photo.isRat, type: photo.type,
    user: photo.isRat ? "auto-detect" : (photo.capturedBy || "unknown"), status: "ok", detail: photo.isRat ? "Rat confirmed" : "Manual test capture",
  }];
  const fired = (photo.actionsFired || []).map((k) => TYPE_META[k]?.label || k);
  return (
    <div className="pm-back" onClick={onClose}>
      <div className="pm-box" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="pm-left">
          {photo.url ? <img className="pm-img" src={api.photoUrl(photo.url)} alt="Captured detection" /> : <div className="pm-img" />}
          <div className="pm-more">
            <div className="pm-more-t">More info</div>
            <div className="pm-kv"><span>Captured</span><span>{photo.ts ? new Date(photo.ts).toLocaleString() : `${photo.dateStr} ${photo.tsStr}`}</span></div>
            <div className="pm-kv"><span>Confidence</span><span>{photo.confidence != null ? Math.round(photo.confidence * 100) + "%" : "—"}</span></div>
            <div className="pm-kv"><span>Deterrent fired</span><span>{fired.length ? fired.join(", ") : "None"}</span></div>
            <div className="pm-kv"><span>Escalated to horn</span><span>{photo.escalated ? "Yes" : "No"}</span></div>
            <div className="pm-kv"><span>Source</span><span>{photo.isRat ? "Automatic detection" : `Manual capture${photo.capturedBy ? ` by ${photo.capturedBy}` : ""}`}</span></div>
            {deviceLabel && <div className="pm-kv"><span>Device</span><span>{deviceLabel}</span></div>}
          </div>
        </div>
        <div className="pm-right">
          <div className="pm-h">Activity for this capture</div>
          {rows.map((l) => (
            <div className="pm-row" key={l.id}>
              <span className="ts">{l.dateStr} {l.tsStr}</span>
              {l.isRat ? <span className="tbadge tbd">RAT</span> : l.isLast ? <span className="tbadge tblr">HORN</span> : <span className={`tbadge ${TYPE_META[l.type]?.cls}`}>{TYPE_META[l.type]?.label || l.type}</span>}
              {statusBadge(l.status)}
              <span style={{ color: "var(--dim)" }}>{l.user}</span>
              <span className="pm-d">{l.detail}</span>
            </div>
          ))}
          <div className="pm-foot"><button className="pm-btn" onClick={onClose}>← Back</button></div>
        </div>
      </div>
    </div>
  );
}

// ── Photo gallery grid ───────────────────────────────────────────────────────
function PhotoGallery({ photos, onOpen }) {
  return (
    <>
      <div className="gallery-toolbar">
        <span style={{ fontFamily: "var(--font-mono)", fontSize: "11px", letterSpacing: "1.5px", textTransform: "uppercase", color: "var(--dim)" }}>Captured Photos <span style={{ color: "var(--tx-accent)", marginLeft: 6 }}>{photos.length}</span></span>
      </div>
      {photos.length === 0 ? (
        <div className="gallery-empty">No photos captured yet.<br />Photos are saved automatically whenever the Pi detects a rat.</div>
      ) : (
        <div className="gallery-grid">
          {photos.map((p) => {
            const m = TYPE_META[p.type] || TYPE_META[p.escalated ? "last" : "pepper"];
            const label = p.isRat
              ? `Rat Detected${p.confidence != null ? ` · ${Math.round(p.confidence * 100)}%` : ""}`
              : `Test Capture${p.capturedBy ? ` · ${p.capturedBy}` : ""}`;
            return (
              <div className="gallery-card" key={p.id} id={`photo-${p.id}`} role="button" tabIndex={0} onClick={() => onOpen && onOpen(p)} onKeyDown={(e) => { if (e.key === "Enter") onOpen && onOpen(p); }}>
                {p.url ? <img className="gallery-thumb" src={api.photoUrl(p.url)} alt="Captured detection" /> : <div className="gallery-thumb" />}
                <div className="gallery-meta">
                  <div className="gallery-time">{p.dateStr} {p.tsStr}</div>
                  <div className="gallery-type" style={{ color: "var(--tx-accent)" }}>{label}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

// ── Activity page — Log / Photos tabs ───────────────────────────────────────
function ActivityPage({ logs, photos, deviceLabel, openUrl, onOpened }) {
  const [tab, setTab] = useState("log");
  const [viewUrl, setViewUrl] = useState(openUrl || null);
  useEffect(() => { if (openUrl) { setViewUrl(openUrl); onOpened && onOpened(); } }, [openUrl]); // eslint-disable-line
  let viewPhoto = null;
  if (viewUrl) {
    const entry = logs.find((l) => l.photoId === viewUrl && l.isRat) || logs.find((l) => l.photoId === viewUrl);
    viewPhoto = photos.find((p) => p.url === viewUrl) || {
      id: viewUrl, url: viewUrl, ts: entry ? entry.ts : null, dateStr: entry ? entry.dateStr : "", tsStr: entry ? entry.tsStr : "",
      confidence: entry ? entry.confidence : null, isRat: entry ? !!entry.isRat : true, actionsFired: [], escalated: false,
    };
  }
  return (
    <>
      {viewPhoto && <PhotoModal photo={viewPhoto} logs={logs} deviceLabel={deviceLabel} onClose={() => setViewUrl(null)} />}
      <div className="tabbar">
        <button className={`tabbtn ${tab === "log" ? "active" : ""}`} onClick={() => setTab("log")}>Log</button>
        <button className={`tabbtn ${tab === "photos" ? "active" : ""}`} onClick={() => setTab("photos")}>Photos ({photos.length})</button>
      </div>
      {tab === "log"
        ? <ActivityLogTable logs={logs} onViewPhoto={(url) => setViewUrl(url)} />
        : <PhotoGallery photos={photos} onOpen={(p) => setViewUrl(p.url)} />}
    </>
  );
}

// ── Accounts Page (admin) ───────────────────────────────────────────────────
function AccountsPage({ accounts, loading, currentUser, onCreate, onSetRole, onToggleActive, onDelete, onSendTemp, onSetEmail, onReload }) {
  const [delTarget, setDelTarget] = useState(null);
  const [delStep, setDelStep] = useState(0);
  const [delPass, setDelPass] = useState("");
  const [delErr, setDelErr] = useState("");
  const [delBusy, setDelBusy] = useState(false);

  function openDelete(u) { setDelTarget(u); setDelStep(1); setDelPass(""); setDelErr(""); }
  function closeDelete() { setDelTarget(null); setDelStep(0); setDelPass(""); setDelErr(""); }
  async function confirmDelete() {
    if (!delPass) { setDelErr("Enter your admin password."); return; }
    setDelBusy(true);
    try { await onDelete(delTarget, delPass); closeDelete(); }
    catch (e) { setDelErr(e.message || "Could not delete account."); }
    finally { setDelBusy(false); }
  }

  const [newUser, setNewUser] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newRole, setNewRole] = useState("user");
  const [newCode, setNewCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // { username, email, emailSent, tempPassword }
  const [emailEdit, setEmailEdit] = useState(null); // { username, value, err }
  const [menuFor, setMenuFor] = useState(null); // username whose "⋯" menu is open
  const [linkFor, setLinkFor] = useState(null); // { username, devices, pick, code, err, busy, loading }
  const [unlinkFor, setUnlinkFor] = useState(null); // { username, err }
  const [tempFor, setTempFor] = useState(null); // { username, email, busy } — confirm before sending
  const [query, setQuery] = useState("");
  const [view, setViewState] = useState(() => {
    try { return { filter: "all", sort: "az", ...JSON.parse(localStorage.getItem("rv-acct-view") || "{}") }; }
    catch { return { filter: "all", sort: "az" }; }
  });
  const { filter, sort } = view;
  function setView(patch) {
    const next = { ...view, ...patch };
    setViewState(next);
    try { localStorage.setItem("rv-acct-view", JSON.stringify(next)); } catch { /* storage is optional */ }
  }
  useEffect(() => {
    if (!menuFor) return;
    const close = (e) => { if (!e.target.closest(".acct-menu-wrap")) setMenuFor(null); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menuFor]);

  const me = accounts.find((a) => a.username === currentUser);
  const others = accounts.filter((a) => a.username !== currentUser);
  const needsDevice = (a) => a.role === "user" && !a.device;
  const noDevice = others.filter(needsDevice);
  const linked = others.filter((a) => a.device);
  const q = query.trim().toLowerCase();
  const shown = (filter === "nodevice" ? noDevice : filter === "linked" ? linked : others)
    .filter((a) => !q || a.username.includes(q) || (a.email || "").toLowerCase().includes(q))
    .slice()
    .sort((a, b) => {
      if (sort === "za") return b.username.localeCompare(a.username);
      if (sort === "new") return new Date(b.createdAt) - new Date(a.createdAt);
      if (sort === "old") return new Date(a.createdAt) - new Date(b.createdAt);
      if (sort === "login") return (b.lastLoginAt ? new Date(b.lastLoginAt) : 0) - (a.lastLoginAt ? new Date(a.lastLoginAt) : 0);
      return a.username.localeCompare(b.username);
    });

  async function openLink(acc) {
    setMenuFor(null);
    setLinkFor({ username: acc.username, devices: [], pick: null, code: "", err: "", busy: false, loading: true });
    try {
      const devices = await api.getUnlinkedDevices();
      setLinkFor((l) => l && { ...l, devices, pick: devices.length === 1 ? devices[0].id : null, loading: false });
    } catch (x) { setLinkFor((l) => l && { ...l, loading: false, err: x.message }); }
  }
  async function confirmLink() {
    const body = linkFor.code.trim() ? { deviceCode: linkFor.code.trim() } : linkFor.pick != null ? { deviceId: linkFor.pick } : null;
    if (!body) { setLinkFor({ ...linkFor, err: "Choose a device or enter its device code." }); return; }
    setLinkFor({ ...linkFor, busy: true, err: "" });
    try { await api.linkDevice(linkFor.username, body); setLinkFor(null); onReload && onReload(); }
    catch (x) { setLinkFor((l) => l && { ...l, busy: false, err: x.message }); }
  }
  async function confirmUnlink() {
    try { await api.unlinkDevice(unlinkFor.username); setUnlinkFor(null); onReload && onReload(); }
    catch (x) { setUnlinkFor({ ...unlinkFor, err: x.message }); }
  }

  function renderRow(acc, self) {
    const nd = needsDevice(acc);
    const d = acc.device;
    return (
      <div key={acc.username} className={`acct-row ${acc.active ? "" : "inactive"} ${nd ? "nodev" : ""} ${self ? "self" : ""}`}>
        <div className="acct-avatar">{acc.username[0].toUpperCase()}</div>
        <div className="acct-info">
          <div className="acct-name">{acc.username}{self && <span style={{ fontSize: 11, color: "var(--dim)", fontWeight: 400 }}> (you)</span>}
            {acc.active ? <span className="status-pill active">ACTIVE</span> : <span className="status-pill inactive">DEACTIVATED</span>}
            {nd && <span className="status-pill nodev">NO DEVICE</span>}
          </div>
          <div className="acct-meta">
            {acc.email || <span style={{ color: "var(--orange)" }}>no email</span>}
            {acc.email && !acc.emailVerified && <span className="mini-pill warn">UNVERIFIED</span>}
            {acc.mustChangePassword && <span className="mini-pill warn">TEMP PASSWORD</span>}
            {self && <button className="acct-mini-btn" onClick={() => setEmailEdit({ username: acc.username, value: acc.email || "", err: "" })}>Edit email</button>}
          </div>
          <div className="acct-meta">
            {d && <><span className={`dev-dot ${d.online ? "on" : ""}`} />{d.name || `Device ${d.id}`} {d.online ? "online" : "offline"}{d.ip ? ` · ${d.ip}` : ""} · </>}
            Created {new Date(acc.createdAt).toLocaleDateString()}{acc.lastLoginAt ? ` · last sign-in ${new Date(acc.lastLoginAt).toLocaleString()}` : " · never signed in"}
          </div>
        </div>
        <div className="acct-stats">
          <span>Last activity: <b>{acc.lastActivity ? new Date(acc.lastActivity).toLocaleString() : "No activity yet"}</b></span>
        </div>
        {self ? (
          <div className="acct-actions"><span className="role-plain">Admin</span></div>
        ) : (
          <div className="acct-actions">
            {nd && <button className="link-btn" onClick={() => openLink(acc)}>Link device</button>}
            <select className="role-sel" value={acc.role} onChange={(e) => onSetRole(acc.username, e.target.value)} aria-label={`Role of ${acc.username}`}>
              <option value="user">User</option>
              <option value="admin">Admin</option>
            </select>
            <div className="acct-menu-wrap">
              <button className="kebab" aria-label={`More actions for ${acc.username}`} aria-expanded={menuFor === acc.username} onClick={() => setMenuFor(menuFor === acc.username ? null : acc.username)}>⋯</button>
              {menuFor === acc.username && (
                <div className="acct-menu" role="menu">
                  <button role="menuitem" onClick={() => { setMenuFor(null); setEmailEdit({ username: acc.username, value: acc.email || "", err: "" }); }}>Edit email</button>
                  <button role="menuitem" disabled={!acc.email} title={acc.email ? "" : "Add an email first"} onClick={() => { setMenuFor(null); setTempFor({ username: acc.username, email: acc.email, busy: false }); }}>Send temp password</button>
                  {d ? <button role="menuitem" onClick={() => { setMenuFor(null); setUnlinkFor({ username: acc.username, err: "" }); }}>Unlink device</button>
                     : acc.role === "user" && <button role="menuitem" onClick={() => openLink(acc)}>Link device</button>}
                  <button role="menuitem" onClick={() => { setMenuFor(null); onToggleActive(acc.username, !acc.active); }}>{acc.active ? "Deactivate" : "Reactivate"}</button>
                  <button role="menuitem" className="danger" onClick={() => { setMenuFor(null); openDelete(acc.username); }}>Delete</button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  async function addAccount() {
    const u = newUser.trim().toLowerCase();
    const e = newEmail.trim().toLowerCase();
    if (!u || !e) { setErr("Username and email are required."); return; }
    setBusy(true);
    try {
      const r = await onCreate(u, e, newRole, newCode);
      setResult(r);
      setNewUser(""); setNewEmail(""); setNewRole("user"); setNewCode(""); setErr("");
    } catch (x) {
      setErr(x.message || "Could not create account.");
    } finally {
      setBusy(false);
    }
  }
  async function sendTemp(acc) {
    setTempFor({ ...acc, busy: true });
    try { const r = await onSendTemp(acc.username); setResult({ username: acc.username, email: acc.email, ...r, resent: true }); }
    catch (x) { setResult({ username: acc.username, error: x.message }); }
    finally { setTempFor(null); }
  }
  async function saveEmail() {
    try { await onSetEmail(emailEdit.username, emailEdit.value.trim().toLowerCase()); setEmailEdit(null); }
    catch (x) { setEmailEdit({ ...emailEdit, err: x.message }); }
  }

  return (
    <>
      <div className="acct-toolbar">
        <span style={{ fontFamily: "var(--font-mono)", fontSize: "11px", letterSpacing: "1.5px", textTransform: "uppercase", color: "var(--dim)" }}>Accounts <span style={{ color: "var(--tx-accent)", marginLeft: 6 }}>{accounts.length}</span></span>
      </div>

      <div className="acct-add-form">
        <div className="af-field"><span className="af-lbl">USERNAME</span><input className="af-in" value={newUser} onChange={(e) => { setNewUser(e.target.value); setErr(""); }} placeholder="e.g. juandelacruz" /></div>
        <div className="af-field"><span className="af-lbl">EMAIL</span><input className="af-in" type="email" value={newEmail} onChange={(e) => { setNewEmail(e.target.value); setErr(""); }} placeholder="e.g. name@example.com" /></div>
        <div className="af-field"><span className="af-lbl">ROLE</span>
          <select className="af-sel" value={newRole} onChange={(e) => setNewRole(e.target.value)}>
            <option value="user">User</option>
            <option value="admin">Admin</option>
          </select>
        </div>
        {newRole === "user" && (
          <div className="af-field"><span className="af-lbl">DEVICE CODE (OPTIONAL)</span><input className="af-in" value={newCode} onChange={(e) => { setNewCode(e.target.value); setErr(""); }} placeholder="e.g. RV-XXXX-XXXX-XXXX" autoComplete="off" /></div>
        )}
        <button className="af-btn" onClick={addAccount} disabled={busy}>{busy ? "Creating…" : "+ Create Account"}</button>
        {err && <span style={{ color: "var(--red)", fontSize: "13px", fontFamily: "var(--font-mono)" }}>{err}</span>}
      </div>
      <div className="acct-note">A secure temporary password is generated automatically and emailed to the user. They must change it at first sign-in; it expires after 72 hours.</div>

      {result && (
        <div className={`acct-result ${result.error || result.emailSent === false ? "warn" : ""}`}>
          {result.error
            ? <>Could not issue a temporary password to <b>{result.username}</b>: {result.error}</>
            : result.emailSent
              ? <>✓ {result.resent ? "New temporary password" : <>Account <b>{result.username}</b> created. Temporary password</>} emailed to <b>{result.email}</b>.</>
              : <>⚠ The email could not be sent. Give <b>{result.username}</b> this temporary password securely: <code className="temp-pw">{result.tempPassword}</code> (shown once).</>}
          <button className="acct-result-x" onClick={() => setResult(null)} aria-label="Dismiss">✕</button>
        </div>
      )}

      {loading && <div style={{ color: "var(--dim)", fontSize: 13, fontFamily: "var(--font-mono)" }}>Loading accounts…</div>}

      {me && renderRow(me, true)}

      <div className="acct-filters">
        <input className="af-in acct-search" placeholder="Search name or email" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search accounts" />
        <div className="acct-chips" role="group" aria-label="Filter accounts">
          {[["all", "All", others.length], ["nodevice", "No device", noDevice.length], ["linked", "Linked", linked.length]].map(([k, l, n]) => (
            <button key={k} className={`acct-chip ${k === "nodevice" ? "nd" : ""} ${filter === k ? "on" : ""}`} onClick={() => setView({ filter: k })} aria-pressed={filter === k}>
              {l} <b>{n}</b>
            </button>
          ))}
        </div>
        <select className="af-sel acct-sort" value={sort} onChange={(e) => setView({ sort: e.target.value })} aria-label="Sort accounts">
          <option value="az">Sort: Name A–Z</option>
          <option value="za">Sort: Name Z–A</option>
          <option value="new">Sort: Newest first</option>
          <option value="old">Sort: Oldest first</option>
          <option value="login">Sort: Last sign-in</option>
        </select>
      </div>

      <div className="acct-list">
        {shown.map((acc) => renderRow(acc, false))}
        {!loading && shown.length === 0 && (
          <div className="acct-empty">{query ? `No accounts match "${query}".` : filter === "nodevice" ? "Every user account has a device linked." : filter === "linked" ? "No accounts have a device linked yet." : "No other accounts yet. Create one above."}</div>
        )}
      </div>

      {linkFor && (
        <div className="modal-back" onClick={() => setLinkFor(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-title" style={{ color: "var(--text)" }}>Link a device to {linkFor.username}</div>
            <div className="modal-text">Choose a RatAvert unit that isn't linked yet, or enter its device code.</div>
            {linkFor.loading ? <div className="modal-text">Looking for devices…</div> : linkFor.devices.length === 0 ? (
              <div className="modal-text">No unlinked devices are available. Turn the Pi on, or enter its device code.</div>
            ) : (
              <div className="link-list">
                {linkFor.devices.map((d) => (
                  <label key={d.id} className={`link-opt ${linkFor.pick === d.id ? "on" : ""}`}>
                    <input type="radio" name="dev" checked={linkFor.pick === d.id} onChange={() => setLinkFor({ ...linkFor, pick: d.id, code: "", err: "" })} />
                    <span className={`dev-dot ${d.online ? "on" : ""}`} />
                    <span><b>{d.name}</b> · {d.online ? "online" : "offline"}{d.ip ? ` · ${d.ip}` : ""}{d.lastOwner ? ` · previously ${d.lastOwner}` : ""}</span>
                  </label>
                ))}
              </div>
            )}
            <input className="login-in" placeholder="Or enter device code: RV-XXXX-XXXX-XXXX" value={linkFor.code} autoComplete="off"
              onChange={(e) => setLinkFor({ ...linkFor, code: e.target.value, pick: null, err: "" })} />
            {linkFor.err && <div className="modal-err">{linkFor.err}</div>}
            <div className="modal-actions">
              <button className="deact-btn" onClick={() => setLinkFor(null)} disabled={linkFor.busy}>Cancel</button>
              <button className="react-btn" onClick={confirmLink} disabled={linkFor.busy}>{linkFor.busy ? "Linking…" : "Link device"}</button>
            </div>
          </div>
        </div>
      )}

      {tempFor && (
        <div className="modal-back" onClick={() => !tempFor.busy && setTempFor(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-title" style={{ color: "var(--text)" }}>Send a temporary password?</div>
            <div className="modal-text">A new temporary password will be emailed to <b>{tempFor.email}</b>. <b>{tempFor.username}</b>'s current password will stop working right away, and they will be signed out and asked to set a new password at their next sign-in.</div>
            <div className="modal-actions">
              <button className="deact-btn" onClick={() => setTempFor(null)} disabled={tempFor.busy}>Cancel</button>
              <button className="react-btn" onClick={() => sendTemp(tempFor)} disabled={tempFor.busy}>{tempFor.busy ? "Sending…" : "Send temp password"}</button>
            </div>
          </div>
        </div>
      )}

      {unlinkFor && (
        <div className="modal-back" onClick={() => setUnlinkFor(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-title">Unlink device?</div>
            <div className="modal-text">The device will be removed from <b>{unlinkFor.username}</b>. Their past detections and photos stay saved, and they will see them again if the same device is linked back.</div>
            {unlinkFor.err && <div className="modal-err">{unlinkFor.err}</div>}
            <div className="modal-actions">
              <button className="deact-btn" onClick={() => setUnlinkFor(null)}>Cancel</button>
              <button className="del-btn solid" onClick={confirmUnlink}>Unlink device</button>
            </div>
          </div>
        </div>
      )}

      {emailEdit && (
        <div className="modal-back" onClick={() => setEmailEdit(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-title" style={{ color: "var(--text)" }}>Email for {emailEdit.username}</div>
            <input className="login-in" type="email" value={emailEdit.value} placeholder="name@example.com"
              onChange={(e) => setEmailEdit({ ...emailEdit, value: e.target.value, err: "" })} onKeyDown={(e) => e.key === "Enter" && saveEmail()} />
            {emailEdit.err && <div className="modal-err">{emailEdit.err}</div>}
            <div className="modal-actions">
              <button className="deact-btn" onClick={() => setEmailEdit(null)}>Cancel</button>
              <button className="react-btn" onClick={saveEmail}>Save</button>
            </div>
          </div>
        </div>
      )}

      {delTarget && (
        <div className="modal-back" onClick={closeDelete}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            {delStep === 1 ? (
              <>
                <div className="modal-title">Delete account?</div>
                <div className="modal-text">
                  You are about to permanently delete <b>{delTarget}</b>. This cannot be undone. Their device will be unassigned, and all of their data and photo captures will be deleted.
                </div>
                <div className="modal-actions">
                  <button className="deact-btn" onClick={closeDelete}>Cancel</button>
                  <button className="del-btn solid" onClick={() => setDelStep(2)}>Confirm</button>
                </div>
              </>
            ) : (
              <>
                <div className="modal-title">Admin password required</div>
                <div className="modal-text">Enter your admin password to delete <b>{delTarget}</b>.</div>
                <PasswordField
                  value={delPass}
                  placeholder="Your admin password"
                  onChange={(e) => { setDelPass(e.target.value); setDelErr(""); }}
                  onKeyDown={(e) => e.key === "Enter" && confirmDelete()}
                />
                {delErr && <div className="modal-err">{delErr}</div>}
                <div className="modal-actions">
                  <button className="deact-btn" onClick={closeDelete} disabled={delBusy}>Cancel</button>
                  <button className="del-btn solid" onClick={confirmDelete} disabled={delBusy}>{delBusy ? "Deleting…" : "Delete account"}</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

// ── Analytics / Reports Page (admin) ────────────────────────────────────────
function AnalyticsPage({ logs, chartData, counts, ratCount }) {
  const confLogs = logs.filter((l) => typeof l.confidence === "number");
  const buckets = [0, 0, 0, 0, 0, 0];
  const bucketLabels = ["<50", "50-60", "60-70", "70-80", "80-90", "90+"];
  confLogs.forEach((l) => {
    const c = l.confidence;
    if (c < .5) buckets[0]++; else if (c < .6) buckets[1]++; else if (c < .7) buckets[2]++;
    else if (c < .8) buckets[3]++; else if (c < .9) buckets[4]++; else buckets[5]++;
  });
  const avgConf = confLogs.length ? confLogs.reduce((a, l) => a + l.confidence, 0) / confLogs.length : 0;
  const maxBucket = Math.max(...buckets, 1);

  const todayStr = new Date().toDateString();
  const detectionsToday = logs.filter((l) => l.isRat && new Date(l.ts).toDateString() === todayStr).length;

  const dayMap = new Map();
  logs.forEach((l) => {
    const tsDate = new Date(l.ts);
    const dayKey = tsDate.toDateString();
    if (!dayMap.has(dayKey)) {
      dayMap.set(dayKey, {
        dayKey, dateStr: l.dateStr, dateObj: new Date(tsDate.getFullYear(), tsDate.getMonth(), tsDate.getDate()),
        detections: 0, lights: 0, audio: 0, pepper: 0, last: 0, vibrate: 0, confSum: 0, confCount: 0,
      });
    }
    const d = dayMap.get(dayKey);
    if (l.isRat) d.detections++;
    if (l.type && !l.isRat) d[l.type] = (d[l.type] || 0) + 1;
    if (typeof l.confidence === "number") { d.confSum += l.confidence; d.confCount++; }
  });

  const today0 = new Date(); today0.setHours(0, 0, 0, 0);
  const daysSinceMonday = (today0.getDay() + 6) % 7; // Mon=0 ... Sun=6
  const monday = new Date(today0); monday.setDate(monday.getDate() - daysSinceMonday);
  function dayAt(base, n) { const d = new Date(base); d.setDate(d.getDate() + n); return d; }
  const last7Days = Array.from({ length: 7 }, (_, i) => dayAt(monday, i));           // this week, Mon → Sun
  const prev7Days = Array.from({ length: 7 }, (_, i) => dayAt(monday, i - 7));       // previous week, Mon → Sun
  function sumWindow(days) {
    let detections = 0, confSum = 0, confCount = 0, lights = 0, audio = 0, pepper = 0, last = 0, vibrate = 0;
    days.forEach((d) => {
      const row = dayMap.get(d.toDateString());
      if (!row) return;
      detections += row.detections;
      lights += row.lights; audio += row.audio; pepper += row.pepper; last += row.last; vibrate += row.vibrate || 0;
      confSum += row.confSum; confCount += row.confCount;
    });
    return { detections, fired: lights + audio + pepper + last + vibrate, avgConf: confCount ? confSum / confCount : 0, lights, audio, pepper, last, vibrate };
  }
  const wk = sumWindow(last7Days);
  const prevWk = sumWindow(prev7Days);
  const detTrend = prevWk.detections ? Math.round(((wk.detections - prevWk.detections) / prevWk.detections) * 100) : null;
  const firedTrend = prevWk.fired ? Math.round(((wk.fired - prevWk.fired) / prevWk.fired) * 100) : null;
  const confTrend = prevWk.avgConf ? wk.avgConf - prevWk.avgConf : null;

  const weekChartData = last7Days.map((d) => {
    const row = dayMap.get(d.toDateString());
    return { label: d.toLocaleDateString("en-GB", { weekday: "short" }), detections: row ? row.detections : 0, deterred: row ? row.lights + row.audio + row.pepper + row.last + (row.vibrate || 0) : 0 };
  });
  const weekMax = Math.max(...weekChartData.flatMap((r) => [r.detections, r.deterred]), 1);
  const triggerMax = Math.max(wk.lights, wk.audio, wk.pepper, wk.last, wk.vibrate, 1);

  function downloadCsv(rows, filename) {
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  }
  function exportDailyReport() {
    const rows = [["Date", "Detections", "Avg Confidence", "Lights", "Ultrasonic", "Diffuser", "Horn", "Vibrate"]];
    Array.from(dayMap.values()).sort((a, b) => b.dateObj - a.dateObj).forEach((d) => {
      rows.push([d.dateStr, d.detections, Math.round((d.confCount ? d.confSum / d.confCount : 0) * 100) + "%", d.lights, d.audio, d.pepper, d.last, d.vibrate || 0]);
    });
    downloadCsv(rows, `ratavert-daily-report-${Date.now()}.csv`);
  }
  function exportReport() {
    const rows = [["Date", "Time", "Type", "Triggered By", "Status", "Confidence", "Detail"]];
    logs.forEach((l) => rows.push([l.dateStr, l.tsStr, l.isRat ? "RAT DETECTED" : TYPE_META[l.type]?.label || l.type, l.user, l.status, l.confidence != null ? Math.round(l.confidence * 100) + "%" : "—", l.detail]));
    downloadCsv(rows, `ratavert-report-${Date.now()}.csv`);
  }

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 10 }}>
        <span style={{ fontFamily: "var(--font-mono)", fontSize: "11px", letterSpacing: "1.5px", textTransform: "uppercase", color: "var(--dim)" }}>Detection Reports & Analytics</span>
        <button className="export-btn" onClick={exportReport}>Export Report (CSV)</button>
      </div>

      <div className="an-grid">
        <div className="an-stat"><div className="an-stat-lbl">Total Detections</div><div className="an-stat-val" style={{ color: "var(--orange)" }}>{ratCount}</div><div className="an-stat-sub">All-time events</div></div>
        <div className="an-stat"><div className="an-stat-lbl">Avg Confidence</div><div className="an-stat-val" style={{ color: "var(--tx-accent)" }}>{Math.round(avgConf * 100)}%</div><div className="an-stat-sub">Per detection</div></div>
        <div className="an-stat"><div className="an-stat-lbl">Deterrences Fired</div><div className="an-stat-val" style={{ color: "var(--tx-accent)" }}>{counts.lights + counts.audio + counts.pepper + counts.last + counts.vibrate}</div><div className="an-stat-sub">Total actuations</div></div>
        <div className="an-stat"><div className="an-stat-lbl">Detections Today</div><div className="an-stat-val" style={{ color: "var(--tx-accent)" }}>{detectionsToday}</div><div className="an-stat-sub">Since midnight</div></div>
      </div>

      <div className="an-row">
        <div className="cc">
          <div className="cc-hdr"><span className="cc-title">Detection Frequency — Last 24h</span></div>
          <div className="cc-canvas"><LineChart data={chartData} /></div>
        </div>
        <div className="cc">
          <div className="cc-hdr"><span className="cc-title">Confidence Score Distribution</span></div>
          {confLogs.length === 0 ? (
            <div style={{ color: "var(--dim)", fontSize: 13, textAlign: "center", padding: "30px 0" }}>No detection confidence data yet.</div>
          ) : (
            <div className="conf-bars">
              {buckets.map((v, i) => (
                <div className="conf-col" key={i}>
                  <span className="conf-count">{v}</span>
                  <div className="conf-fill" style={{ height: `${Math.round((v / maxBucket) * 90) + 2}px` }} />
                  <span className="conf-lbl">{bucketLabels[i]}%</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="cc" style={{ marginBottom: 16 }}><div className="cc-hdr"><span className="cc-title">Trigger Type Distribution</span></div><DonutChart totals={counts} /></div>

      <div className="lhdr" style={{ marginBottom: 14 }}>
        <span style={{ fontFamily: "var(--font-mono)", fontSize: "11px", letterSpacing: "1.5px", textTransform: "uppercase", color: "var(--dim)" }}>Daily Report <span style={{ color: "var(--tx-accent)", marginLeft: 6 }}>This Week (Mon–Sun)</span></span>
        <button className="export-btn" onClick={exportDailyReport}>Export Daily Report (CSV)</button>
      </div>

      <div className="ds-cards">
        <div className="ds-card">
          <div className="ds-val" style={{ color: "var(--red)" }}>{wk.detections}</div>
          <div className="ds-lbl">Total Detections</div>
          <div className={`ds-trend ${detTrend == null ? "flat" : detTrend >= 0 ? "up" : "down"}`}>
            {detTrend == null ? "— no prior week data" : `${detTrend >= 0 ? "▲ +" : "▼ "}${detTrend}% vs last week`}
          </div>
        </div>
        <div className="ds-card">
          <div className="ds-val" style={{ color: "var(--tx-accent)" }}>{wk.fired}</div>
          <div className="ds-lbl">Deterrents Fired</div>
          <div className={`ds-trend ${firedTrend == null ? "flat" : firedTrend >= 0 ? "up" : "down"}`}>
            {firedTrend == null ? "— no prior week data" : `${firedTrend >= 0 ? "▲ +" : "▼ "}${firedTrend}% vs last week`}
          </div>
        </div>
        <div className="ds-card">
          <div className="ds-val" style={{ color: "var(--tx-accent)" }}>{wk.avgConf ? Math.round(wk.avgConf * 100) + "%" : "—"}</div>
          <div className="ds-lbl">Avg Confidence Score</div>
          <div className={`ds-trend ${confTrend == null ? "flat" : confTrend >= 0 ? "up" : "down"}`}>
            {confTrend == null ? "— no prior week data" : `${confTrend >= 0 ? "▲ +" : "▼ "}${confTrend.toFixed(2)} vs last week`}
          </div>
        </div>
      </div>

      <div className="week-row">
        <div className="cc">
          <div className="cc-hdr">
            <span className="cc-title">Detection Frequency — This Week (Mon–Sun)</span>
            <div style={{ display: "flex", gap: "12px" }}>
              <span style={{ fontSize: "11px", fontFamily: "var(--font-mono)", color: "var(--red)", display: "flex", alignItems: "center", gap: "4px" }}><span style={{ width: 7, height: 7, borderRadius: 2, background: "var(--red)", display: "inline-block" }} />Detections</span>
              <span style={{ fontSize: "11px", fontFamily: "var(--font-mono)", color: "var(--tx-accent)", display: "flex", alignItems: "center", gap: "4px" }}><span style={{ width: 7, height: 7, borderRadius: 2, background: "var(--teal)", display: "inline-block" }} />Deterrents</span>
            </div>
          </div>
          <div className="week-bars">
            {weekChartData.map((d, i) => (
              <div className="week-col" key={i}>
                <div className="week-bar-pair">
                  <div className="week-bar" style={{ height: `${Math.round((d.detections / weekMax) * 120) + 2}px`, background: "var(--red)" }} title={`${d.detections} detections`} />
                  <div className="week-bar" style={{ height: `${Math.round((d.deterred / weekMax) * 120) + 2}px`, background: "var(--teal)" }} title={`${d.deterred} deterrents fired`} />
                </div>
                <span className="week-lbl">{d.label}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="cc">
          <div className="cc-hdr"><span className="cc-title">Trigger Usage Distribution</span></div>
          <div className="hbar-list">
            {[
              { label: "Lights", val: wk.lights, color: TYPE_META.lights.color },
              { label: "Ultrasonic", val: wk.audio,  color: TYPE_META.audio.color },
              { label: "Diffuser",  val: wk.pepper, color: TYPE_META.pepper.color },
              { label: "Horn",      val: wk.last,   color: TYPE_META.last.color },
              { label: "Vibrate",   val: wk.vibrate, color: TYPE_META.vibrate.color },
            ].map((row) => (
              <div className="hbar-row" key={row.label}>
                <span className="hbar-icon-lbl">{row.label}</span>
                <div className="hbar-track"><div className="hbar-fill" style={{ width: `${Math.round((row.val / triggerMax) * 100)}%`, background: row.color }} /></div>
                <span className="hbar-val">{row.val}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="cc">
        <div className="cc-hdr"><span className="cc-title">Confidence Score Distribution (this week)</span></div>
        {confLogs.length === 0 ? (
          <div style={{ color: "var(--dim)", fontSize: 13, textAlign: "center", padding: "30px 0" }}>No detection confidence data yet.</div>
        ) : (
          <div className="hbar-list">
            {buckets.map((v, i) => (
              <div className="hbar-row" key={i}>
                <span className="hbar-icon-lbl">{bucketLabels[i]}%</span>
                <div className="hbar-track"><div className="hbar-fill" style={{ width: `${Math.round((v / maxBucket) * 100)}%`, background: "var(--teal)" }} /></div>
                <span className="hbar-val">{confLogs.length ? Math.round((v / confLogs.length) * 100) : 0}%</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

// ── Change password form (self-service, any logged-in user) ────────────────
function ChangePasswordForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // {ok, text}

  async function submit() {
    setMsg(null);
    if (!current || !next || !confirm) { setMsg({ ok: false, text: "Fill in all three fields." }); return; }
    const p = pwProblem(next); if (p) { setMsg({ ok: false, text: p }); return; }
    if (next !== confirm) { setMsg({ ok: false, text: "New password and confirmation don't match." }); return; }
    setBusy(true);
    try {
      const r = await api.changePassword(current, next);
      if (r && r.token) storeSession(r.token, r.user); // other sessions are signed out; keep this one
      setMsg({ ok: true, text: "Password updated. Other signed-in devices were signed out." });
      setCurrent(""); setNext(""); setConfirm("");
    } catch (e) {
      setMsg({ ok: false, text: e.message || "Could not update password." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="scard">
      <div className="sc-title">Account Settings — Change Password</div>
      <div className="login-field">
        <label className="login-lbl">Current Password</label>
        <PasswordField value={current} placeholder="Current password" onChange={(e) => setCurrent(e.target.value)} />
      </div>
      <div className="login-field">
        <label className="login-lbl">New Password</label>
        <PasswordField value={next} placeholder={PW_RULE} onChange={(e) => setNext(e.target.value)} />
      </div>
      <div className="login-field">
        <label className="login-lbl">Confirm New Password</label>
        <PasswordField value={confirm} placeholder="Repeat new password" onChange={(e) => setConfirm(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
      </div>
      <button className="login-btn" onClick={submit} disabled={busy} style={{ marginTop: 4 }}>{busy ? "Updating…" : "Update Password"}</button>
      {msg && <div style={{ marginTop: 10, fontFamily: "var(--font-mono)", fontSize: 13, color: msg.ok ? "var(--tx-accent)" : "var(--red)" }}>{msg.text}</div>}
    </div>
  );
}

// ── Settings Page — Detection, Trigger Config, Account (one scrolling page) ──
function Settings({ enabled, setEnabled, detecting, setDetecting, isAdmin, currentUser, email }) {
  return (
    <div className="sg-col">
      <div className="scard">
        <div className="sc-title">Account Information</div>
        <div className="srow"><div><div className="sn">Username</div><div className="sd">{currentUser}</div></div></div>
        <div className="srow"><div><div className="sn">Email</div><div className="sd">{email || "No email on file — ask the administrator to add one so you can reset your password"}</div></div></div>
        <div className="srow"><div><div className="sn">Role</div><div className="sd">{isAdmin ? "Administrator" : "User"}</div></div></div>
      </div>
      {!isAdmin && (
      <div className="scard">
        <div className="sc-title">Detection Settings</div>
        <div className="srow">
          <div><div className="sn">Detection Status</div><div className="sd">Turn automatic rat detection on or off</div></div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: detecting ? "var(--tx-accent)" : "var(--dim)" }}>{detecting ? "ON" : "OFF"}</span>
            <div className={`tog ${detecting ? "on" : ""}`} onClick={() => setDetecting(!detecting)} style={{ cursor: "pointer" }} />
          </div>
        </div>
        <div className="srow"><div><div className="sn">Deterrence</div><div className="sd">Lights - Ultrasonic - Diffuser - Horn - Vibrate</div></div></div>
      </div>
      )}

      <ChangePasswordForm />
    </div>
  );
}

// ── Admin Panel — user management only now; Detection Analytics lives at the
// top level so every user can see it, not just admins ──────────────────────
function AdminPanel({ accountsProps }) {
  return (
    <>
      <div className="admin-panel-bar">
        <div className="admin-panel-lbl"><span className="pdot" style={{ background: "var(--accent)" }} />Admin Panel <span className="admin-panel-sub">· User management</span></div>
      </div>
      <AccountsPage {...accountsProps} />
    </>
  );
}

// ── Notification center (both roles) — stored server-side, pushed live ─────
const NOTIF_ICON = { detection: "⚠", device: "📡", trigger: "✔", alert: "⛔", account: "👤", security: "🔒", report: "📊", summary: "📅", reminder: "⏰" };
function NotificationCenter({ items, unread, onToggleRead, onReadAll, onOpen }) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  const wrapRef = useRef(null);
  useEffect(() => {
    function onDoc(e) { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);
  const shown = filter === "unread" ? items.filter((n) => !n.isRead) : items;
  return (
    <div className="notif-wrap" ref={wrapRef}>
      <button className="nb nb-user notif-btn" onClick={() => setOpen((o) => !o)} aria-label={`Notifications, ${unread} unread`}>
        <span className="notif-ico">🔔</span><span className="notif-lbl">Notifications</span>{unread > 0 && <span className="notif-dot">{unread > 99 ? "99+" : unread}</span>}
      </button>
      {open && (
        <div className="notif-panel">
          <div className="notif-hdr">
            <span>Notifications</span>
            <span className="notif-tabs">
              <button className={filter === "all" ? "on" : ""} onClick={() => setFilter("all")}>All</button>
              <button className={filter === "unread" ? "on" : ""} onClick={() => setFilter("unread")}>Unread ({unread})</button>
            </span>
          </div>
          {unread > 0 && <button className="notif-readall" onClick={onReadAll}>✓ Mark all as read</button>}
          {typeof Notification !== "undefined" && Notification.permission === "default" && (
            <button className="pm-btn" style={{ margin: "8px 12px" }} onClick={() => Notification.requestPermission()}>Enable desktop alerts</button>
          )}
          {shown.length === 0 && <div className="notif-empty">{filter === "unread" ? "No unread notifications." : "No notifications yet."}</div>}
          {shown.map((n) => (
            <div className={`notif-item ${n.isRead ? "read" : "unread"} nt-${n.type}`} key={n.id}>
              <div className="notif-main" role="button" tabIndex={0}
                onClick={() => { setOpen(false); onOpen(n); }}
                onKeyDown={(e) => { if (e.key === "Enter") { setOpen(false); onOpen(n); } }}>
                <div className="notif-title">{!n.isRead && <span className="unread-dot" />}{NOTIF_ICON[n.type] || "•"} {n.title}</div>
                {n.message && <div className="notif-msg">{n.message}</div>}
                <div className="notif-meta">{fmtDT(n.createdAt)}</div>
              </div>
              <button className="notif-toggle" onClick={() => onToggleRead(n)} title={n.isRead ? "Mark as unread" : "Mark as read"}>{n.isRead ? "Mark unread" : "Mark read"}</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Activity Logs / Audit Trail (admin) ─────────────────────────────────────
function ActivityLogsPage({ liveTick }) {
  const empty = { q: "", module: "", role: "", status: "", from: "", to: "" };
  const [filters, setFilters] = useState(empty);
  const [applied, setApplied] = useState(empty);
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], total: 0, pageSize: 25, modules: [] });
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setErr("");
    try {
      const params = { ...applied, page, pageSize: 25 };
      if (applied.from) params.from = new Date(`${applied.from}T00:00:00+08:00`).toISOString();
      if (applied.to) params.to = new Date(`${applied.to}T23:59:59+08:00`).toISOString();
      setData(await api.getActivityLogs(params));
    } catch (e) { setErr(e.message); }
    finally { setLoading(false); }
  }, [applied, page]);
  useEffect(() => { load(); }, [load]);
  // New entries arrive over the WebSocket; refresh the first page automatically.
  useEffect(() => { if (liveTick && page === 1) load(); }, [liveTick]); // eslint-disable-line

  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  const set = (k) => (e) => setFilters({ ...filters, [k]: e.target.value });
  function apply() { setPage(1); setApplied(filters); }
  function clear() { setFilters(empty); setPage(1); setApplied(empty); }
  function exportCsv() {
    const head = ["Date/Time", "User", "Role", "Action", "Module", "Description", "Status", "IP"];
    const rows = data.items.map((r) => [fmtDT(r.createdAt), r.username, r.role, r.action, r.module, r.description, r.status, r.ipAddress || ""]);
    const csv = [head, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `ratavert-activity-logs-page${page}.csv`;
    a.click();
  }

  return (
    <>
      <div className="admin-panel-bar">
        <div className="admin-panel-lbl"><span className="pdot" style={{ background: "var(--accent)" }} />Activity Logs <span className="admin-panel-sub">· Audit trail (read-only)</span></div>
      </div>
      <div className="log-filters">
        <input className="af-in lf-q" placeholder="Search user, action, module or description" value={filters.q} onChange={set("q")} onKeyDown={(e) => e.key === "Enter" && apply()} />
        <select className="af-sel" value={filters.module} onChange={set("module")}>
          <option value="">All modules</option>
          {data.modules.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <select className="af-sel" value={filters.role} onChange={set("role")}>
          <option value="">All roles</option>
          {["admin", "user", "device", "system", "guest"].map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
        <select className="af-sel" value={filters.status} onChange={set("status")}>
          <option value="">All statuses</option>
          {["success", "failed", "warning", "pending"].map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
        <label className="lf-date">From <input className="af-in" type="date" value={filters.from} onChange={set("from")} /></label>
        <label className="lf-date">To <input className="af-in" type="date" value={filters.to} onChange={set("to")} /></label>
        <button className="af-btn" onClick={apply}>Apply</button>
        <button className="deact-btn" onClick={clear}>Clear</button>
        <button className="react-btn" onClick={exportCsv} disabled={!data.items.length}>Export CSV</button>
      </div>
      {err && <div className="login-err">{err}</div>}
      <div className="scard" style={{ overflowX: "auto", padding: 0 }}>
        <table className="ltable audit-table">
          <thead><tr><th>Date &amp; Time</th><th>User</th><th>Role</th><th>Action</th><th>Module</th><th>Description</th><th>Status</th></tr></thead>
          <tbody>
            {data.items.map((r) => (
              <tr key={r.id}>
                <td className="mono">{fmtDT(r.createdAt)}</td>
                <td><b>{r.username}</b></td>
                <td><span className={`role-chip rc-${r.role}`}>{r.role}</span></td>
                <td>{r.action}</td>
                <td>{r.module}</td>
                <td className="desc">{r.description}</td>
                <td><span className={`st-chip st-${r.status}`}>{r.status}</span></td>
              </tr>
            ))}
            {!loading && data.items.length === 0 && <tr><td colSpan={7} style={{ textAlign: "center", color: "var(--dim)", padding: 24 }}>No activity matches these filters.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="log-pager">
        <span>{loading ? "Loading…" : `${data.total} record${data.total === 1 ? "" : "s"} · page ${page} of ${pages}`}</span>
        <button className="deact-btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>← Prev</button>
        <button className="deact-btn" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next →</button>
      </div>
    </>
  );
}

// ── App Root ──────────────────────────────────────────────────────────────────
export default function App() {
  const [theme, setTheme] = useState("light");
  const [screen, setScreen] = useState(getToken() && getStoredUser() ? (getStoredUser().mustChangePassword ? "force" : "dashboard") : "landing");
  const [currentUser, setUser] = useState(getStoredUser()?.username || null);
  const [role, setRole] = useState(getStoredUser()?.role || null);
  const [email, setEmail] = useState(getStoredUser()?.email || null);
  const [verifyFor, setVerifyFor] = useState({ email: "", sendFailed: false });
  const [loginNotice, setLoginNotice] = useState("");
  const [notifItems, setNotifItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [logTick, setLogTick] = useState(0);

  const [page, setPage] = useState(getStoredUser()?.role === "admin" ? "admin" : "dashboard");
  const [logs, setLogs] = useState([]);
  const [chart, setChart] = useState([]);
  const [photos, setPhotos] = useState([]);
  const [enabled, setEnabledState] = useState({ lights: true, audio: true, pepper: true, last: true, vibrate: true });
  const [clock, setClock] = useState(new Date());
  const [ratAlert, setRatAlert] = useState(false);
  const [seqStep, setSeqStep] = useState(0);
  const [lastNow, setLastNow] = useState(false);
  const [ratCount, setRatCount] = useState(0);
  const [detecting, setDetectingState] = useState(true);
  const [firingKey, setFiringKey] = useState(null);
  const [triggerNotice, setTriggerNotice] = useState(null);
  const [detInt, setDetIntState] = useState(20);
  const [rpiConnected, setRpi] = useState(false);
  const [rpiIp, setRpiIp] = useState("");
  const [rpiOwner, setRpiOwner] = useState(null);
  const [rpiLinked, setRpiLinked] = useState(true);
  const [rpiName, setRpiName] = useState("");
  const [notifView, setNotifView] = useState(null); // photo opened from a notification
  const [confirmOut, setConfirmOut] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false); // mobile side menu
  useEffect(() => { setMenuOpen(false); }, [page]);
  const rpiNameRef = useRef("");
  rpiNameRef.current = rpiName;
  const scanning = detecting && rpiConnected; // detection only counts while the Pi is online
  const [accounts, setAccounts] = useState([]);
  const [accountsLoading, setAccountsLoading] = useState(false);
  const [toast, setToast] = useState(null);
  const ratAlertTimer = useRef(null);

  const isAdmin = role === "admin";

  useEffect(() => { const t = setInterval(() => setClock(new Date()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { document.body.dataset.theme = theme; }, [theme]);

  function toggleTheme() { setTheme((t) => (t === "dark" ? "light" : "dark")); }
  function flashToast(m) { setToast(m); setTimeout(() => setToast(null), 4000); }

  // ── initial data load once authenticated ─────────────────────────────────
  const refreshCore = useCallback(async () => {
    try {
      const [status, settings, logsRes, detRes, chartRes] = await Promise.all([
        api.getStatus(), api.getSettings(), api.getLogs({ limit: 150 }), api.getDetections({ limit: 60 }), api.getHourlyAnalytics(),
      ]);
      setRpi(status.online); setRpiIp(status.ip || ""); setRpiOwner(status.owner || null); setRpiLinked(status.linked !== false); setRpiName(status.owner || "");
      setEnabledState(status.armed);
      setDetectingState(settings.detecting); setDetIntState(settings.detectionInterval);
      setLogs(logsRes);
      setPhotos(detRes);
      setRatCount(logsRes.filter((l) => l.isRat).length);
      setChart(chartRes);
    } catch (e) {
      if (e.status === 401) signOut();
      if (e.code === "MUST_CHANGE_PASSWORD") setScreen("force");
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    try { const r = await api.getNotifications(40); setNotifItems(r.items); setUnread(r.unread); }
    catch { /* shown again on the next poll */ }
  }, []);

  useEffect(() => {
    if (screen !== "dashboard") return;
    refreshCore();
    loadNotifications();
    const poll = setInterval(() => { refreshCore(); loadNotifications(); }, 30000);
    const chartPoll = setInterval(() => api.getHourlyAnalytics().then(setChart).catch(() => {}), 5 * 60000);

    const closeWs = connectEvents((evt) => {
      if (evt.type === "notification") {
        const n = evt.payload;
        setNotifItems((prev) => [n, ...prev.filter((x) => x.id !== n.id)].slice(0, 60));
        setUnread((u) => u + 1);
        try {
          if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.visibilityState !== "visible") {
            new Notification(n.title, { body: n.message, tag: `n-${n.id}` });
          }
        } catch { /* desktop alerts are optional */ }
      } else if (evt.type === "notifications_unread") {
        setUnread(evt.payload.unread);
        if (evt.payload.unread === 0) setNotifItems((prev) => prev.map((x) => ({ ...x, isRead: true })));
      } else if (evt.type === "activity_log") {
        setLogTick((t) => t + 1);
      } else if (evt.type === "detection") {
        setLogs((prev) => [evt.payload, ...prev].slice(0, 300));
        setPhotos((prev) => [{ id: evt.payload.id.replace("det-", ""), ts: evt.payload.ts, tsStr: evt.payload.tsStr, dateStr: evt.payload.dateStr, confidence: evt.payload.confidence, url: evt.payload.photoId, escalated: evt.payload.isLast }, ...prev].slice(0, 100));
        setRatCount((c) => c + 1);
        setRatAlert(true); setSeqStep(0); setLastNow(false);
        clearTimeout(ratAlertTimer.current);
        ratAlertTimer.current = setTimeout(() => setRatAlert(false), 60000);
      } else if (evt.type === "trigger_ack" || evt.type === "trigger_requested") {
        const p = evt.payload;
        setLogs((prev) => {
          const idx = prev.findIndex((l) => l.id === p.id);
          if (idx === -1) return [p, ...prev].slice(0, 300);
          const copy = [...prev]; copy[idx] = { ...copy[idx], ...p }; return copy;
        });
        if (evt.type === "trigger_ack") {
          setFiringKey((cur) => (cur === p.type ? null : cur));
          if (p.user === "auto-detect") {
            const stepIdx = AUTO_SEQ.indexOf(p.type);
            if (stepIdx !== -1) setSeqStep(stepIdx + 1);
            if (p.isLast) { setLastNow(true); setTimeout(() => setLastNow(false), 5000); }
          }
        } else {
          setFiringKey(p.type);
        }
      } else if (evt.type === "status") {
        setRpi(evt.payload.online); setRpiIp(evt.payload.ip || ""); setRpiOwner(evt.payload.owner || null); setRpiName(evt.payload.owner || ""); setEnabledState(evt.payload.armed);
      } else if (evt.type === "settings") {
        setDetectingState(evt.payload.detecting); setDetIntState(evt.payload.detectionInterval);
      } else if (evt.type === "accounts_changed" && page === "admin") {
        loadAccounts();
      }
    });

    return () => { clearInterval(poll); clearInterval(chartPoll); closeWs(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen]);

  async function loadAccounts() {
    if (!isAdmin) return;
    setAccountsLoading(true);
    try { setAccounts(await api.getAccounts()); }
    catch (e) { flashToast(e.message); }
    finally { setAccountsLoading(false); }
  }
  useEffect(() => { if (screen === "dashboard" && isAdmin && (page === "admin" || page === "dashboard")) loadAccounts(); }, [screen, page, isAdmin]); // eslint-disable-line

  const counts = {
    lights: logs.filter((l) => l.type === "lights").length,
    audio: logs.filter((l) => l.type === "audio").length,
    pepper: logs.filter((l) => l.type === "pepper").length,
    last: logs.filter((l) => l.type === "last").length,
    vibrate: logs.filter((l) => l.type === "vibrate").length,
  };

  function signOut() {
    if (getToken()) api.logout().catch(() => {});
    clearSession();
    setScreen("landing"); setUser(null); setRole(null); setEmail(null); setPage("dashboard");
    setNotifItems([]); setUnread(0); setRatAlert(false); setLogs([]); setPhotos([]); setRatCount(0);
  }
  function onSignedIn(token, user) {
    storeSession(token, user);
    setUser(user.username); setRole(user.role); setEmail(user.email || null);
    setPage(user.role === "admin" ? "admin" : "dashboard");
    setLoginNotice("");
    setScreen(user.mustChangePassword ? "force" : "dashboard");
  }
  async function toggleNotifRead(n) {
    try {
      const r = await api.markNotification(n.id, !n.isRead);
      setNotifItems((prev) => prev.map((x) => (x.id === n.id ? r.item : x)));
      setUnread(r.unread);
    } catch (e) { flashToast(e.message); }
  }
  async function readAllNotifs() {
    try { await api.markAllNotificationsRead(); setNotifItems((prev) => prev.map((x) => ({ ...x, isRead: true }))); setUnread(0); }
    catch (e) { flashToast(e.message); }
  }
  function openNotification(n) {
    if (!n.isRead) toggleNotifRead(n);
    const link = n.link || "";
    if (link.startsWith("photo:")) {
      if (isAdmin) { setPage("activity"); return; }
      setNotifView(link.slice(6)); setPage("activity"); return;
    }
    const allowed = isAdmin ? ["admin", "activity", "settings", "logs"] : ["dashboard", "triggers", "activity", "analytics", "settings"];
    if (allowed.includes(link)) setPage(link);
    else if (link === "dashboard" && isAdmin) setPage("activity");
  }

  async function onFire(type) {
    setFiringKey(type);
    setTriggerNotice(null);
    try {
      await api.fireTrigger(type, 2);
    } catch (e) {
      setFiringKey(null);
      setTriggerNotice(e.message || "Could not fire trigger");
      setTimeout(() => setTriggerNotice(null), 5000);
    }
  }

  async function setEnabledOne(key, value) {
    const next = { ...enabled, [key]: value };
    setEnabledState(next);
    try { await api.updateSettings({ armed: { [key]: value } }); }
    catch (e) { setEnabledState(enabled); flashToast(e.message); }
  }
  async function setDetecting(value) {
    setDetectingState(value);
    try { await api.updateSettings({ detecting: value }); }
    catch (e) { setDetectingState(!value); flashToast(e.message); }
  }
  async function setDetInt(value) {
    setDetIntState(value);
    try { await api.updateSettings({ detectionInterval: value }); }
    catch (e) { flashToast(e.message); }
  }

  async function onConnectDevice(ip) {
    const status = await api.connectDevice(ip);
    setRpiIp(status.ip); setRpiOwner(status.owner); setRpi(status.online);
  }
  async function onDisconnectDevice() {
    const status = await api.disconnectDevice();
    setRpiIp(""); setRpiOwner(null); setRpi(false);
  }

  async function onCreateAccount(username, newEmail, role, deviceCode) {
    const r = await api.createAccount(username, newEmail, role, deviceCode);
    await loadAccounts();
    return r;
  }
  async function onSendTemp(username) {
    const r = await api.sendTempPassword(username);
    await loadAccounts();
    return r;
  }
  async function onSetEmail(username, newEmail) {
    await api.patchAccount(username, { email: newEmail });
    await loadAccounts();
  }

  async function onSetRole(username, role) {
    try { await api.patchAccount(username, { role }); await loadAccounts(); }
    catch (e) { flashToast(e.message); }
  }
  async function onToggleActive(username, active) {
    try { await api.patchAccount(username, { active }); await loadAccounts(); }
    catch (e) { flashToast(e.message); }
  }
   async function onDeleteAccount(username, password) {
    await api.deleteAccount(username, password); // errors show inside the password panel
    await loadAccounts();
    flashToast(`Account "${username}" deleted`);
  }

    const MAIN_NAV = isAdmin
    ? [
        { key: "activity", label: "Device Reports" },
        { key: "logs", label: "Activity Logs" },
        { key: "settings", label: "Settings" },
      ]
    : [
        { key: "dashboard", label: "Dashboard" },
        { key: "triggers",  label: "Triggers" },
        { key: "activity",  label: "Activity" },
        { key: "analytics", label: "Analytics" },
        { key: "settings",  label: "Settings" },
      ];

  // ── Screen router ─────────────────────────────────────────────────────
  const themeProps = { theme, onToggleTheme: toggleTheme };
  if (screen === "landing") return <LandingPage onLogin={() => setScreen("login")} onRegister={() => setScreen("register")} {...themeProps} />;
  if (screen === "login") return (
    <LoginPage
      onSuccess={onSignedIn}
      onBack={() => setScreen("landing")}
      onRegister={() => setScreen("register")}
      onForgot={() => setScreen("forgot")}
      onNeedVerify={(em) => { setVerifyFor({ email: em, sendFailed: false }); setScreen("verify"); }}
      notice={loginNotice}
      {...themeProps}
    />
  );
  if (screen === "register") return (
    <RegisterPage onRegistered={(em, sent) => { setVerifyFor({ email: em, sendFailed: !sent }); setScreen("verify"); }} onLogin={() => setScreen("login")} {...themeProps} />
  );
  if (screen === "verify") return (
    <VerifyEmailPage email={verifyFor.email} sendFailed={verifyFor.sendFailed} onVerified={onSignedIn} onLogin={() => setScreen("login")} {...themeProps} />
  );
  if (screen === "forgot") return (
    <ForgotPasswordPage onDone={() => { setLoginNotice("Password reset. Sign in with your new password."); setScreen("login"); }} onLogin={() => setScreen("login")} {...themeProps} />
  );
  if (screen === "force") return (
    <ForcePasswordChangePage username={currentUser} onChanged={onSignedIn} onSignOut={signOut} {...themeProps} />
  );

  return (
    <div className="app">
      <nav className="navbar">
        <button className="nav-burger" aria-label="Menu" onClick={() => setMenuOpen((o) => !o)}>{menuOpen ? "✕" : "☰"}</button>
        <div className="nav-brand"><div className="brand-dot" /><span className="nav-brand-t">RATAVERT</span></div>
        <div className="nav-right" style={{ marginLeft: "auto" }}>
          <button className="theme-toggle" onClick={toggleTheme}>{theme === "dark" ? "☀" : "☾"}<span className="tt-lbl"> {theme === "dark" ? "Light" : "Dark"}</span></button>
          <span className="nav-time">{fmtT(clock)}</span>
          {!isAdmin && <span className={`nb ${rpiConnected ? "nb-rpi" : "nb-off"}`}>{rpiConnected ? "Pi Online" : "Pi Offline"}</span>}
          {isAdmin && <span className="nb nb-admin">Admin</span>}
          <NotificationCenter items={notifItems} unread={unread} onToggleRead={toggleNotifRead} onReadAll={readAllNotifs} onOpen={openNotification} />
          <div className="nav-user">{currentUser}</div>
          <button className="nav-out" onClick={() => setConfirmOut(true)}>Sign Out</button>
        </div>
      </nav>

      {confirmOut && (
        <div className="modal-back" onClick={() => setConfirmOut(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-title" style={{ color: "var(--text)" }}>Sign out?</div>
            <div className="modal-text">Do you want to sign out?</div>
            <div className="modal-actions">
              <button className="deact-btn" onClick={() => setConfirmOut(false)}>Cancel</button>
              <button className="del-btn solid" onClick={() => { setConfirmOut(false); signOut(); }}>Sign out</button>
            </div>
          </div>
        </div>
      )}

      {menuOpen && <div className="sb-backdrop" onClick={() => setMenuOpen(false)} />}
      <div className="body">
        <aside className={`sidebar ${menuOpen ? "open" : ""}`}>
            {isAdmin && (
             <div className="admin-zone">
              <div className="sb-label admin-lbl">Admin</div>
              <div className={`sb-item ${page === "admin" ? "active" : ""}`} onClick={() => setPage("admin")}>
                Admin Panel
              </div>
            </div>
          )}

          <div className="sb-section">
            <div className="sb-label">Navigation</div>
            {MAIN_NAV.map((n) => (
              <div key={n.key} className={`sb-item ${page === n.key ? "active" : ""}`} onClick={() => setPage(n.key)}>
                {n.label}
              </div>
            ))}
          </div>

          <div className="sb-divider" />

          {!isAdmin && (
            <>
              <div className={`rpi-panel ${rpiConnected ? "" : "offline"}`}>
                <div className="rpi-lbl">DEVICE STATUS</div>
                <div className="rpi-stat" style={{ color: rpiConnected ? "var(--tx-accent)" : "var(--red)" }}>
                  <span className="pdot" style={{ background: rpiConnected ? "var(--accent)" : "var(--red)" }} />
                  {!rpiLinked ? "NOT LINKED" : rpiConnected ? "ONLINE" : "OFFLINE"}
                </div>
                                <div className="rpi-ip">{!rpiLinked ? "Pi is missing — please ask the admin to link one to this account" : rpiIp ? `IP: ${rpiIp}${rpiOwner ? ` · ${rpiOwner}` : ""}` : "Pi is not connected"}</div>
              </div>

                 <div className={`det-panel ${scanning ? "active" : ""}`}>
                <div className="det-lbl">DETECTION</div>
                <div className="det-stat" style={{ color: scanning ? "var(--red)" : "var(--dim)" }}>
                  <span className="pdot" style={{ background: scanning ? "var(--red)" : "var(--muted)" }} />
                  {!rpiConnected ? "INACTIVE" : detecting ? "ACTIVE" : "PAUSED"}
                </div>
                <div className="det-cnt">{ratCount} detected</div>
              </div>            </>
          )}

          <div className="sb-footer">
            <div><span className="pdot" style={{ background: "var(--accent)", marginRight: 6 }} />{isAdmin ? "Admin access" : "Standard access"}</div>
            <div style={{ marginTop: "3px", color: "var(--muted)" }}>v1.0 · {currentUser}</div>
          </div>
        </aside>

        <div className="main">
          {ratAlert && <RatAlert seqStep={seqStep} lastNow={lastNow} onDismiss={() => setRatAlert(false)} />}
          <div className="content">
            {page === "dashboard" && (isAdmin
              ? <DeviceReportsPage />
              : <>{!rpiLinked && <div className="nodev-card"><b>No device linked yet.</b> Contact your administrator to link your RatAvert unit. Detections, triggers and analytics will appear here once it is linked.</div>}<Dashboard logs={logs} chartData={chart} enabled={enabled} counts={counts} ratCount={ratCount} detecting={detecting} rpiConnected={rpiConnected} photoCount={photos.length} /></>)}
            {page === "triggers" && <Triggers logs={logs} enabled={enabled} setEnabled={setEnabledOne} onFire={onFire} firingKey={firingKey} rpiConnected={rpiConnected} notice={triggerNotice} />}
            {page === "activity" && (isAdmin ? <DeviceReportsPage /> : <ActivityPage logs={logs} photos={photos} deviceLabel={rpiName || currentUser || "RatAvert Pi"} openUrl={notifView} onOpened={() => setNotifView(null)} />)}
            {page === "analytics" && <AnalyticsPage logs={logs} chartData={chart} counts={counts} ratCount={ratCount} />}
            {page === "settings" && (
              <Settings
                enabled={enabled} setEnabled={setEnabledOne}
                detecting={detecting} setDetecting={setDetecting}
                detInt={detInt} setDetInt={setDetInt}
                rpiConnected={rpiConnected} rpiIp={rpiIp} rpiOwner={rpiOwner}
                currentUser={currentUser} isAdmin={isAdmin} email={email}
                onConnect={onConnectDevice} onDisconnect={onDisconnectDevice}
                fetchInstallCommand={api.getInstallCommand}
              />
            )}
            {page === "logs" && (isAdmin ? <ActivityLogsPage liveTick={logTick} /> : <AccessDenied />)}
            {page === "admin" && (isAdmin
              ? <AdminPanel accountsProps={{ accounts, loading: accountsLoading, currentUser, onCreate: onCreateAccount, onSetRole, onToggleActive, onDelete: onDeleteAccount, onSendTemp, onSetEmail, onReload: loadAccounts }} />
              : <AccessDenied />)}
          </div>
        </div>
      </div>
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

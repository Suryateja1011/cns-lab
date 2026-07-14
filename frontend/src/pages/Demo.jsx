import { useState, useRef } from "react";
import axios from "axios";

const PRESETS = ["password", "admin123", "letmein", "qwerty99", "iloveyou", "dragon"];
const CORRECT = "MasterPassword123!";

export default function Demo() {
  const [pwd, setPwd] = useState("admin123");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [logs, setLogs] = useState([
    { t: "gray", m: "$ HoneyVault Brute-Force Simulator" },
    { t: "gray", m: "$ Target: honeyvault.enc" },
    { t: "gray", m: "$ ─────────────────────────────────" },
    { t: "yellow", m: "$ Enter a password to attempt decryption..." },
  ]);
  const attemptRef = useRef(0);
  const logRef = useRef(null);

  const C = { gray: "#6b7280", green: "#22c55e", yellow: "#eab308", red: "#ef4444", blue: "#7c6ff7", white: "#e2e2f0" };

  function addLog(m, t = "white") {
    setLogs(p => [...p, { t, m }]);
    setTimeout(() => { if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight; }, 50);
  }

  async function tryPassword(password = pwd) {
    if (!password.trim() || loading) return;
    setLoading(true);
    attemptRef.current += 1;
    const n = attemptRef.current;

    addLog(` `, "gray");
    addLog(`$ [Attempt #${n}] password: "${password}"`, "gray");
    addLog(`  → Deriving AES-256 key via PBKDF2 (200k iterations)...`, "gray");
    addLog(`  → Decrypting honeyvault.enc...`, "gray");

    try {
      const res = await axios.post("/api/demo/attack", { password }, { withCredentials: true });
      const data = res.data;

      if (data.is_real) {
        addLog(`  ✅ CORRECT — Real vault decrypted (${data.total} entries)`, "green");
      } else {
        addLog(`  🎭 Decryption "succeeded" — ${data.total} fake entries returned`, "yellow");
        addLog(`     Attacker sees realistic fake credentials`, "gray");
        addLog(`  🚨 Canary logged — IP + password recorded`, "red");
      }
      setResult(data);
    } catch {
      addLog(`  ✗ Error — is Flask running on port 5000?`, "red");
    } finally {
      setLoading(false);
    }
  }

  async function runBruteForce() {
    const passwords = ["password", "admin123", "letmein", "iloveyou", "qwerty", "dragon", CORRECT];
    addLog(` `, "gray");
    addLog(`$ Starting automated brute-force (${passwords.length} attempts)...`, "blue");
    for (const p of passwords) {
      setPwd(p);
      await tryPassword(p);
      await new Promise(r => setTimeout(r, 800));
    }
    addLog(` `, "gray");
    addLog(`$ Complete. Attacker got "valid" data on EVERY attempt.`, "blue");
    addLog(`$ Without honey encryption: wrong password = obvious failure.`, "gray");
  }

  return (
    <div style={{ maxWidth: 1050, margin: "0 auto", padding: "2rem" }}>

      {/* Header */}
      <div className="text-center" style={{ marginBottom: "2rem" }}>
        <span className="badge badge-red" style={{ marginBottom: "0.8rem", display: "inline-block" }}>LIVE DEMO</span>
        <h2 style={{ fontWeight: 700, marginBottom: 8 }}>
          Brute-Force <span style={{ color: "var(--purple)" }}>Attack Simulator</span>
        </h2>
        <p className="text-muted" style={{ maxWidth: 520, margin: "0 auto", lineHeight: 1.7, fontSize: "0.88rem" }}>
          Every password — right or wrong — decrypts to valid-looking data. The attacker cannot tell which is real.
        </p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5rem" }}>

        {/* Terminal log */}
        <div style={{ background: "#0d0d12", border: "1px solid var(--border)", borderRadius: 10, overflow: "hidden" }}>
          <div style={{ background: "#18181f", padding: "8px 14px", borderBottom: "1px solid var(--border)", display: "flex", gap: 6, alignItems: "center" }}>
            {["#ff5f57", "#ffbd2e", "#28c840"].map(c => <div key={c} style={{ width: 11, height: 11, borderRadius: "50%", background: c }} />)}
            <span style={{ color: "#555", fontSize: "0.75rem", marginLeft: 6 }}>attacker@kali — brute_force honeyvault.enc</span>
          </div>
          <div ref={logRef} style={{ padding: "1rem", fontFamily: "'JetBrains Mono',monospace", fontSize: "0.79rem", lineHeight: 1.9, minHeight: 280, maxHeight: 360, overflowY: "auto" }}>
            {logs.map((l, i) => <div key={i} style={{ color: C[l.t] || C.white }}>{l.m}</div>)}
            {loading && <div style={{ color: C.blue }}>  ⏳ running...</div>}
          </div>
        </div>

        {/* Controls */}
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div className="card">
            <h6 style={{ fontWeight: 600, marginBottom: "1rem" }}>🔐 Attempt Decryption</h6>

            <label className="form-label">PASSWORD TO TRY</label>
            <div style={{ display: "flex", gap: 8, marginBottom: "1rem" }}>
              <input value={pwd} onChange={e => setPwd(e.target.value)}
                onKeyDown={e => e.key === "Enter" && tryPassword()}
                className="form-input mono" placeholder="Type any password..." />
              <button className="btn btn-purple" onClick={() => tryPassword()} disabled={loading}>
                Try →
              </button>
            </div>

            <p style={{ fontSize: "0.75rem", color: "var(--muted)", marginBottom: 8, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.04em" }}>
              Quick Presets
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: "1rem" }}>
              {PRESETS.map(p => (
                <button key={p} onClick={() => { setPwd(p); tryPassword(p); }}
                  style={{ background: "var(--bg)", border: "1px solid var(--border)", color: "var(--muted)", borderRadius: 6, padding: "4px 10px", fontSize: "0.77rem", cursor: "pointer", fontFamily: "'JetBrains Mono',monospace" }}>
                  {p}
                </button>
              ))}
              <button onClick={() => { setPwd(CORRECT); tryPassword(CORRECT); }}
                style={{ background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.3)", color: "var(--green)", borderRadius: 6, padding: "4px 10px", fontSize: "0.77rem", cursor: "pointer", fontFamily: "'JetBrains Mono',monospace" }}>
                ✓ correct key
              </button>
            </div>

            <button onClick={runBruteForce} disabled={loading} className="btn btn-ghost btn-full" style={{ fontSize: "0.85rem" }}>
              ⚡ Run Automated Sequence (7 attempts)
            </button>
          </div>

          {/* Comparison card */}
          <div className="card" style={{ fontSize: "0.82rem" }}>
            <p style={{ fontWeight: 600, marginBottom: "0.8rem" }}>Why honey encryption wins here</p>
            {[
              ["Normal encryption", "Wrong password → error → attacker tries again", "red"],
              ["Honey encryption", "Wrong password → fake vault → attacker confused", "green"],
            ].map(([title, desc, color]) => (
              <div key={title} style={{ display: "flex", gap: 10, marginBottom: 8, alignItems: "flex-start" }}>
                <span style={{ color: `var(--${color})`, marginTop: 2 }}>{color === "green" ? "✓" : "✗"}</span>
                <div>
                  <span style={{ fontWeight: 600, color: `var(--${color})` }}>{title}:</span>
                  <span className="text-muted"> {desc}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Result */}
      {result && (
        <div style={{ marginTop: "1.5rem", background: "#0d0d12", border: `1px solid ${result.is_real ? "rgba(34,197,94,0.4)" : "rgba(239,68,68,0.4)"}`, borderRadius: 10, overflow: "hidden" }}>
          <div style={{ padding: "0.8rem 1.2rem", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: "0.85rem", fontWeight: 700, color: result.is_real ? "var(--green)" : "var(--red)" }}>
              {result.is_real ? "✅ REAL VAULT" : "🎭 DECOY VAULT (attacker sees this)"}
            </span>
            <span className={`badge ${result.is_real ? "badge-green" : "badge-red"}`}>
              {result.is_real ? "AUTHENTICATED" : "HONEY TRAP"}
            </span>
          </div>
          <div style={{ padding: "1rem", overflowX: "auto" }}>
            <p style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: "0.75rem", color: "var(--muted)", marginBottom: "0.8rem" }}>
              Password tried: "{result.password_tried}" · {result.total} entries decrypted
            </p>
            <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: "'JetBrains Mono',monospace", fontSize: "0.78rem" }}>
              <thead>
                <tr>{["Site", "Username", "Password", "Created"].map(h => (
                  <th key={h} style={{ padding: "5px 12px", textAlign: "left", color: "var(--muted)", fontWeight: 600, borderBottom: "1px solid var(--border)" }}>{h}</th>
                ))}</tr>
              </thead>
              <tbody>
                {result.entries.slice(0, 6).map((e, i) => (
                  <tr key={i} style={{ borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
                    <td style={{ padding: "6px 12px", color: "var(--purple)" }}>{e.site}</td>
                    <td style={{ padding: "6px 12px", color: "var(--muted)" }}>{e.username}</td>
                    <td style={{ padding: "6px 12px", color: result.is_real ? "var(--green)" : "var(--yellow)" }}>{e.password}</td>
                    <td style={{ padding: "6px 12px", color: "var(--muted)" }}>{e.created}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
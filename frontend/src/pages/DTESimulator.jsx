import { useState } from "react";
import axios from "axios";

/* ─── colour tokens ───────────────────────────────────────────────── */
const C = {
  purple:  "#7c6ff7",
  orange:  "#f59e0b",
  green:   "#22c55e",
  red:     "#ef4444",
  yellow:  "#eab308",
  cyan:    "#06b6d4",
  muted:   "#6b7280",
  text:    "#e2e2f0",
  bg:      "#0d0d12",
  card:    "#13131a",
  border:  "rgba(255,255,255,0.07)",
};

/* ─── tiny helpers ────────────────────────────────────────────────── */
function Mono({ children, color = C.text, size = "0.78rem" }) {
  return (
    <span style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: size, color }}>
      {children}
    </span>
  );
}

function HexBlock({ hex, highlight = [], chunkSize = 2 }) {
  const pairs = [];
  for (let i = 0; i < hex.length; i += chunkSize) {
    pairs.push(hex.slice(i, i + chunkSize));
  }
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
      {pairs.map((p, i) => (
        <span
          key={i}
          style={{
            fontFamily: "'JetBrains Mono',monospace",
            fontSize: "0.72rem",
            padding: "2px 5px",
            borderRadius: 4,
            background: highlight.includes(i) ? "rgba(124,111,247,0.25)" : "rgba(255,255,255,0.05)",
            color:      highlight.includes(i) ? C.purple : C.muted,
            border:     highlight.includes(i) ? "1px solid rgba(124,111,247,0.5)" : "1px solid transparent",
          }}
        >
          {p}
        </span>
      ))}
    </div>
  );
}

function StepBadge({ n }) {
  return (
    <div style={{
      width: 28, height: 28, borderRadius: "50%",
      background: "linear-gradient(135deg,#7c6ff7,#5b54d4)",
      display: "flex", alignItems: "center", justifyContent: "center",
      fontSize: "0.78rem", fontWeight: 700, color: "#fff", flexShrink: 0,
    }}>{n}</div>
  );
}

function StepCard({ n, title, subtitle, children, accent = C.purple }) {
  return (
    <div style={{
      background: C.card, border: `1px solid ${C.border}`,
      borderLeft: `3px solid ${accent}`,
      borderRadius: 10, padding: "1.2rem 1.4rem", marginBottom: "1rem",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: "0.9rem" }}>
        <StepBadge n={n} />
        <div>
          <div style={{ fontWeight: 700, fontSize: "0.95rem" }}>{title}</div>
          {subtitle && <div style={{ fontSize: "0.77rem", color: C.muted, marginTop: 2 }}>{subtitle}</div>}
        </div>
      </div>
      {children}
    </div>
  );
}

function Arrow() {
  return (
    <div style={{ textAlign: "center", color: C.muted, fontSize: "1.2rem", margin: "0.2rem 0" }}>↓</div>
  );
}

function Row({ label, value, color = C.text, mono = true }) {
  return (
    <div style={{ display: "flex", gap: 12, alignItems: "flex-start", marginBottom: 6, flexWrap: "wrap" }}>
      <span style={{ color: C.muted, fontSize: "0.75rem", minWidth: 110, flexShrink: 0, paddingTop: 1 }}>{label}</span>
      {mono
        ? <Mono color={color}>{value}</Mono>
        : <span style={{ fontSize: "0.82rem", color }}>{value}</span>}
    </div>
  );
}

function MathPill({ expr, result }) {
  return (
    <div style={{
      display: "inline-flex", alignItems: "center", gap: 8,
      background: "rgba(124,111,247,0.08)", border: "1px solid rgba(124,111,247,0.2)",
      borderRadius: 8, padding: "4px 10px", fontSize: "0.75rem",
      fontFamily: "'JetBrains Mono',monospace", flexWrap: "wrap",
    }}>
      <span style={{ color: C.muted }}>{expr}</span>
      <span style={{ color: C.muted }}>→</span>
      <span style={{ color: C.purple, fontWeight: 700 }}>{result}</span>
    </div>
  );
}

/* ─── slot detail panel ───────────────────────────────────────────── */
function SlotDetail({ slot, expanded }) {
  if (!expanded) return null;
  const hexPairs = slot.raw_hex.match(/.{1,2}/g) || [];
  // byte ranges: site 0–3, user 4–7, pass 8–11, note 12–15, date 16–19
  const siteRange  = [0,1,2,3];
  const userRange  = [4,5,6,7];
  const passRange  = [8,9,10,11];
  const noteRange  = [12,13,14,15];
  const dateRange  = [16,17,18,19];

  return (
    <div style={{ marginTop: "0.8rem", borderTop: `1px solid ${C.border}`, paddingTop: "0.8rem" }}>
      <div style={{ fontSize: "0.75rem", color: C.muted, marginBottom: 8 }}>
        Raw decrypted bytes for this 47-byte slot (first 20 shown):
      </div>
      <HexBlock hex={slot.raw_hex} highlight={[...siteRange,...userRange,...passRange,...noteRange,...dateRange]} />

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.8rem", marginTop: "1rem" }}>
        {[
          { label: "🌐 Site",     range:"bytes[0:4]", seed: slot.site_seed, mod: slot.site_mod, idx: slot.site_index, result: slot.site,     color: C.cyan   },
          { label: "👤 Username", range:"bytes[4:8]", seed: slot.user_seed, mod: slot.user_mod, idx: slot.user_index, result: slot.username,  color: C.purple },
          { label: "🔑 Password", range:"bytes[8:12]",seed: slot.pass_seed, mod: slot.pass_mod, idx: slot.pass_index, result: slot.password,  color: C.orange },
          { label: "📝 Notes",    range:"bytes[12:16]",seed:slot.note_seed, mod: slot.note_mod, idx: slot.note_index, result: slot.notes,     color: C.muted  },
        ].map(f => (
          <div key={f.label} style={{
            background: "rgba(255,255,255,0.02)", borderRadius: 8,
            border: `1px solid ${C.border}`, padding: "0.7rem",
          }}>
            <div style={{ fontWeight: 600, fontSize: "0.8rem", marginBottom: 6 }}>{f.label}</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <MathPill expr={`int(${f.range}, 'little')`} result={f.seed.toLocaleString()} />
              <MathPill expr={`${f.seed.toLocaleString()} % ${f.mod}`} result={`index ${f.idx}`} />
              <div style={{
                background: "rgba(255,255,255,0.04)", borderRadius: 6, padding: "4px 8px",
                fontSize: "0.75rem", fontFamily: "'JetBrains Mono',monospace", color: f.color,
                wordBreak: "break-all", marginTop: 2,
              }}>
                → {f.result}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ─── decoy table ─────────────────────────────────────────────────── */
function DecoyTable({ slots }) {
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.79rem", fontFamily: "'JetBrains Mono',monospace" }}>
        <thead>
          <tr>
            {["#","Site","Username","Password","Notes","Created"].map(h => (
              <th key={h} style={{ padding: "6px 12px", textAlign: "left", color: C.muted, fontWeight: 600, borderBottom: `1px solid ${C.border}` }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {slots.map(s => (
            <tr key={s.slot} style={{ borderBottom: `1px solid rgba(255,255,255,0.03)` }}>
              <td style={{ padding: "6px 12px", color: C.muted }}>{s.slot + 1}</td>
              <td style={{ padding: "6px 12px", color: C.cyan }}>{s.site}</td>
              <td style={{ padding: "6px 12px", color: C.muted }}>{s.username}</td>
              <td style={{ padding: "6px 12px", color: C.orange }}>{s.password}</td>
              <td style={{ padding: "6px 12px", color: C.muted }}>{s.notes}</td>
              <td style={{ padding: "6px 12px", color: C.muted }}>{s.created}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ─── comparison panel ────────────────────────────────────────────── */
function ComparePanel({ dataA, dataB }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
      {[dataA, dataB].map((d, i) => (
        <div key={i} style={{
          background: C.card, border: `1px solid ${C.border}`,
          borderTop: `3px solid ${i === 0 ? C.orange : C.cyan}`,
          borderRadius: 10, overflow: "hidden",
        }}>
          <div style={{
            background: "rgba(255,255,255,0.03)", padding: "0.6rem 1rem",
            borderBottom: `1px solid ${C.border}`, fontSize: "0.82rem",
          }}>
            <span style={{ color: C.muted }}>Password tried: </span>
            <Mono color={i === 0 ? C.orange : C.cyan}>{d.password}</Mono>
          </div>
          <div style={{ padding: "0.8rem" }}>
            {d.slots.slice(0, 5).map(s => (
              <div key={s.slot} style={{
                display: "flex", flexDirection: "column", gap: 1,
                padding: "5px 0", borderBottom: `1px solid rgba(255,255,255,0.03)`,
              }}>
                <Mono color={C.cyan} size="0.75rem">{s.site}</Mono>
                <Mono color={C.muted} size="0.7rem">{s.username}</Mono>
                <Mono color={C.orange} size="0.7rem">{s.password}</Mono>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ─── main page ───────────────────────────────────────────────────── */
export default function DTESimulator() {
  const [pwd, setPwd]           = useState("dragon");
  const [data, setData]         = useState(null);
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState("");
  const [expanded, setExpanded] = useState(0);           // which slot is expanded
  const [compareData, setCompareData] = useState(null);
  const [comparePwd, setComparePwd]   = useState("password");
  const [compareLoading, setCompareLoading] = useState(false);

  const PRESETS = ["dragon", "password", "admin123", "letmein", "qwerty99", "iloveyou"];

  async function simulate(password = pwd) {
    setLoading(true); setError(""); setData(null); setCompareData(null);
    try {
      const res = await axios.post("/api/dte/simulate", { password }, { withCredentials: true });
      setData(res.data);
      setExpanded(0);
    } catch (e) {
      setError(e.response?.data?.error || "Simulation failed. Is the vault created?");
    } finally { setLoading(false); }
  }

  async function runCompare() {
    if (!data) return;
    setCompareLoading(true);
    try {
      const res = await axios.post("/api/dte/simulate", { password: comparePwd }, { withCredentials: true });
      setCompareData(res.data);
    } catch { /* silent */ } finally { setCompareLoading(false); }
  }

  /* hex-pair groups for display */
  const hexGroup = (hex, n = 2) => hex?.match(new RegExp(`.{1,${n}}`, "g")) || [];

  return (
    <div style={{ maxWidth: 1060, margin: "0 auto", padding: "2rem 1.5rem" }}>

      {/* ── Header ── */}
      <div className="text-center" style={{ marginBottom: "2.5rem" }}>
        <span className="badge badge-red" style={{ marginBottom: "0.7rem", display: "inline-block" }}>
          INTERACTIVE SIMULATOR
        </span>
        <h2 style={{ fontWeight: 700, marginBottom: 8, fontSize: "1.6rem" }}>
          🧬 DTE <span style={{ color: C.purple }}>Honey Encryption</span> Simulator
        </h2>
        <p style={{ color: C.muted, maxWidth: 560, margin: "0 auto", lineHeight: 1.7, fontSize: "0.88rem" }}>
          Enter <em>any</em> wrong password below and watch, step by step, how the DTE
          transforms random decrypted bytes into a completely believable vault —
          with real site names, realistic usernames, and human-style passwords.
        </p>
      </div>

      {/* ── Input panel ── */}
      <div className="card" style={{ marginBottom: "2rem" }}>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
          <div style={{ flex: 1, minWidth: 200 }}>
            <label className="form-label">WRONG PASSWORD TO SIMULATE</label>
            <input
              className="form-input mono"
              value={pwd}
              onChange={e => setPwd(e.target.value)}
              onKeyDown={e => e.key === "Enter" && simulate()}
              placeholder="e.g. dragon"
            />
          </div>
          <button
            className="btn btn-purple"
            onClick={() => simulate()}
            disabled={loading || !pwd}
            style={{ height: 40, paddingInline: "1.5rem" }}
          >
            {loading ? "Simulating…" : "▶ Simulate DTE"}
          </button>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: "0.9rem" }}>
          <span style={{ fontSize: "0.75rem", color: C.muted, alignSelf: "center" }}>Presets:</span>
          {PRESETS.map(p => (
            <button key={p} onClick={() => { setPwd(p); simulate(p); }}
              style={{
                background: "var(--bg)", border: `1px solid ${C.border}`,
                color: C.muted, borderRadius: 6, padding: "3px 10px",
                fontSize: "0.75rem", cursor: "pointer", fontFamily: "'JetBrains Mono',monospace",
              }}>
              {p}
            </button>
          ))}
        </div>

        {error && <div className="alert alert-red" style={{ marginTop: "0.8rem" }}>{error}</div>}
      </div>

      {/* ── Step-by-step breakdown ── */}
      {data && (
        <>
          {/* Step 1 — Key Derivation */}
          <StepCard n={1} title="PBKDF2 Key Derivation" subtitle="Password → 256-bit AES key via 200,000 SHA-256 rounds" accent={C.purple}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
              <div>
                <Row label="Password" value={`"${data.password}"`} color={C.orange} />
                <Row label="Salt (hex)" value={data.salt_hex.slice(0,32) + "…"} color={C.muted} />
                <Row label="Iterations" value="200,000 × SHA-256" color={C.muted} />
                <Row label="Output" value="32 bytes (256-bit key)" color={C.muted} />
              </div>
              <div>
                <div style={{ fontSize: "0.75rem", color: C.muted, marginBottom: 6 }}>Derived key (32 bytes):</div>
                <HexBlock hex={data.key_hex} />
              </div>
            </div>
            <div style={{
              marginTop: "0.8rem", padding: "0.6rem 0.9rem",
              background: "rgba(124,111,247,0.08)", borderRadius: 8, fontSize: "0.78rem",
              fontFamily: "'JetBrains Mono',monospace",
            }}>
              <span style={{ color: C.muted }}>PBKDF2(</span>
              <span style={{ color: C.orange }}>"{data.password}"</span>
              <span style={{ color: C.muted }}>, salt, dkLen=32, count=200_000) → </span>
              <span style={{ color: C.purple }}>{data.key_hex.slice(0, 16)}…</span>
            </div>
          </StepCard>

          <Arrow />

          {/* Step 2 — AES-CTR Decryption */}
          <StepCard n={2} title="AES-256-CTR Decryption" subtitle="Any key decrypts the 480-byte ciphertext — no padding, no error possible" accent={C.cyan}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
              <div>
                <Row label="Mode" value="AES-256-CTR (Counter)" color={C.cyan} />
                <Row label="Nonce" value={data.nonce_hex} color={C.muted} />
                <Row label="Input" value="480-byte ciphertext" color={C.muted} />
                <Row label="Output" value="480-byte payload (random bytes)" color={C.muted} />
              </div>
              <div>
                <div style={{ fontSize: "0.75rem", color: C.muted, marginBottom: 6 }}>First 24 decrypted bytes:</div>
                <HexBlock hex={data.payload_preview} />
                <div style={{
                  marginTop: "0.6rem", padding: "5px 8px", borderRadius: 6,
                  background: "rgba(6,182,212,0.08)", fontSize: "0.72rem", color: C.cyan,
                }}>
                  ✓ CTR mode has no padding — decryption <strong>always succeeds</strong> regardless of key
                </div>
              </div>
            </div>
          </StepCard>

          <Arrow />

          {/* Step 3 — Magic header check */}
          <StepCard
            n={3}
            title="Magic Header Check"
            subtitle="Bytes [0:4] reveal whether the correct key was used"
            accent={data.is_real ? C.green : C.yellow}
          >
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
              <div>
                <Row label="Expected" value="48 4e 59 56  (HNYV)" color={C.green} />
                <Row label="Got"
                  value={data.magic_got.match(/.{1,2}/g)?.join(" ") || data.magic_got}
                  color={data.is_real ? C.green : C.red}
                />
                <div style={{ marginTop: "0.5rem" }}>
                  <span style={{
                    display: "inline-flex", alignItems: "center", gap: 6, padding: "5px 12px",
                    borderRadius: 20, fontSize: "0.78rem", fontWeight: 700,
                    background: data.is_real ? "rgba(34,197,94,0.15)" : "rgba(234,179,8,0.15)",
                    color: data.is_real ? C.green : C.yellow,
                    border: `1px solid ${data.is_real ? "rgba(34,197,94,0.3)" : "rgba(234,179,8,0.3)"}`,
                  }}>
                    {data.is_real ? "✓ MATCH — Real vault" : "✗ MISMATCH — Entering Decoy Mode"}
                  </span>
                </div>
              </div>
              <div style={{ fontSize: "0.8rem", lineHeight: 1.7, color: C.muted }}>
                <p style={{ marginBottom: 6 }}>
                  The magic header <Mono color={C.green}>HNYV</Mono> is only present when the <em>correct</em> key is used.
                </p>
                <p>
                  With a wrong password the first 4 bytes are random —
                  so the system knows to activate the <Mono color={C.yellow}>DTE decoy generator</Mono>.
                </p>
              </div>
            </div>
          </StepCard>

          {!data.is_real && (
            <>
              <Arrow />

              {/* Step 4 — DTE Seed Extraction */}
              <StepCard n={4} title="DTE Seed Extraction" subtitle="Each 47-byte credential slot is mapped to realistic-looking data" accent={C.orange}>
                <p style={{ fontSize: "0.82rem", color: C.muted, marginBottom: "1rem", lineHeight: 1.6 }}>
                  The 480-byte payload is split into <strong style={{ color: C.text }}>10 slots of 47 bytes</strong> each.
                  Non-overlapping byte ranges within each slot act as <strong style={{ color: C.orange }}>independent seeds</strong> —
                  a modulo operation maps each seed to an index in the corresponding curated list
                  (100 sites · 50 usernames · 48 passwords).
                </p>

                {/* list sizes summary */}
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: "1rem" }}>
                  {[
                    { label: "DECOY_SITES",     size: data.total_sites,     color: C.cyan   },
                    { label: "DECOY_USERNAMES", size: data.total_usernames, color: C.purple },
                    { label: "DECOY_PASSWORDS", size: data.total_passwords, color: C.orange },
                    { label: "DECOY_NOTES",     size: data.total_notes,     color: C.muted  },
                  ].map(l => (
                    <div key={l.label} style={{
                      padding: "4px 12px", borderRadius: 6, fontSize: "0.75rem",
                      background: "rgba(255,255,255,0.04)", border: `1px solid ${C.border}`,
                      fontFamily: "'JetBrains Mono',monospace",
                    }}>
                      <span style={{ color: l.color }}>{l.label}</span>
                      <span style={{ color: C.muted }}> [{l.size} items]</span>
                    </div>
                  ))}
                </div>

                {/* slot selector */}
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: "0.8rem" }}>
                  {data.slots.map(s => (
                    <button key={s.slot}
                      onClick={() => setExpanded(expanded === s.slot ? -1 : s.slot)}
                      style={{
                        padding: "4px 12px", borderRadius: 6, fontSize: "0.75rem", cursor: "pointer",
                        fontFamily: "'JetBrains Mono',monospace",
                        background: expanded === s.slot ? "rgba(124,111,247,0.2)" : "rgba(255,255,255,0.04)",
                        border: `1px solid ${expanded === s.slot ? "rgba(124,111,247,0.5)" : C.border}`,
                        color: expanded === s.slot ? C.purple : C.muted,
                      }}>
                      Slot {s.slot + 1}
                    </button>
                  ))}
                </div>

                {data.slots.map(s => (
                  <div key={s.slot} style={{ display: expanded === s.slot ? "block" : "none" }}>
                    <div style={{
                      background: "rgba(255,255,255,0.02)", border: `1px solid ${C.border}`,
                      borderRadius: 8, padding: "0.8rem",
                    }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span style={{ fontWeight: 600, fontSize: "0.85rem" }}>Credential Slot {s.slot + 1}</span>
                        <span style={{ fontSize: "0.72rem", color: C.muted }}>47 bytes per slot</span>
                      </div>
                      <SlotDetail slot={s} expanded={true} />
                    </div>
                  </div>
                ))}
              </StepCard>

              <Arrow />

              {/* Step 5 — Final decoy vault */}
              <StepCard n={5} title="Generated Decoy Vault" subtitle="A completely believable set of credentials — indistinguishable from real data" accent={C.green}>
                <div style={{
                  padding: "6px 12px", borderRadius: 6, marginBottom: "0.8rem",
                  background: "rgba(234,179,8,0.08)", border: "1px solid rgba(234,179,8,0.2)",
                  fontSize: "0.78rem", color: C.yellow,
                }}>
                  🎭 Honey Encryption guarantee: the attacker sees a real-looking vault and
                  cannot distinguish it from the true vault without <strong>testing each credential online</strong>
                  — which is slow, detectable, and rate-limited.
                </div>
                <DecoyTable slots={data.slots} />
              </StepCard>
            </>
          )}

          {/* ── Comparison panel ── */}
          <div style={{
            marginTop: "2rem", background: C.card,
            border: `1px solid ${C.border}`, borderRadius: 12,
            padding: "1.4rem",
          }}>
            <h4 style={{ fontWeight: 700, marginBottom: 4 }}>🔬 Compare Two Wrong Passwords</h4>
            <p style={{ fontSize: "0.82rem", color: C.muted, marginBottom: "1rem" }}>
              Each wrong password produces <em>different</em> but equally plausible decoy vaults.
              This is the core DTE guarantee.
            </p>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: "1rem" }}>
              <div style={{ flex: 1, minWidth: 200 }}>
                <label className="form-label" style={{ color: C.orange }}>PASSWORD A</label>
                <input className="form-input mono" value={data.password} readOnly
                  style={{ background: "rgba(245,158,11,0.05)", borderColor: "rgba(245,158,11,0.3)" }} />
              </div>
              <div style={{ flex: 1, minWidth: 200 }}>
                <label className="form-label" style={{ color: C.cyan }}>PASSWORD B</label>
                <input className="form-input mono" value={comparePwd}
                  onChange={e => setComparePwd(e.target.value)}
                  placeholder="e.g. password" />
              </div>
              <button
                className="btn btn-ghost"
                onClick={runCompare}
                disabled={compareLoading || !comparePwd}
                style={{ alignSelf: "flex-end", height: 40, paddingInline: "1.2rem" }}
              >
                {compareLoading ? "…" : "Compare →"}
              </button>
            </div>

            {compareData ? (
              <ComparePanel dataA={data} dataB={compareData} />
            ) : (
              <div style={{
                textAlign: "center", padding: "2rem",
                color: C.muted, fontSize: "0.82rem",
                border: `1px dashed ${C.border}`, borderRadius: 8,
              }}>
                Enter Password B and click <strong>Compare →</strong> to see two different decoy vaults side by side.
              </div>
            )}
          </div>

          {/* ── Why this matters callout ── */}
          <div style={{
            marginTop: "1.5rem",
            background: "rgba(124,111,247,0.07)",
            border: "1px solid rgba(124,111,247,0.2)",
            borderRadius: 10, padding: "1.2rem 1.4rem",
          }}>
            <h5 style={{ fontWeight: 700, marginBottom: 8, color: C.purple }}>
              📚 Why DTE defeats offline brute-force
            </h5>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.8rem", fontSize: "0.82rem", color: C.muted, lineHeight: 1.7 }}>
              <div>
                <strong style={{ color: C.red }}>Classic AES (CBC/GCM):</strong><br />
                Every wrong password causes a padding or MAC error in &lt;1 ms.
                A GPU can test billions of keys per second and instantly
                discard wrong guesses. The real vault is cracked in seconds.
              </div>
              <div>
                <strong style={{ color: C.green }}>HoneyVault DTE (CTR):</strong><br />
                Every wrong password "succeeds" and returns a believable vault.
                The attacker cannot distinguish the real vault from a decoy
                without testing each credential online — slow, detectable, and blocked by rate limits.
              </div>
            </div>
          </div>
        </>
      )}

      {!data && !loading && (
        <div style={{
          textAlign: "center", padding: "3rem",
          color: C.muted, fontSize: "0.9rem",
          border: `1px dashed ${C.border}`, borderRadius: 12,
        }}>
          <div style={{ fontSize: "2.5rem", marginBottom: "0.5rem" }}>🧬</div>
          Enter a password above and click <strong style={{ color: C.text }}>Simulate DTE</strong> to see the full breakdown.
        </div>
      )}
    </div>
  );
}

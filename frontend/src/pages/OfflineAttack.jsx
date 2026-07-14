import { useState, useRef, useEffect } from "react";
import axios from "axios";

const DEFAULT_WORDLIST = [
  "password",
  "123456",
  "admin",
  "letmein",
  "qwerty",
  "dragon",
  "iloveyou",
  "monkey",
  "master",
  "batman",
];

const DELAY = ms => new Promise(r => setTimeout(r, ms));

/* ─── 1. Reusable Sub-Components ─── */

function StatusPill({ result }) {
  let color = "var(--muted)";
  let bg = "rgba(255,255,255,0.05)";
  let label = result;

  if (result === "CRACKED" || result === "REAL") {
    color = "#22c55e";
    bg = "rgba(34,197,94,0.15)";
    label = result === "REAL" ? "✓ REAL" : "✓ CRACKED";
  } else if (result === "INVALID_PADDING") {
    color = "#ef4444";
    bg = "rgba(239,68,68,0.15)";
    label = "✗ INVALID PADDING";
  } else if (result === "DECOY") {
    color = "#eab308";
    bg = "rgba(234,179,8,0.15)";
    label = "~ DECOY";
  }

  return (
    <span style={{
      display: "inline-block",
      padding: "2px 9px",
      borderRadius: 99,
      fontSize: "0.72rem",
      fontWeight: 700,
      fontFamily: "'JetBrains Mono', monospace",
      color,
      background: bg,
      border: `1px solid ${color}55`,
      whiteSpace: "nowrap"
    }}>
      {label}
    </span>
  );
}

function Stat({ label, value, color = "var(--text)" }) {
  return (
    <div style={{ 
      textAlign: "center",
      background: "rgba(255,255,255,0.01)",
      border: "1px solid var(--border)",
      borderRadius: 8,
      padding: "10px"
    }}>
      <div style={{ fontSize: "1.4rem", fontWeight: 700, color, fontFamily: "'JetBrains Mono', monospace" }}>
        {value}
      </div>
      <div style={{ fontSize: "0.7rem", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.04em", marginTop: 2 }}>
        {label}
      </div>
    </div>
  );
}

function AttackProgress({ current, total }) {
  const percentage = total > 0 ? Math.round((current / total) * 100) : 0;
  const blocksCount = 20;
  const activeBlocks = Math.round((percentage / 100) * blocksCount);
  const inactiveBlocks = blocksCount - activeBlocks;
  const barText = "█".repeat(activeBlocks) + "░".repeat(inactiveBlocks);

  return (
    <div style={{ marginBottom: "1.5rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", color: "var(--muted)", marginBottom: 6 }}>
        <span>Progress: Attempt {current} of {total}</span>
        <span style={{ fontFamily: "monospace", fontWeight: 700, color: "var(--purple)" }}>{percentage}%</span>
      </div>
      <div style={{ 
        display: "flex", 
        alignItems: "center", 
        background: "rgba(255,255,255,0.01)",
        border: "1px solid var(--border)",
        borderRadius: 8,
        padding: "8px 12px",
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: "0.85rem",
        letterSpacing: 2
      }}>
        <span style={{ color: "var(--purple)" }}>{barText}</span>
      </div>
    </div>
  );
}

function ReasoningPanel({ analysis, active }) {
  if (!active || !analysis) return null;
  return (
    <div className="card" style={{ 
      background: "rgba(124,111,247,0.03)", 
      border: "1px solid rgba(124,111,247,0.18)",
      borderRadius: 10,
      padding: "1.2rem",
      animation: "fadeIn 0.4s ease-out both"
    }}>
      <h6 style={{ fontWeight: 700, color: "var(--purple)", marginBottom: "0.8rem", fontSize: "0.88rem" }}>
        🧠 Attacker's Analysis
      </h6>
      <div style={{ display: "flex", flexDirection: "column", gap: "1rem", fontSize: "0.8rem" }}>
        <div>
          <div style={{ fontWeight: 700, color: "var(--red)", marginBottom: 4 }}>
            AES: {analysis.aes_heading}
          </div>
          <p style={{ color: "var(--muted)", lineHeight: 1.5 }}>
            {analysis.aes}
          </p>
        </div>
        <div style={{ borderTop: "1px solid var(--border)", paddingTop: "0.8rem" }}>
          <div style={{ fontWeight: 700, color: "var(--green)", marginBottom: 4 }}>
            Honey Encryption: {analysis.honey_heading}
          </div>
          <p style={{ color: "var(--muted)", lineHeight: 1.5 }}>
            {analysis.honey}
          </p>
        </div>
      </div>
    </div>
  );
}

function TerminalOutput({ logs, loading, logRef }) {
  return (
    <div style={{ 
      background: "#08080c", 
      border: "1px solid var(--border)",
      borderRadius: 10, 
      overflow: "hidden", 
      display: "flex", 
      flexDirection: "column",
      height: "100%",
      minHeight: 320
    }}>
      <div style={{ 
        background: "#121216", 
        padding: "8px 14px",
        borderBottom: "1px solid var(--border)", 
        display: "flex",
        gap: 6, 
        alignItems: "center" 
      }}>
        {["#ff5f57", "#ffbd2e", "#28c840"].map(c =>
          <div key={c} style={{ width: 11, height: 11, borderRadius: "50%", background: c }} />)}
        <span style={{ color: "#555", fontSize: "0.72rem", marginLeft: 6, fontFamily: "monospace" }}>
          attacker@kali — brute_force honeyvault.enc
        </span>
      </div>
      <div ref={logRef} style={{
        flex: 1, 
        padding: "1rem",
        fontFamily: "'JetBrains Mono', monospace", 
        fontSize: "0.76rem",
        lineHeight: 1.9, 
        maxHeight: 330, 
        overflowY: "auto",
        scrollBehavior: "smooth"
      }}>
        {!logs.length && (
          <span style={{ color: "#374151" }}>
            $ Waiting to initiate brute force...
          </span>
        )}
        {logs.map((l, i) => (
          <div key={i} style={{ color: l.color || "#6b7280" }}>{l.msg}</div>
        ))}
        {loading && (
          <div style={{ color: "var(--purple)", display: "flex", alignItems: "center", gap: 6, marginTop: 4 }}>
            <span className="spinner" /> decrypting block...
          </div>
        )}
      </div>
    </div>
  );
}

function AttemptCard({ guess, aesResult, honeyResult }) {
  if (!guess) return null;
  return (
    <div style={{ 
      display: "grid", 
      gridTemplateColumns: "1fr 1fr", 
      gap: "1.5rem", 
      marginBottom: "1.5rem",
      animation: "slideIn 0.3s ease-out both" 
    }}>
      {/* AES Side */}
      <div className="card" style={{ border: `1px solid ${aesResult.cracked ? "rgba(34,197,94,0.35)" : "rgba(239,68,68,0.2)"}` }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
          <span style={{ fontWeight: 700, fontSize: "0.85rem", color: "var(--red)" }}>Classic AES-CBC</span>
          <StatusPill result={aesResult.result} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: "0.82rem" }}>
          <div>
            <span style={{ color: "var(--muted)" }}>Password Guess:</span>{" "}
            <strong style={{ fontFamily: "monospace" }}>{guess}</strong>
          </div>
          <div>
            <span style={{ color: "var(--muted)" }}>Decryption:</span>{" "}
            <span style={{ color: aesResult.cracked ? "var(--green)" : "var(--red)", fontWeight: 600 }}>
              {aesResult.cracked ? "✓ Decrypted (Real Data)" : "✗ Failed (Padding Error)"}
            </span>
          </div>
          <div>
            <span style={{ color: "var(--muted)" }}>Vault Output:</span>{" "}
            <span style={{ color: "var(--muted)" }}>None (Cracking tool discards password)</span>
          </div>
        </div>
      </div>

      {/* Honey Encryption Side */}
      <div className="card" style={{ border: `1px solid ${honeyResult.is_real ? "rgba(34,197,94,0.35)" : "rgba(234,179,8,0.35)"}` }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
          <span style={{ fontWeight: 700, fontSize: "0.85rem", color: "var(--green)" }}>DTE Honey Encryption</span>
          <StatusPill result={honeyResult.result} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: "0.82rem" }}>
          <div>
            <span style={{ color: "var(--muted)" }}>Password Guess:</span>{" "}
            <strong style={{ fontFamily: "monospace" }}>{guess}</strong>
          </div>
          <div>
            <span style={{ color: "var(--muted)" }}>Decryption:</span>{" "}
            <span style={{ color: "var(--green)", fontWeight: 600 }}>✓ Decrypted Successfully</span>
          </div>
          <div>
            <span style={{ color: "var(--muted)" }}>Decoy Vault:</span>{" "}
            <span style={{ color: "var(--yellow)" }}>Produced {honeyResult.entries} valid-looking entries</span>
          </div>
          <div style={{ background: "rgba(255,255,255,0.02)", padding: "6px 10px", borderRadius: 6, marginTop: 4 }}>
            <div style={{ color: "var(--purple)", fontWeight: 600, fontSize: "0.75rem" }}>Sample Decoy credential:</div>
            <div style={{ fontSize: "0.76rem", color: "var(--muted)", fontFamily: "monospace", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis" }}>
              {honeyResult.sample_site} / {honeyResult.sample_user} / {honeyResult.sample_pass}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function SummaryCard({ stats }) {
  return (
    <div className="card" style={{ 
      background: "rgba(124,111,247,0.04)", 
      border: "1px solid rgba(124,111,247,0.25)",
      animation: "fadeIn 0.5s ease-out both",
      marginTop: "1.5rem"
    }}>
      <h5 style={{ fontWeight: 700, color: "var(--purple)", marginBottom: "1.2rem", fontSize: "1rem" }}>
        📊 Offline Attack Summary
      </h5>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "1rem", marginBottom: "1.5rem" }}>
        <Stat label="Dictionary words tested" value={stats.totalAttempts} />
        <Stat label="AES failures" value={stats.aesFailures} color="var(--red)" />
        <Stat label="Honey vaults generated" value={stats.honeyDecoys} color="var(--yellow)" />
        <Stat label="Correct password found" value={stats.realFound ? "Yes" : "No"} color={stats.realFound ? "var(--green)" : "var(--muted)"} />
        <Stat label="Average response time" value={`${stats.avgTime}s`} />
        <Stat label="Total execution time" value={`${stats.totalTime}s`} />
      </div>
      
      <div style={{ borderTop: "1px solid var(--border)", paddingTop: "1rem", fontSize: "0.82rem", lineHeight: 1.7 }}>
        <p style={{ marginBottom: "0.6rem" }}>
          <strong>AES-CBC Result:</strong> Wrong passwords are rejected instantly because the key validation checks (padding) fail immediately.
        </p>
        <p style={{ marginBottom: "1.2rem" }}>
          <strong>Honey Encryption Result:</strong> Every single password guess produced a plausible database of 10 credentials with zero cryptographic failures.
        </p>
        <p style={{ color: "var(--muted)", fontWeight: 600 }}>
          <strong>Conclusion:</strong> The attacker cannot determine which vault is authentic offline. They are forced to perform online validation, neutralising the offline brute force speed advantage.
        </p>
      </div>
    </div>
  );
}

function PhaseTable({ rows, isPhase2 }) {
  if (!rows.length) return null;
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: "'JetBrains Mono', monospace", fontSize: "0.75rem" }}>
        <thead>
          <tr>
            {["#", "Password", "Result", isPhase2 ? "Entries" : "", "Time"].filter(Boolean).map(h => (
              <th key={h} style={{ padding: "5px 8px", textAlign: "left", color: "var(--muted)", fontWeight: 600, borderBottom: "1px solid var(--border)" }}>{h}</th>
            ))}
            {isPhase2 && <th style={{ padding: "5px 8px", textAlign: "left", color: "var(--muted)", fontWeight: 600, borderBottom: "1px solid var(--border)" }}>Sample site</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} style={{
              borderBottom: "1px solid rgba(255,255,255,0.04)",
              background: r.result === "CRACKED" || r.result === "REAL" ? "rgba(34,197,94,0.05)" : "transparent"
            }}>
              <td style={{ padding: "6px 8px", color: "var(--muted)" }}>{i + 1}</td>
              <td style={{ padding: "6px 8px", color: "var(--text)" }}>{r.password}</td>
              <td style={{ padding: "6px 8px" }}><StatusPill result={r.result} /></td>
              {isPhase2 && <td style={{ padding: "6px 8px", color: "var(--muted)" }}>{r.entries}</td>}
              <td style={{ padding: "6px 8px", color: "var(--muted)" }}>{r.time_s}s</td>
              {isPhase2 && <td style={{ padding: "6px 8px", color: "var(--purple)", maxWidth: 120, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.sample_site}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ─── Main Component ─── */

export default function OfflineAttack() {
  const [wordlistRaw, setWordlistRaw] = useState(DEFAULT_WORDLIST.join("\n"));
  const [stepMode, setStepMode] = useState(false);
  const [simulationActive, setSimulationActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  
  const [logs, setLogs] = useState([]);
  const [phase1, setPhase1] = useState([]);
  const [phase2, setPhase2] = useState([]);
  const [vaultSize, setVaultSize] = useState(null);
  const [error, setError] = useState("");

  const [currentGuess, setCurrentGuess] = useState(null);
  const [currentGuessWord, setCurrentGuessWord] = useState("");
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [wordlistArr, setWordlistArr] = useState([]);

  const logRef = useRef(null);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [logs]);

  async function typeLog(msg, color = "#6b7280", delay = 50) {
    setLogs(p => [...p, { msg, color }]);
    await DELAY(delay);
  }

  // Prepares the run and sets up state
  function initializeRun() {
    const list = wordlistRaw.split("\n").map(s => s.trim()).filter(Boolean);
    if (!list.length) return null;
    
    setError("");
    setPhase1([]);
    setPhase2([]);
    setLogs([]);
    setDone(false);
    setCurrentGuess(null);
    setCurrentGuessWord("");
    setCurrentStepIndex(0);
    setWordlistArr(list);
    setSimulationActive(true);
    return list;
  }

  // Executes a single simulation step via the guess API
  async function simulateOneGuess(guess, index, total) {
    setLoading(true);
    await typeLog(`$ [Attempt #${index + 1}] Testing candidate password: "${guess}"`, "#7c6ff7", 60);
    await typeLog(`  → Deriving key via PBKDF2...`, "#6b7280", 40);
    await typeLog(`  → Attempting AES-CBC and DTE decryption...`, "#6b7280", 40);

    try {
      const res = await axios.post("/api/demo/offline-attack/guess", { password: guess }, { withCredentials: true });
      const data = res.data;
      
      setCurrentGuessWord(guess);
      setCurrentGuess(data);

      const aesRow = {
        password: guess,
        cracked: data.aes_result.cracked,
        result: data.aes_result.result,
        time_s: data.aes_result.time_s
      };

      const honeyRow = {
        password: guess,
        cracked: false,
        is_real: data.honey_result.is_real,
        result: data.honey_result.result,
        entries: data.honey_result.entries,
        sample_site: data.honey_result.sample_site,
        sample_user: data.honey_result.sample_user,
        time_s: data.honey_result.time_s
      };

      setPhase1(prev => [...prev, aesRow]);
      setPhase2(prev => [...prev, honeyRow]);

      // Print output logs dynamically
      if (data.aes_result.cracked) {
        await typeLog(`  [Phase 1] AES-CBC: CORRECT PASSWORD! Real vault decrypted successfully.`, "#22c55e", 60);
      } else {
        await typeLog(`  [Phase 1] AES-CBC: Decryption failed (Padding check error).`, "#ef4444", 60);
      }

      if (data.honey_result.is_real) {
        await typeLog(`  [Phase 2] Honey Encryption: Real vault matching header found.`, "#22c55e", 60);
      } else {
        await typeLog(`  [Phase 2] Honey Encryption: Decoy database generated successfully.`, "#eab308", 60);
      }
      
      await typeLog(" ", "", 10);
      setCurrentStepIndex(index + 1);
    } catch (e) {
      const msg = e.response?.data?.error || "Request failed. Is the Flask server running?";
      setError(msg);
      await typeLog(`$ Error: ${msg}`, "#ef4444", 10);
      throw e;
    } finally {
      setLoading(false);
    }
  }

  // Normal Mode execution loop
  async function runAutoSimulation() {
    const list = initializeRun();
    if (!list) return;

    setLoading(true);
    await typeLog("$ HoneyVault — Standalone Offline Brute-Force Simulator", "#7c6ff7", 50);
    await typeLog("$ Bypassing server auth — attacking raw database file on disk...", "#6b7280", 50);
    await typeLog(" ", "", 10);

    try {
      // Get vault size first
      const statusRes = await axios.get("/api/vault/status", { withCredentials: true });
      if (statusRes.data.vault_exists) {
        setVaultSize(504); // Fixed layout size
      }
      
      for (let i = 0; i < list.length; i++) {
        await simulateOneGuess(list[i], i, list.length);
        await DELAY(500); // Small interval between attempts
      }
      
      await typeLog("$ Simulation completed successfully.", "#7c6ff7", 50);
      setDone(true);
      setSimulationActive(false);
    } catch {
      setSimulationActive(false);
    } finally {
      setLoading(false);
    }
  }

  // Step-by-Step Mode execution controller
  async function runStepSimulation() {
    const list = initializeRun();
    if (!list) return;

    setLoading(true);
    await typeLog("$ Initiating Step-by-Step educational simulation...", "#7c6ff7", 50);
    await typeLog("$ Pause mode enabled. User controls each step.", "#6b7280", 50);
    await typeLog(" ", "", 10);

    try {
      const statusRes = await axios.get("/api/vault/status", { withCredentials: true });
      if (statusRes.data.vault_exists) {
        setVaultSize(504);
      }
      // Execute the first password attempt
      await simulateOneGuess(list[0], 0, list.length);
    } catch {
      setSimulationActive(false);
    }
  }

  // Triggered when clicking "Next Attempt" in Step-by-Step Mode
  async function handleNextStep() {
    if (currentStepIndex >= wordlistArr.length) {
      // Complete run
      await typeLog("$ All dictionary passwords verified. Concluding run.", "#7c6ff7", 50);
      setDone(true);
      setSimulationActive(false);
      return;
    }
    
    await simulateOneGuess(wordlistArr[currentStepIndex], currentStepIndex, wordlistArr.length);
  }

  function handleReset() {
    setPhase1([]);
    setPhase2([]);
    setLogs([]);
    setDone(false);
    setSimulationActive(false);
    setCurrentGuess(null);
    setCurrentStepIndex(0);
  }

  // Compute final summary statistics
  const aesFailures = phase1.filter(r => r.result === "INVALID_PADDING").length;
  const realFound   = phase2.some(r => r.is_real);
  const honeyDecoys = phase2.filter(r => r.result === "DECOY").length;
  
  const avgTime = phase2.length > 0 
    ? (phase2.reduce((sum, r) => sum + r.time_s, 0) / phase2.length).toFixed(3) 
    : "0.000";
  
  const totalTime = phase2.length > 0 
    ? (phase1.reduce((sum, r) => sum + r.time_s, 0) + phase2.reduce((sum, r) => sum + r.time_s, 0)).toFixed(3)
    : "0.000";

  const stats = {
    totalAttempts: phase2.length,
    aesFailures,
    honeyDecoys,
    realFound,
    avgTime,
    totalTime
  };

  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: "2rem" }}>
      
      {/* Header */}
      <div className="text-center" style={{ marginBottom: "2rem" }}>
        <span className="badge badge-purple" style={{ marginBottom: "0.8rem", display: "inline-block" }}>
          CYBERSECURITY LAB
        </span>
        <h2 style={{ fontWeight: 700, marginBottom: 8 }}>
          Offline Attack <span style={{ color: "var(--purple)" }}>Demonstrator</span>
        </h2>
        <p className="text-muted" style={{ maxWidth: 580, margin: "0 auto", lineHeight: 1.7, fontSize: "0.88rem" }}>
          Simulates an attacker attempting offline brute force against the raw encrypted vault database.
          Observe how the decoy generation counters password cracking.
        </p>
      </div>

      {/* DTE/AES Comparison Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem", marginBottom: "1.5rem" }}>
        {[
          {
            label: "Classic AES-CBC",
            color: "var(--red)",
            bg: "rgba(239,68,68,0.04)",
            border: "rgba(239,68,68,0.2)",
            icon: "✗",
            points: [
              "Incorrect key → instant PKCS#7 padding validation error.",
              "Cracking tool discards invalid passwords instantly.",
              "Attacker iterates through thousands of keys per second.",
            ]
          },
          {
            label: "DTE Honey Encryption",
            color: "var(--green)",
            bg: "rgba(34,197,94,0.04)",
            border: "rgba(34,197,94,0.2)",
            icon: "✓",
            points: [
              "Every single password guess decrypts the file successfully.",
              "DTE decodes random binary bytes into realistic credentials.",
              "Attacker receives zero error feedback and cannot filter guesses.",
            ]
          }
        ].map(({ label, color, bg, border, icon, points }) => (
          <div key={label} style={{ background: bg, border: `1px solid ${border}`, borderRadius: 10, padding: "1.2rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: "0.6rem" }}>
              <span style={{ color, fontWeight: 700, fontSize: "1.1rem" }}>{icon}</span>
              <span style={{ fontWeight: 700, color }}>{label}</span>
            </div>
            {points.map(p => (
              <div key={p} style={{ fontSize: "0.8rem", color: "var(--muted)", marginBottom: 4, display: "flex", gap: 6 }}>
                <span style={{ color, opacity: 0.6 }}>›</span> {p}
              </div>
            ))}
          </div>
        ))}
      </div>

      {/* Simulation Dashboard */}
      <div style={{ display: "grid", gridTemplateColumns: "290px 1fr", gap: "1.5rem", marginBottom: "1.5rem" }}>
        
        {/* Wordlist & Configuration */}
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: "0.8rem" }}>
          <h6 style={{ fontWeight: 700, fontSize: "0.88rem" }}>
            ⚙ Setup
          </h6>
          
          <div>
            <label className="form-label">Dictionary wordlist</label>
            <textarea
              value={wordlistRaw}
              onChange={e => setWordlistRaw(e.target.value)}
              disabled={simulationActive}
              rows={8}
              style={{
                width: "100%", background: "var(--bg)", border: "1px solid var(--border)",
                borderRadius: 8, color: "var(--text)", fontFamily: "'JetBrains Mono', monospace",
                fontSize: "0.82rem", padding: "8px 10px", outline: "none",
                resize: "none", lineHeight: 1.8
              }}
            />
          </div>

          {/* Toggle */}
          <div style={{ 
            background: "rgba(255,255,255,0.02)", 
            border: "1px solid var(--border)", 
            borderRadius: 8, 
            padding: "8px 12px",
            display: "flex",
            flexDirection: "column",
            gap: 6
          }}>
            <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--muted)" }}>SIMULATION MODE</span>
            <div style={{ display: "flex", gap: "1.2rem", fontSize: "0.82rem" }}>
              <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: simulationActive ? "not-allowed" : "pointer" }}>
                <input 
                  type="radio" 
                  name="simMode" 
                  checked={!stepMode} 
                  onChange={() => setStepMode(false)}
                  disabled={simulationActive}
                />
                Normal
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: simulationActive ? "not-allowed" : "pointer" }}>
                <input 
                  type="radio" 
                  name="simMode" 
                  checked={stepMode} 
                  onChange={() => setStepMode(true)}
                  disabled={simulationActive}
                />
                Step-by-Step
              </label>
            </div>
          </div>

          {error && <div className="alert alert-red" style={{ fontSize: "0.8rem", padding: 8 }}>{error}</div>}
          
          {!simulationActive ? (
            <button
              className="btn btn-purple btn-full"
              onClick={stepMode ? runStepSimulation : runAutoSimulation}
              disabled={loading}
              style={{ fontSize: "0.88rem" }}
            >
              ⚡ Run Attack
            </button>
          ) : (
            <button className="btn btn-ghost btn-full" onClick={handleReset} style={{ fontSize: "0.88rem" }}>
              ↺ Reset
            </button>
          )}

          {/* Step Control Button */}
          {simulationActive && stepMode && (
            <button
              className="btn btn-purple btn-full"
              onClick={handleNextStep}
              disabled={loading}
              style={{ fontSize: "0.88rem", marginTop: 4 }}
            >
              {loading ? "⏳ Decrypting..." : currentStepIndex >= wordlistArr.length ? "✓ Finish Simulation" : "Next Attempt →"}
            </button>
          )}
        </div>

        {/* Terminal Output */}
        <div style={{ height: "100%" }}>
          <TerminalOutput logs={logs} loading={loading} logRef={logRef} />
        </div>

      </div>

      {/* Interactive Step-by-Step View Panel */}
      {simulationActive && currentGuess && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 340px", gap: "1.5rem", marginBottom: "1.5rem" }}>
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.8rem" }}>
              <span style={{ fontSize: "0.88rem", fontWeight: 700, color: "var(--muted)" }}>
                Current Guess Context
              </span>
              <span style={{ fontFamily: "monospace", fontSize: "0.78rem" }}>
                password: <span style={{ color: "var(--purple)" }}>"{currentGuessWord}"</span>
              </span>
            </div>
            <AttemptCard 
              guess={currentGuessWord} 
              aesResult={currentGuess.aes_result} 
              honeyResult={currentGuess.honey_result} 
            />
          </div>
          <div>
            <ReasoningPanel analysis={currentGuess.attacker_analysis} active={!!currentGuess} />
          </div>
        </div>
      )}

      {/* Progress & Stat summaries */}
      {simulationActive && (
        <AttackProgress current={currentStepIndex} total={wordlistArr.length} />
      )}

      {/* Summary View */}
      {done && <SummaryCard stats={stats} />}

      {/* Comparison History Lists */}
      {(phase1.length > 0 || phase2.length > 0) && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5rem", marginTop: "2rem" }}>
          <div style={{ background: "#0a0a0f", border: "1px solid rgba(239,68,68,0.2)", borderRadius: 10, overflow: "hidden" }}>
            <div style={{ padding: "0.8rem 1.2rem", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontWeight: 700, fontSize: "0.85rem", color: "var(--red)" }}>Phase 1 Logs (AES-CBC)</span>
              <span style={{ fontSize: "0.72rem", color: "var(--muted)" }}>{phase1.length} logs</span>
            </div>
            <div style={{ padding: "0.5rem 0.8rem" }}>
              <PhaseTable rows={phase1} isPhase2={false} />
            </div>
          </div>
          <div style={{ background: "#0a0a0f", border: "1px solid rgba(34,197,94,0.2)", borderRadius: 10, overflow: "hidden" }}>
            <div style={{ padding: "0.8rem 1.2rem", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontWeight: 700, fontSize: "0.85rem", color: "var(--green)" }}>Phase 2 Logs (DTE Honey)</span>
              <span style={{ fontSize: "0.72rem", color: "var(--muted)" }}>{phase2.length} logs</span>
            </div>
            <div style={{ padding: "0.5rem 0.8rem" }}>
              <PhaseTable rows={phase2} isPhase2={true} />
            </div>
          </div>
        </div>
      )}

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(5px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes slideIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .spinner {
          width: 10px; height: 10px; border-radius: 50%;
          border: 2px solid var(--purple); border-top-color: transparent;
          display: inline-block; animation: spin 0.7s linear infinite;
        }
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}

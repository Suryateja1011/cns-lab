import { useEffect, useState } from "react";
import axios from "axios";

export default function CanaryLog() {
    const [hits, setHits] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        axios.get("/api/canary/hits")
            .then(r => setHits(r.data.hits))
            .finally(() => setLoading(false));
    }, []);

    function refresh() {
        setLoading(true);
        axios.get("/api/canary/hits")
            .then(r => setHits(r.data.hits))
            .finally(() => setLoading(false));
    }

    return (
        <div style={{ maxWidth: 900, margin: "0 auto", padding: "2rem" }}>

            {/* Header */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
                <div>
                    <h2 style={{ fontWeight: 700, marginBottom: 4 }}>🚨 Attack / Canary Log</h2>
                    <p className="text-muted" style={{ fontSize: "0.85rem" }}>
                        Every wrong password attempt is silently logged here. The attacker never knows.
                    </p>
                </div>
                <button className="btn btn-ghost btn-sm" onClick={refresh}>↻ Refresh</button>
            </div>

            {/* Stats row */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: "1rem", marginBottom: "1.5rem" }}>
                {[
                    ["Total Attempts", hits.length, "var(--purple)"],
                    ["Brute Force", hits.filter(h => h.ref === "brute_force_demo").length, "var(--red)"],
                    ["Canary Beacons", hits.filter(h => h.ref.startsWith("CANARY_BEACON")).length, "var(--yellow)"],
                ].map(([label, val, color]) => (
                    <div key={label} className="card" style={{ textAlign: "center" }}>
                        <div style={{ fontSize: "2rem", fontWeight: 700, color, fontFamily: "'JetBrains Mono',monospace" }}>{val}</div>
                        <div className="text-muted" style={{ fontSize: "0.8rem", marginTop: 4 }}>{label}</div>
                    </div>
                ))}
            </div>

            {/* How it works note */}
            <div className="card" style={{ marginBottom: "1.5rem", background: "rgba(124,111,247,0.06)", borderColor: "rgba(124,111,247,0.2)" }}>
                <p style={{ fontSize: "0.82rem", color: "var(--muted)", lineHeight: 1.7, margin: 0 }}>
                    <strong style={{ color: "var(--purple)" }}>How canary detection works: </strong>
                    When an attacker decrypts the vault with a wrong password, they receive fake entries. One of those fake entries contains a hidden tracking URL. If the attacker tries to use that credential, their browser/tool pings the URL — and we log their IP, timestamp, and the password they used — all without them knowing.
                </p>
            </div>

            {/* Log table */}
            {loading ? (
                <p className="text-muted text-center">Loading...</p>
            ) : hits.length === 0 ? (
                <div className="card text-center" style={{ padding: "3rem" }}>
                    <div style={{ fontSize: "2.5rem", marginBottom: "0.8rem" }}>🛡️</div>
                    <p style={{ fontWeight: 600, marginBottom: 6 }}>No attacks detected yet</p>
                    <p className="text-muted" style={{ fontSize: "0.85rem" }}>Run the Demo page to simulate a brute-force attack.</p>
                </div>
            ) : (
                <div className="card" style={{ padding: 0, overflow: "hidden" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.83rem" }}>
                        <thead>
                            <tr style={{ background: "rgba(255,255,255,0.03)", borderBottom: "1px solid var(--border)" }}>
                                {["Timestamp", "IP", "Type", "Password Used"].map(h => (
                                    <th key={h} style={{ padding: "12px 16px", textAlign: "left", fontSize: "0.72rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--muted)" }}>{h}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {[...hits].reverse().map((h, i) => (
                                <tr key={i} style={{ borderBottom: i < hits.length - 1 ? "1px solid var(--border)" : "none" }}
                                    onMouseOver={e => e.currentTarget.style.background = "var(--bg-hover)"}
                                    onMouseOut={e => e.currentTarget.style.background = ""}>
                                    <td style={{ padding: "11px 16px", color: "var(--muted)", fontFamily: "'JetBrains Mono',monospace", fontSize: "0.78rem" }}>
                                        {h.timestamp.slice(0, 19).replace("T", " ")}
                                    </td>
                                    <td style={{ padding: "11px 16px", fontFamily: "'JetBrains Mono',monospace", fontSize: "0.78rem" }}>
                                        {h.ip}
                                    </td>
                                    <td style={{ padding: "11px 16px" }}>
                                        {h.ref === "vault_unlock" && <span className="badge badge-red">Login Attempt</span>}
                                        {h.ref === "brute_force_demo" && <span className="badge badge-yellow">Brute Force</span>}
                                        {h.ref.startsWith("CANARY") && <span className="badge badge-purple">Canary Beacon</span>}
                                    </td>
                                    <td style={{ padding: "11px 16px", fontFamily: "'JetBrains Mono',monospace", fontSize: "0.78rem", color: "var(--red)" }}>
                                        {h.password_used.slice(0, 40)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useVault } from "../context/VaultContext";
import axios from "axios";

export default function Unlock() {
    const [master, setMaster] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [hasVault, setHasVault] = useState(null);
    const { setEntries, setIsReal, setUnlocked } = useVault();
    const navigate = useNavigate();

    useEffect(() => {
        axios.get("/api/vault/status", { withCredentials: true })
            .then(r => setHasVault(r.data.vault_exists))
            .catch(() => setHasVault(false));
    }, []);

    async function handleSubmit(e) {
        e.preventDefault();
        setLoading(true); setError("");
        try {
            const res = await axios.post("/api/vault/unlock",
                { master_password: master },
                { withCredentials: true }
            );
            setEntries(res.data.entries);
            setIsReal(res.data.is_real);
            setUnlocked(true);
            navigate("/vault");
        } catch (err) {
            setError(err.response?.data?.error || "Failed to unlock vault.");
        } finally {
            setLoading(false);
        }
    }

    if (hasVault === null) return (
        <div style={{ minHeight: "calc(100vh-60px)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <p className="text-muted">Checking vault...</p>
        </div>
    );

    return (
        <div style={{ minHeight: "calc(100vh - 60px)", display: "flex", alignItems: "center", justifyContent: "center", padding: "2rem" }}>
            <div style={{ width: "100%", maxWidth: 400 }}>

                <div className="text-center mb-4">
                    <div style={{ fontSize: "3rem", marginBottom: "0.5rem" }}>🔐</div>
                    <h2 style={{ fontWeight: 700, marginBottom: 6 }}>Unlock Vault</h2>
                    <p className="text-muted" style={{ fontSize: "0.88rem", lineHeight: 1.6 }}>
                        {hasVault
                            ? "Enter your master password to access your vault."
                            : "No vault found. Create one first."}
                    </p>
                </div>

                {!hasVault ? (
                    <div className="text-center">
                        <a href="/setup" className="btn btn-purple">Create New Vault</a>
                    </div>
                ) : (
                    <div className="card">
                        {error && <div className="alert alert-red">{error}</div>}
                        <form onSubmit={handleSubmit}>
                            <div className="form-group">
                                <label className="form-label">Master Password</label>
                                <input className="form-input mono" type="password"
                                    placeholder="Enter master password" autoFocus
                                    value={master} onChange={e => setMaster(e.target.value)} required />
                            </div>
                            <button type="submit" className="btn btn-purple btn-full" disabled={loading}>
                                {loading ? "Unlocking..." : "Unlock Vault →"}
                            </button>
                        </form>

                        <hr className="divider" />

                        <div style={{ background: "var(--bg)", borderRadius: 8, padding: "0.8rem 1rem", fontSize: "0.8rem" }}>
                            <p style={{ color: "var(--yellow)", fontWeight: 600, marginBottom: 4 }}>⚠ Honey Encryption Active</p>
                            <p className="text-muted" style={{ lineHeight: 1.6 }}>
                                Every wrong password decrypts to a realistic fake vault. The attacker never sees "Access Denied."
                            </p>
                        </div>

                        <p className="text-center mt-2" style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
                            Demo password: <code style={{ color: "var(--purple)" }}>MasterPassword123!</code>
                        </p>
                    </div>
                )}
            </div>
        </div>
    );
}
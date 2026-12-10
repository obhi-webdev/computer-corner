
import React,{useState,useEffect} from 'react';
import axios from 'axios';

export default function AdminLogin({children}) {

    const [authorized,setAuthorized] = useState(false);
    const [loading,setLoading] = useState(true);
    const [username,setUsername] = useState('');
    const [password,setPassword] = useState('');
    const [visible,setVisible] = useState(false);
    const [error,setError] = useState('');
    const [busy,setBusy] = useState(false);

    useEffect(() => {
        axios.get('/api/auth/session')
            .then(r => setAuthorized(
                r.data.authenticated === true
            ))
            .catch(() => setAuthorized(false))
            .finally(() => setLoading(false));
    },[]);

    async function signIn(e) {
        e.preventDefault();
        setBusy(true);
        setError('');

        try {
            await axios.post('/api/auth/login',{
                username,
                password
            });

            setPassword('');
            setAuthorized(true);

            history.replaceState(null,'','/admin');

        } catch(e) {
            setError(
                e.response?.data?.message ||
                'Unable to sign in'
            );
        } finally {
            setBusy(false);
        }
    }

    async function logout() {
        try {
            await axios.post('/api/auth/logout');
            window.location.replace('/admin/login');
        } catch {
            setError('Logout failed. Please retry.');
        }
    }

    if (loading) {
        return <p className="login-loading">
            Checking session...
        </p>;
    }

    if (authorized) {
        return <>
            <div className="admin-session-bar">
                <span>Authenticated Admin</span>
                <a href="/">View Home Page</a>
                <button onClick={logout}>Logout</button>
                {error && <span role="alert">{error}</span>}
            </div>
            {children}
        </>;
    }

    return <div className="login-page">
        <header>
            <div className="header-inner">
                <b>Computer Corner</b>
                <span>Internal Management</span>
            </div>
        </header>

        <div className="login-wrapper">
            <form className="login-card" onSubmit={signIn}>

                <div className="login-symbol">CC</div>

                <h2>Admin Login</h2>

                <p>Computer Corner Management System</p>

                <label>
                    Username
                    <input
                        value={username}
                        onChange={e=>setUsername(e.target.value)}
                        autoComplete="username"
                        required
                    />
                </label>

                <label>
                    Password
                    <input
                        type={visible?'text':'password'}
                        value={password}
                        onChange={e=>setPassword(e.target.value)}
                        autoComplete="current-password"
                        required
                    />
                </label>

                <button
                    className="password-toggle"
                    type="button"
                    onClick={()=>setVisible(!visible)}
                >
                    {visible?'Hide password':'Show password'}
                </button>

                {error && <div className="login-error" role="alert">
                    {error}
                </div>}

                <button
                    className="login-submit"
                    disabled={busy}
                >
                    {busy?'Signing in...':'Sign In'}
                </button>

                <a className="login-back" href="/">
                    Back to Home
                </a>

                <small>Authorized personnel only</small>

            </form>
        </div>
    </div>;
}

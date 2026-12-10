
import React, { useEffect, useState } from 'react';
import axios from 'axios';

const labels = {
    draft: 'Local draft',
    reviewed: 'Internally reviewed',
    pending: 'Pending review'
};

export default function ReadOnlyPortal() {

    const [records, setRecords] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    async function loadRecords() {
        try {
            const historyPage =
                location.pathname === '/myrequests';

            const response = await axios.get(
                historyPage
                    ? '/api/drafts'
                    : '/api/active-draft'
            );
            setRecords(
                historyPage
                    ? response.data
                    : response.data
                        ? [response.data]
                        : []
            );
            setError('');
        } catch (e) {
            setError('Unable to load internal records.');
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadRecords();

        const timer = setInterval(loadRecords, 5000);

        return () => clearInterval(timer);
    }, []);

    return (
        <>
            <header>
                <div className="header-inner">
                    <b>Computer Corner</b>
                    <span>
        <a className="admin-login-link" href="/admin/login">
            Admin Login
        </a>
    </span>
                </div>
            </header>

            <nav>
                <button onClick={() => location.href='/'}>
                    Home page
                </button>

                <button onClick={() => location.href='/myrequests'}>
                    My requests
                </button>

                <small>ENG</small>
            </nav>

            <main className="readonly-portal">

                <p className="notice">
                    Independent internal application manager.
                    Not a government portal.
                    No official submissions are made.
                </p>

                {loading && <p>Loading records...</p>}

                {error && (
                    <p className="error" role="alert">
                        {error}
                    </p>
                )}

                {!loading && !error && !records.length && (
                    <p className="empty">
                        No active internal application available.
                    </p>
                )}

                {records.map(d => (
                    <article className="readonly-record" key={d._id}>

                        <div className="company-grid">
                            {[
                                ['Company Name', d.company],
                                ['Registration number', d.registration],
                                ['TIN', d.tin]
                            ].map(([label,value]) => (
                                <div key={label}>
                                    <label>{label}</label>
                                    <div className="readonly-field">
                                        {value || '—'}
                                    </div>
                                </div>
                            ))}
                        </div>

                        <section className="summary readonly-summary">
                            {[
                                ['Submitted ID', 'Not submitted'],
                                ['Closer request basis',
                                 'Employment contract'],
                                ['Total number of individual request',
                                 d.applicants.length],
                                ['Date and time',
                                 new Date(d.createdAt).toLocaleString('en-GB')],
                                ['Submitted by', d.company]
                            ].map(([label,value]) => (
                                <div key={label}>
                                    <label>{label}</label>
                                    <strong>{value}</strong>
                                </div>
                            ))}
                        </section>

                        {d.applicants.map(a => (
                            <section className="applicant readonly-row"
                                     key={a._id}>

                                <div>
                                    <label>Submitted request ID</label>
                                    <strong>{a.externalSubmittedId || '—'}</strong>
                                </div>

                                <div>
                                    <label>Visa request ID</label>
                                    <strong>{a.visaId || '—'}</strong>
                                </div>

                                <div>
                                    <label>First and last name</label>
                                    <strong>{a.name || '—'}</strong>
                                </div>

                                <div>
                                    <label>Status</label>
                                    <div className={
                                        'status status-' +
                                        (a.status || 'draft')
                                    }>
                                        {labels[a.status] || 'Local draft'}
                                    </div>
                                </div>

                            </section>
                        ))}

                    </article>
                ))}

            </main>

            <div className="footerbar">
                <button onClick={() =>
                    window.scrollTo({top:0,behavior:'smooth'})
                }>
                    Top of the page ↑
                </button>
            </div>

            <footer>
                <h2>Computer Corner</h2>
                Internal Application Management System
            </footer>
        </>
    );
}

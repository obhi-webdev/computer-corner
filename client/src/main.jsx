import AdminLogin from './AdminLogin.jsx';
import ReadOnlyPortal from './ReadOnlyPortal.jsx';
import React,{useState,useEffect} from 'react';import{createRoot}from'react-dom/client';import axios from 'axios';import './style.css';
const blank={company:'',registration:'',tin:'',applicants:[]};
function App(){const [draft,setDraft]=useState(blank),[list,setList]=useState([]),[page,setPage]=useState('application'),[error,setError]=useState(''),[busy,setBusy]=useState(false);const api='/api/drafts';
async function load(){try{setList((await axios.get(api)).data);}catch(e){setError('Cannot connect to database API.');}}

// ACTIVE_DRAFT_PERSISTENCE_V1

useEffect(() => {
    let cancelled = false;

    async function restoreDraft() {
        try {
            const response = await axios.get(api);
            const records = response.data;

            if (cancelled) return;

            setList(records);

            const activeId = localStorage.getItem(
                'cc_active_draft_id'
            );

            if (activeId) {
                const active = records.find(
                    item => item._id === activeId
                );

                if (active) {
                    setDraft(active);
                } else {
                    localStorage.removeItem(
                        'cc_active_draft_id'
                    );
                }
            }

        } catch (err) {
            if (!cancelled) {
                setError('Could not restore saved draft.');
            }
        }
    }

    restoreDraft();

    return () => {
        cancelled = true;
    };

}, []);

useEffect(() => {
    if (draft._id) {
        localStorage.setItem(
            'cc_active_draft_id',
            draft._id
        );
    }
}, [draft._id]);


const [activeDraftId,setActiveDraftId] = useState(null);

useEffect(() => {
    axios.get('/api/active-draft')
        .then(r=>setActiveDraftId(r.data?._id || null))
        .catch(()=>setError(
            'Unable to load active application'
        ));
},[]);

function activateDraft() {
    if (!draft._id) {
        setError('Save the application first.');
        return;
    }

    if (!confirm(
        'Display this saved application on the Home Page?'
    )) return;

    run(async()=>{
        const response = await axios.post(
            '/api/active-draft/' + draft._id,
            {}
        );

        setActiveDraftId(
            response.data.activeDraftId
        );
    });
}

async function run(fn){setBusy(true);setError('');try{await fn();await load();}catch(e){setError(e.response?.data?.message||e.message);}finally{setBusy(false);}}
const info=()=>({company:draft.company,registration:draft.registration,tin:draft.tin});
function edit(k,v){setDraft(d=>({...d,[k]:v}));}
async function save(){const r=draft._id?await axios.patch(`${api}/${draft._id}`,info()):await axios.post(api,info());setDraft(r.data);return r.data;}
function start(){run(async()=>{const d=await save();setDraft((await axios.post(`${api}/${d._id}/applicants`)).data);});}
function editRow(id,k,v){setDraft(d=>({...d,applicants:d.applicants.map(a=>a._id===id?{...a,[k]:v}:a)}));}
function saveRow(a){run(async()=>{const r=await axios.patch(`${api}/${draft._id}/applicants/${a._id}`,{
        name:a.name,
        visaId:a.visaId,
        externalSubmittedId:a.externalSubmittedId||'',
        status:a.status||'draft'
    });setDraft(d=>({...d,applicants:r.data.applicants}));});}
return <><header><div className="header-inner"><b>Computer Corner</b><span>Internal workspace · Admin demo</span></div></header><nav>{[['home','Home page'],['application','Submission of request / Update request'],['requests','My requests'],['delivery','eDelivery']].map(([k,v])=><button key={k} onClick={()=>setPage(k)}>{v}</button>)}<small>ENG</small></nav><main><p className="notice">Independent internal application manager — not a government portal. No official submissions are made.</p>{error&&<p role="alert" className="error">{error}</p>}{page==='application'?<><div className="company-grid">{[['company','Company Name'],['registration','Registration number'],['tin','TIN']].map(([k,v])=><label key={k}>{v}<input value={draft[k]} onChange={e=>edit(k,e.target.value)}/></label>)}<div><label>New Visa D Application</label><button className="primary" disabled={busy} onClick={start}>Start</button></div></div>
<div className="active-application-toolbar">

    <button
        className="activate-btn"
        disabled={
            busy ||
            !draft._id ||
            draft._id === activeDraftId
        }
        onClick={activateDraft}
    >
        {draft._id && draft._id === activeDraftId
            ? 'Currently Active Application'
            : 'Set as Active Application'}
    </button>

    <a href="/" target="_blank" rel="noopener">
        View Home Page
    </a>

    <small>
        Only saved information appears on the Home Page.
    </small>

</div>

<div className="actions"><button disabled={busy} onClick={()=>run(save)}>Save company</button><button disabled={busy} onClick={()=>{
    localStorage.removeItem('cc_active_draft_id');
    setDraft({...blank,applicants:[]});
}}>New local draft</button></div><section className="summary">{[['Submitted ID','Not submitted'],['Closer request basis','Employment on the ground of an employment contract or another contract exercising workplace rights'],['Total number of individual request',draft.applicants.length],['Date and time',draft.createdAt?new Date(draft.createdAt).toLocaleString('en-GB'):'—'],['Submitted by',draft.company||'—']].map(([k,v])=><div key={k}><label>{k}</label><strong>{v}</strong></div>)}<button className="primary insight" onClick={()=>alert(`Local drafts: ${draft.applicants.length}\nNo official submission has been made.`)}>Insight into the request</button></section>{draft.applicants.map(a=><section className="applicant" key={a._id}><label>
        Submitted request ID
        <input
            className="editable-request-id"
            value={a.externalSubmittedId||''}
            placeholder="External ID"
            maxLength={200}
            onChange={e=>editRow(
                a._id,
                'externalSubmittedId',
                e.target.value
            )}
        />
    </label><label>Visa request ID<input value={a.visaId||''}
       placeholder="Enter visa ID"
       maxLength={200} onChange={e=>editRow(a._id,'visaId',e.target.value)}/></label><label>First and last name<input value={a.name||''}
       placeholder="Enter full name"
       maxLength={200} onChange={e=>editRow(a._id,'name',e.target.value)}/></label><div><label>Status</label><select
        aria-label="Internal applicant status"
        className={'status status-'+(a.status||'draft')}
        value={a.status||'draft'}
        onChange={e=>editRow(a._id,'status',e.target.value)}
        disabled={busy}
    >
        <option value="draft">Local draft</option>
        <option value="reviewed">Internally reviewed</option>
        <option value="pending">Pending review</option>
    </select><div className="row-actions"><button disabled={busy} onClick={()=>saveRow(a)}>Save</button><button disabled={busy} onClick={()=>{if(confirm('Delete this local applicant?'))run(async()=>setDraft((await axios.delete(`${api}/${draft._id}/applicants/${a._id}`)).data));}}>Delete</button></div></div></section>)}</>:page==='requests'?<><h1>List of requests sent to date</h1><p className="empty">No verified government submissions. Saved internal drafts:</p>{list.map(d=><div className="saved" key={d._id}><strong>{d.company}</strong><span>{d.applicants.length} local applicants</span><button onClick={()=>{setDraft(d);setPage('application');}}>Open draft</button></div>)}</>:<><h1>{page==='home'?'Application Management':'eDelivery'}</h1><p className="empty">{page==='home'?'Manage local application drafts.':'No verified delivery records available.'}</p></>}</main><div className="footerbar"><button onClick={()=>window.scrollTo({top:0,behavior:'smooth'})}>Top of the page ↑</button></div><footer><h2>Computer Corner</h2>Internal Application Management System</footer></>}

const adminRoute =
    location.pathname === '/admin' ||
    location.pathname.startsWith('/admin/');

createRoot(document.getElementById('root')).render(
    adminRoute ? <AdminLogin><App/></AdminLogin> : <ReadOnlyPortal/>
);

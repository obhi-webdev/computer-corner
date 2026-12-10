import express from 'express';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    timingSafeEqual,
    createHmac
} from 'node:crypto';
import { randomUUID } from 'node:crypto';
const __dirname = path.dirname(
    fileURLToPath(import.meta.url)
);

dotenv.config({
    path: path.join(__dirname, '.env')
});
const app=express();
app.use(express.json({limit:'32kb'}));

// VERCEL_SERVERLESS_V1

const production =
    process.env.NODE_ENV === 'production' ||
    process.env.VERCEL === '1';

let connectionPromise;

async function connectDB() {
    if (mongoose.connection.readyState === 1) return;

    if (!process.env.MONGODB_URI) {
        throw new Error('Database configuration missing');
    }

    if (!connectionPromise) {
        connectionPromise = mongoose.connect(
            process.env.MONGODB_URI,
            {
                serverSelectionTimeoutMS: 10000,
                maxPoolSize: 5
            }
        ).catch(error => {
            connectionPromise = null;
            throw error;
        });
    }

    await connectionPromise;
}

function matches(a, b) {
    const x = Buffer.from(a);
    const y = Buffer.from(b);

    return x.length === y.length &&
        timingSafeEqual(x, y);
}

app.disable('x-powered-by');


// PHASE 8 SESSION AUTHENTICATION

const SESSION_AGE = 60 * 60 * 8;

function configured() {
    return Boolean(
        process.env.ADMIN_USERNAME &&
        process.env.ADMIN_PASSWORD?.length >= 16 &&
        process.env.SESSION_SECRET?.length >= 32
    );
}

function sign(value) {
    return createHmac(
        'sha256',
        process.env.SESSION_SECRET
    ).update(value).digest('hex');
}

function issueSession() {
    const payload = Buffer.from(
        JSON.stringify({
            role: 'admin',
            exp: Math.floor(Date.now()/1000) + SESSION_AGE
        })
    ).toString('base64url');

    return payload + '.' + sign(payload);
}

function sessionValid(req) {
    if (!configured()) return false;

    try {
        const cookie = (req.headers.cookie || '')
            .split(';')
            .map(v => v.trim())
            .find(v => v.startsWith('cc_session='));

        if (!cookie) return false;

        const token = cookie.slice('cc_session='.length);
        const parts = token.split('.');

        if (parts.length !== 2) return false;

        const [payload, signature] = parts;

        if (!matches(signature, sign(payload))) {
            return false;
        }

        const data = JSON.parse(
            Buffer.from(payload, 'base64url').toString()
        );

        return data.role === 'admin' &&
            data.exp > Math.floor(Date.now()/1000);

    } catch {
        return false;
    }
}


// ORIGIN VALIDATION V2

function validOrigin(req) {

    const origin = req.headers.origin;

    if (!origin) return false;

    const host = req.headers.host;

    if (production) {
        return origin === 'https://' + host;
    }

    const allowedOrigins = new Set([
        'http://localhost:5173',
        'http://localhost:5174',
        'http://localhost:5175',
        'http://127.0.0.1:5173',
        'http://127.0.0.1:5174',
        'http://127.0.0.1:5175',
        'http://127.0.0.1:4000',
        'http://localhost:4000'
    ]);

    return allowedOrigins.has(origin);
}

app.use('/api', (req,res,next) => {
    res.setHeader('Cache-Control','no-store');

    if (!['GET','HEAD','OPTIONS'].includes(req.method)) {
        if (!validOrigin(req)) {
            return res.status(403).json({
                message:'Invalid request origin'
            });
        }
    }

    next();
});

app.post('/api/auth/login', (req,res) => {
    if (!configured()) {
        return res.status(503).json({
            message:'Admin authentication is not configured'
        });
    }

    if (!req.is('application/json')) {
        return res.status(415).json({
            message:'JSON required'
        });
    }

    const username = req.body?.username;
    const password = req.body?.password;

    if (
        typeof username !== 'string' ||
        typeof password !== 'string' ||
        !matches(username, process.env.ADMIN_USERNAME) ||
        !matches(password, process.env.ADMIN_PASSWORD)
    ) {
        return res.status(401).json({
            message:'Invalid username or password'
        });
    }

    res.cookie('cc_session', issueSession(), {
        httpOnly:true,
        secure:production,
        sameSite:'strict',
        path:'/',
        maxAge:SESSION_AGE * 1000
    });

    res.json({authenticated:true, role:'admin'});
});

app.get('/api/auth/session', (req,res) => {
    res.json({
        authenticated:sessionValid(req)
    });
});

app.post('/api/auth/logout', (req,res) => {
    res.clearCookie('cc_session', {
        httpOnly:true,
        secure:production,
        sameSite:'strict',
        path:'/'
    });

    res.json({ok:true});
});

function viewerValid(req) {
    const user = process.env.VIEWER_USERNAME;
    const password = process.env.VIEWER_PASSWORD;

    if (!user || !password || password.length < 16) {
        return false;
    }

    if (user === process.env.ADMIN_USERNAME) {
        return false;
    }

    const expected = 'Basic ' + Buffer.from(
        user + ':' + password
    ).toString('base64');

    return matches(
        req.headers.authorization || '',
        expected
    );
}

app.use('/api', async (req,res,next) => {
    const admin = sessionValid(req);

    const readOnly = ['GET','HEAD'].includes(req.method);

    if (!readOnly && !admin) {
        return res.status(401).json({
            message:'Admin login required'
        });
    }

    if (readOnly && !admin && !viewerValid(req)) {

        // Local preview may display test records.
        // Production records always require authorization.

        if (production) {
            res.setHeader(
                'WWW-Authenticate',
                'Basic realm="Computer Corner Internal Viewer"'
            );

            return res.status(401).json({
                message:'Authorized viewer access required'
            });
        }
    }

    await connectDB();
    next();
});

const field={type:String,trim:true,maxlength:200,default:''};
const schema=new mongoose.Schema({company:field,registration:field,tin:field,applicants:[{localId:{type:String,required:true},name:field,visaId:field,externalSubmittedId:field,status:{type:String,enum:['draft','reviewed','pending'],default:'draft'}}]},{timestamps:true});
const Draft=mongoose.model('Draft',schema);

// ACTIVE_APPLICATION_SYNC_V1

const portalSettingsSchema = new mongoose.Schema({
    _id: String,
    activeDraftId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Draft',
        default: null
    }
}, {
    timestamps: true
});

const PortalSettings = mongoose.model(
    'PortalSettings',
    portalSettingsSchema
);

app.get('/api/active-draft', async (req,res) => {

    const settings = await PortalSettings.findById(
        'portal-settings'
    );

    if (!settings?.activeDraftId) {
        return res.json(null);
    }

    const draft = await Draft.findById(
        settings.activeDraftId
    );

    res.json(draft || null);
});

app.post('/api/active-draft/:id', async (req,res) => {

    if (!sessionValid(req)) {
        return res.status(403).json({
            message:'Admin permission required'
        });
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({
            message:'Invalid application ID'
        });
    }

    const draft = await Draft.findById(req.params.id);

    if (!draft) {
        return res.status(404).json({
            message:'Application not found'
        });
    }

    await PortalSettings.findOneAndUpdate(
        {_id:'portal-settings'},
        {$set:{activeDraftId:draft._id}},
        {upsert:true,returnDocument:'after'}
    );

    res.json({
        success:true,
        activeDraftId:draft._id
    });
});


const clean=v=>typeof v==='string'?v.trim().slice(0,200):'';
app.get('/api/health',(_,res)=>res.json({ok:true}));
app.get('/api/drafts',async(_,res)=>res.json(await Draft.find().sort({updatedAt:-1})));
app.post('/api/drafts',async(req,res)=>{const company=clean(req.body.company);if(!company)return res.status(400).json({message:'Company name is required'});res.status(201).json(await Draft.create({company,registration:clean(req.body.registration),tin:clean(req.body.tin)}));});
app.patch('/api/drafts/:id',async(req,res)=>{const update={};for(const k of ['company','registration','tin'])if(k in req.body)update[k]=clean(req.body[k]);const doc=await Draft.findByIdAndUpdate(req.params.id,{$set:update},{returnDocument:'after',runValidators:true});res.status(doc?200:404).json(doc||{message:'Draft not found'});});
app.post('/api/drafts/:id/applicants',async(req,res)=>{const doc=await Draft.findByIdAndUpdate(req.params.id,{$push:{applicants:{localId:'LOCAL-'+randomUUID().slice(0,8),name:'',visaId:''}}},{returnDocument:'after',runValidators:true});res.status(doc?200:404).json(doc||{message:'Draft not found'});});
app.patch('/api/drafts/:id/applicants/:aid',async(req,res)=>{const update={};
    if ('status' in req.body) {
        if (!['draft','reviewed','pending'].includes(req.body.status)) {
            return res.status(400).json({message:'Invalid internal status'});
        }
        update['applicants.$.status']=req.body.status;
    }
    for(const k of ['name','visaId','externalSubmittedId'])if(k in req.body)update['applicants.$.'+k]=clean(req.body[k]);const doc=await Draft.findOneAndUpdate({_id:req.params.id,'applicants._id':req.params.aid},{$set:update},{returnDocument:'after',runValidators:true});res.status(doc?200:404).json(doc||{message:'Applicant not found'});});
app.delete('/api/drafts/:id/applicants/:aid',async(req,res)=>{const doc=await Draft.findByIdAndUpdate(req.params.id,{$pull:{applicants:{_id:req.params.aid}}},{returnDocument:'after'});res.status(doc?200:404).json(doc||{message:'Draft not found'});});
app.use((err,req,res,next)=>{console.error(err.message);res.status(['ValidationError','CastError'].includes(err.name)?400:500).json({message:'Request could not be completed'});});




app.use('/api', (req, res) => {
    res.status(404).json({
        message: 'API endpoint not found'
    });
});

export default app;

if (!process.env.VERCEL && !production) {
    await connectDB();

    app.listen(
        Number(process.env.PORT || 4000),
        '127.0.0.1',
        () => console.log('Local API ready')
    );
}

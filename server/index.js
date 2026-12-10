import express from 'express';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { timingSafeEqual } from 'node:crypto';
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

app.use('/api', async (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');

    if (production) {
        const user = process.env.ADMIN_USERNAME;
        const password = process.env.ADMIN_PASSWORD;

        if (!user || !password || password.length < 16) {
            return res.status(503).json({
                message: 'Production access not configured'
            });
        }

        const expected = 'Basic ' + Buffer.from(
            user + ':' + password
        ).toString('base64');

        if (!matches(req.headers.authorization || '', expected)) {
            res.setHeader(
                'WWW-Authenticate',
                'Basic realm="Computer Corner Internal"'
            );

            return res.status(401).json({
                message: 'Authentication required'
            });
        }

        if (!['GET','HEAD','OPTIONS'].includes(req.method)) {
            const origin = req.headers.origin;
            const host = req.headers.host;

            if (origin && origin !== 'https://' + host) {
                return res.status(403).json({
                    message: 'Invalid request origin'
                });
            }

            if (!req.is('application/json') && !origin &&
                req.method !== 'DELETE') {
                return res.status(415).json({
                    message: 'JSON required'
                });
            }
        }
    }

    await connectDB();
    next();
});

const field={type:String,trim:true,maxlength:200,default:''};
const schema=new mongoose.Schema({company:field,registration:field,tin:field,applicants:[{localId:{type:String,required:true},name:field,visaId:field,status:{type:String,enum:['draft','reviewed','pending'],default:'draft'}}]},{timestamps:true});
const Draft=mongoose.model('Draft',schema);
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
    for(const k of ['name','visaId'])if(k in req.body)update['applicants.$.'+k]=clean(req.body[k]);const doc=await Draft.findOneAndUpdate({_id:req.params.id,'applicants._id':req.params.aid},{$set:update},{returnDocument:'after',runValidators:true});res.status(doc?200:404).json(doc||{message:'Applicant not found'});});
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

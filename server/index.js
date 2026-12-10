import express from 'express';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { randomUUID } from 'node:crypto';
dotenv.config();
const app=express();
app.use(express.json({limit:'32kb'}));
const field={type:String,trim:true,maxlength:200,default:''};
const schema=new mongoose.Schema({company:field,registration:field,tin:field,applicants:[{localId:{type:String,required:true},name:field,visaId:field,status:{type:String,enum:['draft','reviewed','pending'],default:'draft'}}]},{timestamps:true});
const Draft=mongoose.model('Draft',schema);
const clean=v=>typeof v==='string'?v.trim().slice(0,200):'';
app.get('/api/health',(_,res)=>res.json({ok:true}));
app.get('/api/drafts',async(_,res)=>res.json(await Draft.find().sort({updatedAt:-1})));
app.post('/api/drafts',async(req,res)=>{const company=clean(req.body.company);if(!company)return res.status(400).json({message:'Company name is required'});res.status(201).json(await Draft.create({company,registration:clean(req.body.registration),tin:clean(req.body.tin)}));});
app.patch('/api/drafts/:id',async(req,res)=>{const update={};for(const k of ['company','registration','tin'])if(k in req.body)update[k]=clean(req.body[k]);const doc=await Draft.findByIdAndUpdate(req.params.id,{$set:update},{new:true,runValidators:true});res.status(doc?200:404).json(doc||{message:'Draft not found'});});
app.post('/api/drafts/:id/applicants',async(req,res)=>{const doc=await Draft.findByIdAndUpdate(req.params.id,{$push:{applicants:{localId:'LOCAL-'+randomUUID().slice(0,8),name:'',visaId:''}}},{new:true,runValidators:true});res.status(doc?200:404).json(doc||{message:'Draft not found'});});
app.patch('/api/drafts/:id/applicants/:aid',async(req,res)=>{const update={};
    if ('status' in req.body) {
        if (!['draft','reviewed','pending'].includes(req.body.status)) {
            return res.status(400).json({message:'Invalid internal status'});
        }
        update['applicants.$.status']=req.body.status;
    }
    for(const k of ['name','visaId'])if(k in req.body)update['applicants.$.'+k]=clean(req.body[k]);const doc=await Draft.findOneAndUpdate({_id:req.params.id,'applicants._id':req.params.aid},{$set:update},{new:true,runValidators:true});res.status(doc?200:404).json(doc||{message:'Applicant not found'});});
app.delete('/api/drafts/:id/applicants/:aid',async(req,res)=>{const doc=await Draft.findByIdAndUpdate(req.params.id,{$pull:{applicants:{_id:req.params.aid}}},{new:true});res.status(doc?200:404).json(doc||{message:'Draft not found'});});
app.use((err,req,res,next)=>{console.error(err.message);res.status(['ValidationError','CastError'].includes(err.name)?400:500).json({message:'Request could not be completed'});});
if(!process.env.MONGODB_URI)throw new Error('Set MONGODB_URI in server/.env');
await mongoose.connect(process.env.MONGODB_URI);app.listen(Number(process.env.PORT||4000),'127.0.0.1',()=>console.log('Local API ready'));

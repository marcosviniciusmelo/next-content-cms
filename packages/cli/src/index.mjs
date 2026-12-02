#!/usr/bin/env node
import { install, doctor } from './installer.mjs';
import { readEnvironment } from './environment.mjs';
import { collectSetup } from './setup.mjs';
import { collectFirstUser, createFirstUser } from './first-user.mjs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const [command='help',...args] = process.argv.slice(2);
try {
  const allowed = new Set(['--dir','--admin','--api','--name','--artifacts','--apply','--dry-run','--no-interactive']);
  const options = {};
  for (let i=0;i<args.length;i++) {
    const flag = args[i];
    if (!allowed.has(flag)) throw new Error(`Unknown option ${flag}`);
    if (['--apply','--dry-run','--no-interactive'].includes(flag)) { options[flag.slice(2)] = true; continue; }
    const value = args[++i]; if (!value || value.startsWith('--')) throw new Error(`Missing value for ${flag}`);
    options[flag.slice(2)] = value;
  }
  if (options.apply && options['dry-run']) throw new Error('Choose --apply or --dry-run');
  if (command === 'init') {
    const directory = path.resolve(options.dir ?? process.cwd());
    const interactive = !options['dry-run'] && !options['no-interactive'] && process.stdin.isTTY && process.stdout.isTTY;
    let result;
    let firstUser;
    let databaseCredentials;
    if (interactive) {
      const preflight = await install(directory,{...options,apply:false});
      if (preflight.status === 'unchanged') result = preflight;
      else {
        const prompts = await import('@inquirer/prompts');
        console.log('Next Content CMS setup');
        const setup = await collectSetup(directory,prompts);
        firstUser = setup.firstUser;
        databaseCredentials = setup.credentials;
        const preview = await install(directory,{...options,apply:false,setup});
        console.log(`\nFiles:\n${preview.files.map(file => `  ${file}`).join('\n')}`);
        
        if(setup.preferences.auth!=='local')console.log('Set Entra environment values and identity mappings.');
        if (!options.apply && !await prompts.confirm({message:'Continue?',default:true})) {
          console.log('Cancelled.');
          process.exitCode = 0;
        } else result = await install(directory,{...options,apply:true,setup});
      }
    } else result = await install(directory,options);
    if (result) {
    if (interactive) console.log(result.status === 'unchanged' ? 'Already configured.' : 'Files created.');
    else {
    console.log(JSON.stringify({status:result.status,files:result.files,changes:result.changes,dependencies:result.dependencies,warnings:result.warnings},null,2));
    }
    if (firstUser && result.status === 'installed') {
      try {
        const created = await createFirstUser(directory,firstUser,databaseCredentials);
        console.log(created.created ? 'First user created.' : 'First user already exists.');
      } catch {
        throw new Error('Files saved. User creation failed. Check MongoDB, then run: next-content-cms auth:setup');
      } finally { firstUser.password = ''; }
    }
    console.log(`Next: ${result.manager} install`);
    }
  } else if(['generate:types','generate:openapi','db:migrate'].includes(command)) {
    const worker=spawn(process.execPath,['--conditions=react-server',fileURLToPath(new URL('./config-worker.mjs',import.meta.url)),command,path.resolve(options.dir??process.cwd()),...(options.apply?['--apply']:[])],{stdio:'inherit'});
    process.exitCode=await new Promise((resolve,reject)=>{worker.once('error',reject);worker.once('exit',code=>resolve(code??1));});
  } else if(command==='upgrade'){
    const {upgrade}=await import('./upgrade.mjs');console.log(JSON.stringify(await upgrade(path.resolve(options.dir??process.cwd()),{apply:Boolean(options.apply),artifacts:options.artifacts}),null,2));
  } else if(command==='create:collection'||command==='create:plugin'){
    const {scaffold}=await import('./scaffold.mjs');console.log(await scaffold(path.resolve(options.dir??process.cwd()),command,options.name,Boolean(options.apply)));
  } else if(command==='dev'){
    const {createRequire}=await import('node:module');const directory=path.resolve(options.dir??process.cwd());const resolve=createRequire(path.join(directory,'package.json'));const worker=spawn(process.execPath,[resolve.resolve('next/dist/bin/next'),'dev'],{cwd:directory,stdio:'inherit'});process.exitCode=await new Promise((resolve,reject)=>{worker.once('error',reject);worker.once('exit',code=>resolve(code??1));});
  } else if(command==='auth:reset'||command==='auth:link'){
    if(!process.stdin.isTTY||!process.stdout.isTTY)throw Error('Run this command in a terminal');
    const prompts=await import('@inquirer/prompts');
    const input=command==='auth:reset'?await collectFirstUser(prompts):{email:await prompts.input({message:'User email'}),oid:await prompts.input({message:'Entra object ID'})};
    const worker=spawn(process.execPath,['--conditions=react-server',fileURLToPath(new URL('./config-worker.mjs',import.meta.url)),command,path.resolve(options.dir??process.cwd())],{stdio:['pipe','inherit','inherit']});worker.stdin.end(JSON.stringify(input));if(input.password)input.password='';process.exitCode=await new Promise((resolve,reject)=>{worker.once('error',reject);worker.once('exit',code=>resolve(code??1));});
  } else if (command === 'auth:setup') {
    if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('Run auth:setup in a terminal');
    const prompts = await import('@inquirer/prompts');
    const user = await collectFirstUser(prompts);
    try { const result = await createFirstUser(path.resolve(options.dir ?? process.cwd()),user); console.log(result.created ? 'First user created.' : 'First user already exists.'); }
    finally { user.password = ''; }
  } else if (command === 'doctor') {
    const result = await doctor(options.dir ?? process.cwd()); console.log(JSON.stringify(result,null,2)); if (result.status !== 'ok') process.exitCode=1;
  } else if (command === 'db:check') {
    const {mongodbAdapter} = await import('@next-content-cms/db-mongodb');
    const {values} = await readEnvironment(path.resolve(options.dir ?? process.cwd()));
    const db = mongodbAdapter({uri:values.MONGODB_URI ?? '',databaseName:values.MONGODB_DATABASE ?? ''});
    try { await db.ping(); console.log('MongoDB connection verified'); } finally { await db.close(); }
  } else if (command === 'help') console.log('next-content-cms init [--dir PATH] [--admin PATH] [--api PATH] [--dry-run | --apply] [--no-interactive]\nnext-content-cms auth:setup [--dir PATH]\nnext-content-cms generate:types [--dir PATH]\nnext-content-cms doctor [--dir PATH]\nnext-content-cms db:check [--dir PATH]\nnext-content-cms db:migrate [--dir PATH] [--apply]\nnext-content-cms generate:openapi [--dir PATH]\nnext-content-cms create:collection --name SLUG [--apply]\nnext-content-cms create:plugin --name SLUG [--apply]\nnext-content-cms auth:reset [--dir PATH]\nnext-content-cms auth:link [--dir PATH]\nnext-content-cms upgrade [--dir PATH] [--artifacts PATH] [--apply]\nnext-content-cms dev [--dir PATH]');
  else throw new Error(`Unsupported command ${command}; use help`);
} catch (error) {
  if (error?.name === 'ExitPromptError' || error?.name === 'AbortPromptError') console.error('Cancelled.');
  else console.error(error instanceof Error ? error.message : 'Command failed');
  process.exitCode=1;
}
